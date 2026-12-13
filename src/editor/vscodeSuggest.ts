import {
	Facet,
	Prec,
	RangeSetBuilder,
	StateEffect,
	StateField,
	type EditorState,
	type Extension,
	type Transaction,
} from "@codemirror/state";
import {
	Decoration,
	EditorView,
	ViewPlugin,
	WidgetType,
	keymap,
	type DecorationSet,
	type PluginValue,
	type ViewUpdate,
} from "@codemirror/view";
import { setIcon } from "obsidian";
import { getEntryDescription } from "../data/entryTranslations";
import type { LatexCatalog, LatexEntry } from "../data/latexCatalog";
import type { LatexCategory } from "../data/types";
import { getMessages, translateCategory } from "../i18n";
import {
	detectMathContext,
	matchCompletionTrigger,
	type CompletionTriggerMatch,
} from "../math/mathContext";
import {
	ensureMathJaxReady,
	isMathJaxReady,
	renderCachedPreview,
} from "../math/mathRenderer";
import { parseSnippetTemplate } from "../math/snippetParser";
import type { LatexEnhancerSettings, ResolvedLocale } from "../settings";
import {
	collectMathObstacles,
	getEditorViewportRect,
	placeDetailPanel,
	placeFloatingRect,
	type Rect,
} from "./floatingLayout";
import { setPlacedSuggestRect } from "./floatingRegistry";
import { applySnippetToView } from "./tabStops";

export interface SuggestEnvConfig {
	getSettings: () => LatexEnhancerSettings;
	getLocale: () => ResolvedLocale;
	catalog: LatexCatalog;
}

export const suggestConfigFacet = Facet.define<SuggestEnvConfig, SuggestEnvConfig>({
	combine: (values) => values[values.length - 1]!,
});

export const manualTriggerSuggestEffect = StateEffect.define<null>();
export const refreshSuggestEffect = StateEffect.define<null>();
export const dismissSuggestEffect = StateEffect.define<number>();
export const selectIndexEffect = StateEffect.define<number>();
export const toggleDetailEffect = StateEffect.define<null>();

export interface VscodeSuggestState {
	open: boolean;
	manual: boolean;
	trigger: CompletionTriggerMatch | null;
	items: LatexEntry[];
	selectedIndex: number;
	detailOverride: boolean | null;
	dismissedCursor: number | null;
}

class GhostTextWidget extends WidgetType {
	constructor(private readonly suffix: string) {
		super();
	}

	eq(other: GhostTextWidget): boolean {
		return other.suffix === this.suffix;
	}

	toDOM(): HTMLElement {
		const span = document.createElement("span");
		span.className = "prismtex-ghost-text";
		span.textContent = this.suffix;
		span.setAttribute("aria-hidden", "true");
		return span;
	}
}

function getKindMeta(category: LatexCategory): { symbol: string; cls: string } {
	switch (category) {
		case "结构":
			return { symbol: "⌘", cls: "is-struct" };
		case "希腊字母":
			return { symbol: "α", cls: "is-greek" };
		case "运算符":
			return { symbol: "∑", cls: "is-operator" };
		case "关系逻辑":
			return { symbol: "≈", cls: "is-relation" };
		case "函数":
			return { symbol: "ƒ", cls: "is-function" };
		case "修饰":
			return { symbol: "x̂", cls: "is-accent" };
		case "箭头":
			return { symbol: "→", cls: "is-arrow" };
		case "环境":
			return { symbol: "{}", cls: "is-env" };
		case "自定义":
			return { symbol: "★", cls: "is-custom" };
	}
}

function formatSnippetDisplay(template: string): string {
	return template
		.replace(/\$\{\d+:([^}]*)\}/g, "[$1]")
		.replace(/\$0/g, "")
		.replace(/\$\d+/g, "□");
}

function appendHighlightedLabel(container: HTMLElement, label: string, query: string): void {
	if (!query) {
		container.setText(label);
		return;
	}
	const idx = label.toLowerCase().indexOf(query.toLowerCase());
	if (idx === -1) {
		container.setText(label);
		return;
	}
	if (idx > 0) {
		container.createSpan({ text: label.slice(0, idx) });
	}
	container.createSpan({
		cls: "prismtex-suggest-match",
		text: label.slice(idx, idx + query.length),
	});
	if (idx + query.length < label.length) {
		container.createSpan({ text: label.slice(idx + query.length) });
	}
}

function computeSuggestState(
	state: EditorState,
	prev: VscodeSuggestState,
	manual: boolean,
): VscodeSuggestState {
	const cfg = state.facet(suggestConfigFacet);
	const settings = cfg.getSettings();
	if (!settings.enableAutocomplete && !manual) {
		return {
			open: false,
			manual: false,
			trigger: null,
			items: [],
			selectedIndex: 0,
			detailOverride: prev.detailOverride,
			dismissedCursor: null,
		};
	}

	const sel = state.selection.main;
	if (!sel.empty) {
		return {
			open: false,
			manual: false,
			trigger: null,
			items: [],
			selectedIndex: 0,
			detailOverride: prev.detailOverride,
			dismissedCursor: null,
		};
	}

	const head = sel.head;
	if (!manual && prev.dismissedCursor === head) {
		return {
			open: false,
			manual: false,
			trigger: null,
			items: [],
			selectedIndex: 0,
			detailOverride: prev.detailOverride,
			dismissedCursor: prev.dismissedCursor,
		};
	}

	const docText = state.doc.toString();
	const mathCtx = detectMathContext(docText, head);
	if (!mathCtx) {
		return {
			open: false,
			manual: false,
			trigger: null,
			items: [],
			selectedIndex: 0,
			detailOverride: prev.detailOverride,
			dismissedCursor: null,
		};
	}

	let trigger = matchCompletionTrigger(
		docText,
		head,
		mathCtx,
		manual ? false : settings.triggerOnBackslashOnly,
	);

	// Allow manual Ctrl+Space inside math even with an empty query.
	if (!trigger && manual) {
		trigger = {
			mode: "command",
			query: "",
			replaceFrom: head,
			replaceTo: head,
		};
	}

	if (!trigger) {
		return {
			open: false,
			manual: false,
			trigger: null,
			items: [],
			selectedIndex: 0,
			detailOverride: prev.detailOverride,
			dismissedCursor: null,
		};
	}

	const items = cfg.catalog.search(trigger.mode, trigger.query, settings.maxSuggestions);
	if (items.length === 0) {
		return {
			open: false,
			manual: false,
			trigger: null,
			items: [],
			selectedIndex: 0,
			detailOverride: prev.detailOverride,
			dismissedCursor: null,
		};
	}

	const prevSelectedId = prev.items[prev.selectedIndex]?.id;
	const preservedIndex = prevSelectedId
		? items.findIndex((it) => it.id === prevSelectedId)
		: -1;

	return {
		open: true,
		manual,
		trigger,
		items,
		selectedIndex: preservedIndex >= 0 ? preservedIndex : 0,
		detailOverride: prev.detailOverride,
		dismissedCursor: null,
	};
}

export const vscodeSuggestField = StateField.define<VscodeSuggestState>({
	create: () => ({
		open: false,
		manual: false,
		trigger: null,
		items: [],
		selectedIndex: 0,
		detailOverride: null,
		dismissedCursor: null,
	}),
	update(prev, tr: Transaction): VscodeSuggestState {
		let next = prev;
		let manualTrigger = false;
		let forceRecompute = false;

		for (const effect of tr.effects) {
			if (effect.is(manualTriggerSuggestEffect)) {
				manualTrigger = true;
				forceRecompute = true;
			} else if (effect.is(refreshSuggestEffect)) {
				forceRecompute = true;
			} else if (effect.is(dismissSuggestEffect)) {
				return {
					open: false,
					manual: false,
					trigger: null,
					items: [],
					selectedIndex: 0,
					detailOverride: prev.detailOverride,
					dismissedCursor: effect.value,
				};
			} else if (effect.is(toggleDetailEffect)) {
				const cfg = tr.state.facet(suggestConfigFacet);
				const current = prev.detailOverride ?? cfg.getSettings().showDetailPanel;
				next = { ...next, detailOverride: !current };
			} else if (effect.is(selectIndexEffect)) {
				if (next.items.length > 0) {
					const clamped =
						((effect.value % next.items.length) + next.items.length) %
						next.items.length;
					next = { ...next, selectedIndex: clamped };
				}
			}
		}

		if (tr.docChanged || tr.selection || forceRecompute) {
			return computeSuggestState(tr.state, next, manualTrigger);
		}
		return next;
	},
	provide: (field) =>
		EditorView.decorations.from(field, (suggestState): DecorationSet => {
			if (!suggestState.open || !suggestState.trigger) {
				return Decoration.none;
			}
			const cfg = suggestState.items[suggestState.selectedIndex];
			if (!cfg) {
				return Decoration.none;
			}
			// Access GhostText setting safely inside decoration builder via trigger? Wait:
			// We only build ghost text when the inserted plain text extends the currently typed prefix.
			const typedLen = suggestState.trigger.replaceTo - suggestState.trigger.replaceFrom;
			if (typedLen <= 0) {
				return Decoration.none;
			}
			return buildGhostDecoration(cfg, suggestState.trigger);
		}),
});

function buildGhostDecoration(
	entry: LatexEntry,
	trigger: CompletionTriggerMatch,
): DecorationSet {
	const parsed = parseSnippetTemplate(entry.insert);
	const rawPreview = parsed.text;
	const typedQuery =
		trigger.mode === "env"
			? `\\begin{${trigger.query}`
			: trigger.mode === "command"
				? `\\${trigger.query}`
				: trigger.query;

	if (!typedQuery || !rawPreview.toLowerCase().startsWith(typedQuery.toLowerCase())) {
		return Decoration.none;
	}

	const suffix = rawPreview.slice(typedQuery.length);
	if (!suffix || suffix.includes("\n")) {
		return Decoration.none;
	}

	const builder = new RangeSetBuilder<Decoration>();
	builder.add(
		trigger.replaceTo,
		trigger.replaceTo,
		Decoration.widget({
			widget: new GhostTextWidget(suffix),
			side: 1,
		}),
	);
	return builder.finish();
}

export function isVscodeSuggestOpen(state: EditorState): boolean {
	return state.field(vscodeSuggestField, false)?.open ?? false;
}

export function acceptSuggestEntry(view: EditorView, index?: number): boolean {
	const state = view.state.field(vscodeSuggestField, false);
	if (!state || !state.open || !state.trigger) {
		return false;
	}
	const targetIdx = index ?? state.selectedIndex;
	const entry = state.items[targetIdx];
	if (!entry) {
		return false;
	}

	const cfg = view.state.facet(suggestConfigFacet);
	const settings = cfg.getSettings();
	cfg.catalog.recordUsage(entry.id);

	applySnippetToView(
		view,
		state.trigger.replaceFrom,
		state.trigger.replaceTo,
		entry.insert,
		settings.enableTabStops,
	);
	view.dispatch({ effects: dismissSuggestEffect.of(-1) });
	view.focus();
	return true;
}

function moveSuggestSelection(view: EditorView, delta: number): boolean {
	const state = view.state.field(vscodeSuggestField, false);
	if (!state || !state.open || state.items.length === 0) {
		return false;
	}
	view.dispatch({ effects: selectIndexEffect.of(state.selectedIndex + delta) });
	return true;
}

function unionRects(a: Rect, b: Rect): Rect {
	return {
		left: Math.min(a.left, b.left),
		top: Math.min(a.top, b.top),
		right: Math.max(a.right, b.right),
		bottom: Math.max(a.bottom, b.bottom),
	};
}

class VscodeSuggestViewPlugin implements PluginValue {
	private rootEl: HTMLElement;
	private listPanelEl: HTMLElement;
	private headerEl: HTMLElement;
	private headerTitleEl: HTMLElement;
	private detailToggleBtn: HTMLButtonElement;
	private listEl: HTMLElement;
	private footerEl: HTMLElement;
	private detailPanelEl: HTMLElement;
	private rowEls: HTMLElement[] = [];
	private lastItemsRef: LatexEntry[] = [];
	private lastQuery = "";
	private lastLocale: ResolvedLocale | null = null;
	private lastSelectedIndex = -1;
	private lastDetailOpen: boolean | null = null;
	private lastOpen = false;
	private lastPointer = { x: -1, y: -1 };
	private rafId: number | null = null;
	private destroyed = false;

	private onViewportChange = (): void => {
		this.scheduleLayout();
	};

	constructor(private readonly view: EditorView) {
		this.rootEl = document.createElement("div");
		this.rootEl.className = "prismtex-suggest-root is-hidden";
		this.rootEl.addEventListener("mousedown", (evt) => {
			evt.preventDefault();
		});

		this.listPanelEl = this.rootEl.createDiv({ cls: "prismtex-suggest-list-panel" });
		this.headerEl = this.listPanelEl.createDiv({ cls: "prismtex-suggest-header" });
		this.headerTitleEl = this.headerEl.createSpan({ cls: "prismtex-suggest-header-title" });
		this.detailToggleBtn = this.headerEl.createEl("button", {
			cls: "prismtex-suggest-detail-toggle clickable-icon",
			attr: { type: "button" },
		});
		setIcon(this.detailToggleBtn, "panel-right");
		this.detailToggleBtn.addEventListener("click", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			this.view.dispatch({ effects: toggleDetailEffect.of(null) });
		});

		this.listEl = this.listPanelEl.createDiv({ cls: "prismtex-suggest-list" });
		this.footerEl = this.listPanelEl.createDiv({ cls: "prismtex-suggest-footer" });
		this.detailPanelEl = this.rootEl.createDiv({ cls: "prismtex-suggest-detail-panel" });

		document.body.appendChild(this.rootEl);
		this.view.scrollDOM.addEventListener("scroll", this.onViewportChange, { passive: true });
		window.addEventListener("resize", this.onViewportChange, { passive: true });

		void ensureMathJaxReady().then(() => {
			if (!this.destroyed && this.lastOpen) {
				this.renderDetailPane();
				this.scheduleLayout();
			}
		});

		this.sync();
	}

	update(update: ViewUpdate): void {
		if (
			update.docChanged ||
			update.selectionSet ||
			update.viewportChanged ||
			update.transactions.some((tr) => tr.effects.length > 0)
		) {
			this.sync();
		}
	}

	destroy(): void {
		this.destroyed = true;
		if (this.rafId !== null) {
			cancelAnimationFrame(this.rafId);
		}
		this.view.scrollDOM.removeEventListener("scroll", this.onViewportChange);
		window.removeEventListener("resize", this.onViewportChange);
		setPlacedSuggestRect(this.view, null);
		this.rootEl.remove();
	}

	private sync(): void {
		const state = this.view.state.field(vscodeSuggestField, false);
		const cfg = this.view.state.facet(suggestConfigFacet);
		const settings = cfg.getSettings();
		const locale = cfg.getLocale();
		const msg = getMessages(locale);

		if (!state || !state.open || state.items.length === 0 || !this.view.dom.isConnected) {
			if (this.lastOpen) {
				this.lastOpen = false;
				this.rootEl.addClass("is-hidden");
				setPlacedSuggestRect(this.view, null);
			}
			this.syncGhostVisibility(settings.enableGhostText);
			return;
		}

		this.syncGhostVisibility(settings.enableGhostText);
		this.lastOpen = true;
		this.rootEl.removeClass("is-hidden");

		const detailOpen = state.detailOverride ?? settings.showDetailPanel;
		const query = state.trigger?.query ?? "";

		if (
			state.items !== this.lastItemsRef ||
			query !== this.lastQuery ||
			locale !== this.lastLocale
		) {
			this.lastItemsRef = state.items;
			this.lastQuery = query;
			this.lastLocale = locale;
			this.rebuildList(state.items, query, locale);
			this.rebuildChrome(msg, detailOpen);
			this.lastSelectedIndex = -1;
		}

		if (state.selectedIndex !== this.lastSelectedIndex || detailOpen !== this.lastDetailOpen) {
			this.updateSelectionHighlight(state.selectedIndex);
			this.lastSelectedIndex = state.selectedIndex;
			this.lastDetailOpen = detailOpen;
			this.detailToggleBtn.toggleClass("is-active", detailOpen);
			this.detailPanelEl.toggleClass("is-hidden", !detailOpen);
			if (detailOpen) {
				this.renderDetailPane();
			}
		}

		this.scheduleLayout();
	}

	private syncGhostVisibility(enabled: boolean): void {
		this.view.dom.toggleClass("prismtex-hide-ghost", !enabled);
	}

	private rebuildChrome(msg: ReturnType<typeof getMessages>, detailOpen: boolean): void {
		this.headerTitleEl.setText(msg.suggestHeaderLabel);
		this.detailToggleBtn.setAttribute("aria-label", msg.suggestToggleDetail);
		this.detailToggleBtn.setAttribute("title", msg.suggestToggleDetail);
		this.detailToggleBtn.toggleClass("is-active", detailOpen);

		this.footerEl.empty();
		this.footerEl.createSpan({ text: msg.suggestFooterAccept });
		this.footerEl.createSpan({ text: msg.suggestFooterNav });
		this.footerEl.createSpan({ text: msg.suggestFooterClick });
		this.footerEl.createSpan({ text: msg.suggestFooterDetail });
	}

	private rebuildList(items: LatexEntry[], query: string, locale: ResolvedLocale): void {
		this.listEl.empty();
		this.rowEls = [];

		items.forEach((entry, idx) => {
			const row = this.listEl.createDiv({ cls: "prismtex-suggest-row" });
			const kind = getKindMeta(entry.category);

			row.createSpan({
				cls: `prismtex-kind-icon ${kind.cls}`,
				text: kind.symbol,
			});

			const labelEl = row.createSpan({ cls: "prismtex-suggest-label" });
			appendHighlightedLabel(labelEl, entry.label, query);

			row.createSpan({
				cls: "prismtex-suggest-inline-desc",
				text: getEntryDescription(entry, locale),
			});

			row.createSpan({
				cls: "prismtex-suggest-cat-pill",
				text: translateCategory(entry.category, locale),
			});

			row.addEventListener("mousemove", (evt) => {
				if (evt.clientX === this.lastPointer.x && evt.clientY === this.lastPointer.y) {
					return;
				}
				this.lastPointer = { x: evt.clientX, y: evt.clientY };
				const currentState = this.view.state.field(vscodeSuggestField, false);
				if (currentState && currentState.selectedIndex !== idx) {
					this.view.dispatch({ effects: selectIndexEffect.of(idx) });
				}
			});

			row.addEventListener("click", (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
				acceptSuggestEntry(this.view, idx);
			});

			this.rowEls.push(row);
		});
	}

	private updateSelectionHighlight(selectedIndex: number): void {
		this.rowEls.forEach((row, idx) => {
			const isSelected = idx === selectedIndex;
			row.toggleClass("is-selected", isSelected);
			if (isSelected) {
				row.scrollIntoView({ block: "nearest" });
			}
		});
	}

	private renderDetailPane(): void {
		const state = this.view.state.field(vscodeSuggestField, false);
		const cfg = this.view.state.facet(suggestConfigFacet);
		const locale = cfg.getLocale();
		const msg = getMessages(locale);

		this.detailPanelEl.empty();
		if (!state || !state.open) {
			return;
		}
		const entry = state.items[state.selectedIndex];
		if (!entry) {
			return;
		}

		const topBar = this.detailPanelEl.createDiv({ cls: "prismtex-detail-topbar" });
		topBar.createSpan({ cls: "prismtex-detail-cmd", text: entry.label });
		topBar.createSpan({
			cls: "prismtex-detail-category",
			text: translateCategory(entry.category, locale),
		});

		const mathBox = this.detailPanelEl.createDiv({ cls: "prismtex-detail-math" });
		if (isMathJaxReady()) {
			try {
				mathBox.appendChild(renderCachedPreview(entry.preview, entry.mode === "env"));
			} catch {
				mathBox.setText(entry.preview);
			}
		} else {
			mathBox.setText(entry.preview);
		}

		this.detailPanelEl.createDiv({
			cls: "prismtex-detail-desc",
			text: getEntryDescription(entry, locale),
		});

		const snippetRow = this.detailPanelEl.createDiv({ cls: "prismtex-detail-meta" });
		snippetRow.createSpan({
			cls: "prismtex-detail-meta-label",
			text: msg.suggestTemplateLabel,
		});
		snippetRow.createEl("code", {
			cls: "prismtex-detail-snippet",
			text: formatSnippetDisplay(entry.insert),
		});

		if (entry.aliases && entry.aliases.length > 0) {
			const aliasRow = this.detailPanelEl.createDiv({ cls: "prismtex-detail-meta" });
			aliasRow.createSpan({
				cls: "prismtex-detail-meta-label",
				text: msg.suggestAliasesLabel,
			});
			aliasRow.createSpan({
				cls: "prismtex-detail-aliases",
				text: entry.aliases.join(", "),
			});
		}

		const actionRow = this.detailPanelEl.createDiv({ cls: "prismtex-detail-actions" });
		const insertBtn = actionRow.createEl("button", {
			cls: "prismtex-detail-insert-btn",
			text: msg.suggestInsertHint,
			attr: { type: "button" },
		});
		insertBtn.addEventListener("click", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			acceptSuggestEntry(this.view);
		});
	}

	private scheduleLayout(): void {
		if (this.rafId !== null) {
			return;
		}
		this.rafId = requestAnimationFrame(() => {
			this.rafId = null;
			this.applyLayout();
		});
	}

	private applyLayout(): void {
		if (this.destroyed || !this.lastOpen) {
			return;
		}
		const state = this.view.state.field(vscodeSuggestField, false);
		if (!state || !state.open || !state.trigger) {
			return;
		}

		// Hide cleanly if the editor leaf is not currently visible (e.g., Reading View or background tab).
		const scrollerRect = this.view.scrollDOM.getBoundingClientRect();
		if (scrollerRect.width < 40 || scrollerRect.height < 40) {
			this.rootEl.addClass("is-hidden");
			setPlacedSuggestRect(this.view, null);
			return;
		}

		const cursorHead = this.view.state.selection.main.head;
		const cursorCoords = this.view.coordsAtPos(cursorHead);
		if (!cursorCoords) {
			return;
		}

		// Hide if cursor scrolled outside visible scroll viewport.
		if (
			cursorCoords.bottom < scrollerRect.top ||
			cursorCoords.top > scrollerRect.bottom
		) {
			this.rootEl.addClass("is-hidden");
			setPlacedSuggestRect(this.view, null);
			return;
		}

		this.rootEl.removeClass("is-hidden");
		const viewport = getEditorViewportRect(this.view, 10);
		const anchor: Rect = {
			left: cursorCoords.left,
			top: cursorCoords.top,
			right: Math.max(cursorCoords.right, cursorCoords.left + 8),
			bottom: cursorCoords.bottom,
		};

		const obstacles = collectMathObstacles(this.view);
		const listWidth = Math.min(350, Math.max(240, viewport.right - viewport.left));
		const rowCount = Math.min(state.items.length, 9);
		const desiredListHeight = Math.min(300, Math.max(124, 52 + rowCount * 28));

		const listPlacement = placeFloatingRect({
			anchor,
			desiredWidth: listWidth,
			desiredHeight: desiredListHeight,
			minHeight: 136,
			viewport,
			obstacles,
			preferredSide: "below",
			gap: 6,
			obstaclePadding: 6,
		});

		this.listPanelEl.style.left = `${listPlacement.left}px`;
		this.listPanelEl.style.top = `${listPlacement.top}px`;
		this.listPanelEl.style.width = `${listPlacement.width}px`;
		this.listPanelEl.style.maxHeight = `${listPlacement.maxHeight}px`;

		const listRect: Rect = {
			left: listPlacement.left,
			top: listPlacement.top,
			right: listPlacement.left + listPlacement.width,
			bottom: listPlacement.top + Math.min(listPlacement.height, this.listPanelEl.offsetHeight || listPlacement.height),
		};

		const detailVisible = !this.detailPanelEl.hasClass("is-hidden");
		let combinedRect = listRect;

		if (detailVisible) {
			const detailDesiredW = 248;
			const detailMeasuredH = Math.max(176, Math.min(280, this.detailPanelEl.scrollHeight || 200));
			const detailPlacement = placeDetailPanel(
				listRect,
				detailDesiredW,
				detailMeasuredH,
				viewport,
				obstacles,
				6,
			);
			this.detailPanelEl.style.left = `${detailPlacement.left}px`;
			this.detailPanelEl.style.top = `${detailPlacement.top}px`;
			this.detailPanelEl.style.width = `${detailPlacement.width}px`;
			this.detailPanelEl.style.maxHeight = `${detailPlacement.maxHeight}px`;

			const detailRect: Rect = {
				left: detailPlacement.left,
				top: detailPlacement.top,
				right: detailPlacement.left + detailPlacement.width,
				bottom: detailPlacement.top + Math.min(detailPlacement.height, this.detailPanelEl.offsetHeight || detailPlacement.height),
			};
			combinedRect = unionRects(listRect, detailRect);
		}

		setPlacedSuggestRect(this.view, combinedRect);
	}
}

export function triggerSuggestOnView(view: EditorView): boolean {
	view.dispatch({ effects: manualTriggerSuggestEffect.of(null) });
	return true;
}

export function createVscodeSuggestExtension(config: SuggestEnvConfig): Extension {
	return [
		suggestConfigFacet.of(config),
		vscodeSuggestField,
		ViewPlugin.fromClass(VscodeSuggestViewPlugin),
		Prec.highest(
			keymap.of([
				{
					key: "ArrowDown",
					run: (view) => moveSuggestSelection(view, 1),
				},
				{
					key: "ArrowUp",
					run: (view) => moveSuggestSelection(view, -1),
				},
				{
					key: "PageDown",
					run: (view) => moveSuggestSelection(view, 6),
				},
				{
					key: "PageUp",
					run: (view) => moveSuggestSelection(view, -6),
				},
				{
					key: "Tab",
					run: (view) => {
						const cfg = view.state.facet(suggestConfigFacet);
						if (!cfg.getSettings().tabToAccept) {
							return false;
						}
						return acceptSuggestEntry(view);
					},
				},
				{
					key: "Enter",
					run: (view) => acceptSuggestEntry(view),
				},
				{
					key: "Escape",
					run: (view) => {
						if (!isVscodeSuggestOpen(view.state)) {
							return false;
						}
						view.dispatch({
							effects: dismissSuggestEffect.of(view.state.selection.main.head),
						});
						return true;
					},
				},
				{
					key: "Ctrl-Space",
					run: (view) => {
						const docText = view.state.doc.toString();
						if (!detectMathContext(docText, view.state.selection.main.head)) {
							return false;
						}
						return triggerSuggestOnView(view);
					},
				},
				{
					key: "Mod-i",
					run: (view) => {
						if (!isVscodeSuggestOpen(view.state)) {
							return false;
						}
						view.dispatch({ effects: toggleDetailEffect.of(null) });
						return true;
					},
				},
			]),
		),
	];
}
