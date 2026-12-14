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
import { shortcutFor, type LatexCatalog, type LatexEntry, type RankedLatexEntry } from "../data/latexCatalog";
import type { LatexCategory } from "../data/types";
import { getEntryDescription, getMessages, translateCategory } from "../i18n";
import {
	detectMathContext,
	matchCompletionTrigger,
	matchBareToken,
	type CompletionTriggerMatch,
	type MathContext,
} from "../math/mathContext";
import {
	ensureMathJaxReady,
	isMathJaxReady,
	renderCachedPreview,
} from "../math/mathRenderer";
import { insertionTemplate } from "../math/environments";
import type { PrismTexSettings, ResolvedLocale } from "../settings";
import {
	getNativeBlockPreview,
	getEditorViewportRect,
	placeDetailPanel,
	placeSuggestionList,
	type Rect,
} from "./floatingLayout";
import { previewPlacement, registerPopupPeek, suggestPlacement } from "./floatingRegistry";
import { editedAtCaret, endEditingEffect, movedSelection } from "./editing";
import { applySnippetToView } from "./tabStops";

export interface SuggestEnvConfig {
	getSettings: () => PrismTexSettings;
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
	math?: MathContext;
	open: boolean;
	manual: boolean;
	trigger: CompletionTriggerMatch | null;
	items: RankedLatexEntry[];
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
		return createSpan({
			cls: "prismtex-ghost-text",
			text: this.suffix,
			attr: { "aria-hidden": "true" },
		});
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

/**
 * Renders `label` with character-by-character match highlights (VS Code `HighlightedLabel` style),
 * grouping consecutive matched characters into minimal `<span>` nodes.
 */
function appendMatchedLabel(
	container: HTMLElement,
	label: string,
	matchIndices: number[],
): void {
	if (matchIndices.length === 0) {
		container.setText(label);
		return;
	}

	const matchedSet = new Set(matchIndices);
	let cursor = 0;
	let inMatch = matchedSet.has(0);

	for (let i = 1; i <= label.length; i++) {
		const nextMatch = i < label.length ? matchedSet.has(i) : !inMatch;
		if (nextMatch !== inMatch || i === label.length) {
			const chunk = label.slice(cursor, i);
			if (chunk) {
				if (inMatch) {
					container.createSpan({ cls: "prismtex-suggest-match", text: chunk });
				} else {
					container.createSpan({ text: chunk });
				}
			}
			cursor = i;
			inMatch = nextMatch;
		}
	}
}

function closedSuggest(detailOverride: boolean | null, dismissedCursor: number | null = null): VscodeSuggestState {
	return { open: false, manual: false, trigger: null, items: [], selectedIndex: 0, detailOverride, dismissedCursor };
}

function computeSuggestState(
	state: EditorState,
	prev: VscodeSuggestState,
	manual: boolean,
): VscodeSuggestState {
	const cfg = state.facet(suggestConfigFacet);
	const settings = cfg.getSettings();
	if (!settings.enableAutocomplete && !manual) {
		return closedSuggest(prev.detailOverride);
	}

	const sel = state.selection.main;
	if (!sel.empty || state.selection.ranges.length !== 1) {
		return closedSuggest(prev.detailOverride);
	}

	const head = sel.head;
	if (!manual && prev.dismissedCursor === head) {
		return closedSuggest(prev.detailOverride, prev.dismissedCursor);
	}

	const docText = state.doc.toString();
	const mathCtx = detectMathContext(docText, head);
	if (!mathCtx) {
		return closedSuggest(prev.detailOverride);
	}

	let trigger = matchCompletionTrigger(
		docText,
		head,
		mathCtx,
		manual ? false : settings.triggerOnBackslashOnly,
	);

	if (trigger?.mode === "command" && /[A-Za-z]/.test(docText[head] ?? "")) {
		// Mid-command edits must not append the untouched suffix to a completion.
		if (!manual) {
			return closedSuggest(prev.detailOverride);
		}
		while (/[A-Za-z]/.test(docText[trigger.replaceTo] ?? "")) {
			trigger.replaceTo++;
		}
	}

	if (!trigger && manual) {
		trigger = {
			mode: "command",
			query: "",
			replaceFrom: head,
			replaceTo: head,
		};
	}

	if (!trigger) {
		return closedSuggest(prev.detailOverride);
	}

	const items = cfg.catalog.searchWithMatches(
		trigger.mode,
		trigger.query,
		settings.maxSuggestions,
	);
	if (items.length === 0) {
		return closedSuggest(prev.detailOverride);
	}

	const sameQuery = prev.open && prev.trigger?.mode === trigger.mode &&
		prev.trigger.query === trigger.query && prev.trigger.replaceFrom === trigger.replaceFrom;
	const prevSelectedId = sameQuery ? prev.items[prev.selectedIndex]?.entry.id : undefined;
	const preservedIndex = prevSelectedId
		? items.findIndex((it) => it.entry.id === prevSelectedId)
		: -1;
	const selectedIndex =
		preservedIndex >= 0
			? preservedIndex
			: cfg.catalog.pickPreselectedIndex(items, trigger.mode, trigger.query);

	return {
		open: true,
		math: mathCtx,
		manual,
		trigger,
		items,
		selectedIndex,
		detailOverride: prev.detailOverride,
		dismissedCursor: null,
	};
}

export const vscodeSuggestField = StateField.define<VscodeSuggestState>({
	create: () => closedSuggest(null),
	update(prev, tr: Transaction): VscodeSuggestState {
		let next = prev;
		let manualTrigger = false;
		let forceRecompute = false;

		for (const effect of tr.effects) {
			if (effect.is(manualTriggerSuggestEffect)) {
				manualTrigger = true;
			} else if (effect.is(refreshSuggestEffect)) {
				forceRecompute = true;
			} else if (effect.is(dismissSuggestEffect)) {
				return closedSuggest(prev.detailOverride, effect.value);
			} else if (effect.is(endEditingEffect)) {
				return closedSuggest(prev.detailOverride);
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

		if (manualTrigger) {
			return computeSuggestState(tr.state, next, true);
		}
		if (tr.docChanged) {
			// Deleting back into an existing command may refine an open menu,
			// but should not start a new completion.
			if (!editedAtCaret(tr) || (tr.isUserEvent("delete") && !next.open)) {
				return closedSuggest(next.detailOverride);
			}
			return computeSuggestState(tr.state, { ...next, dismissedCursor: null }, false);
		}
		if (movedSelection(tr)) {
			return closedSuggest(next.detailOverride);
		}
		if (forceRecompute && next.open) {
			return computeSuggestState(tr.state, next, false);
		}
		return next;
	},
	provide: (field) =>
		EditorView.decorations.from(field, (suggestState): DecorationSet => {
			if (!suggestState.open || !suggestState.trigger) {
				return Decoration.none;
			}
			const ranked = suggestState.items[suggestState.selectedIndex];
			if (!ranked) {
				return Decoration.none;
			}
			const { replaceFrom, replaceTo, mode, query } = suggestState.trigger;
			const typedLen = replaceTo - replaceFrom;
			if (typedLen <= 0 || (mode === "command" && typedLen > query.length + 1)) {
				return Decoration.none;
			}
			return buildGhostDecoration(ranked.entry, suggestState.trigger);
		}),
});

function buildGhostDecoration(
	entry: LatexEntry,
	trigger: CompletionTriggerMatch,
): DecorationSet {
	if (entry.insert.includes("\n") || trigger.mode === "env") {
		return Decoration.none;
	}
	const rawPreview = formatSnippetDisplay(entry.insert);
	const typedQuery = trigger.mode === "command" ? "\\" + trigger.query : trigger.query;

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
	const ranked = state.items[targetIdx];
	if (!ranked) {
		return false;
	}

	const cfg = view.state.facet(suggestConfigFacet);
	const settings = cfg.getSettings();
	cfg.catalog.recordUsage(ranked.entry.id, state.trigger.mode, state.trigger.query);

	let template = insertionTemplate(ranked.entry, state.math?.type === "inline");
	// Completing the name of an existing command must preserve its arguments.
	if (state.trigger.mode === "command" && state.trigger.query && state.trigger.replaceTo < view.state.doc.length &&
		/^[{[_^]/.test(view.state.sliceDoc(state.trigger.replaceTo, state.trigger.replaceTo + 1))) {
		const name = /^\\[A-Za-z]+(?=[{[_^])/.exec(template)?.[0];
		if (name && name !== "\\begin") {
			template = name;
		}
	}
	if (state.manual && template === view.state.sliceDoc(state.trigger.replaceFrom, state.trigger.replaceTo)) {
		view.dispatch({
			selection: { anchor: state.trigger.replaceTo },
			effects: dismissSuggestEffect.of(state.trigger.replaceTo),
		});
		view.focus();
		return true;
	}
	applySnippetToView(
		view,
		state.trigger.replaceFrom,
		state.trigger.replaceTo,
		template,
		settings.enableTabStops,
	);
	view.dispatch({ effects: dismissSuggestEffect.of(-1) });
	view.focus();
	return true;
}

function expandQuickInput(view: EditorView): boolean {
	const { state } = view;
	const cfg = state.facet(suggestConfigFacet);
	const settings = cfg.getSettings();
	const { head, empty } = state.selection.main;
	if (!settings.enableQuickInput || !empty || state.selection.ranges.length !== 1 ||
		state.field(vscodeSuggestField).dismissedCursor === head) {
		return false;
	}
	const doc = state.doc.toString();
	const math = detectMathContext(doc, head);
	const token = math && matchBareToken(doc, head, math);
	if (!math || !token) {
		return false;
	}
	const entry = cfg.catalog.quickEntry(token.query);
	if (!entry) {
		return false;
	}
	applySnippetToView(view, token.replaceFrom, head,
		insertionTemplate(entry, math.type === "inline"), settings.enableTabStops);
	view.dispatch({ effects: dismissSuggestEffect.of(-1) });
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

function setSuggestSelectionEdge(view: EditorView, toEnd: boolean): boolean {
	const state = view.state.field(vscodeSuggestField, false);
	if (!state || !state.open || state.items.length === 0) {
		return false;
	}
	view.dispatch({
		effects: selectIndexEffect.of(toEnd ? state.items.length - 1 : 0),
	});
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
	private listEl: HTMLElement;
	private statusBarEl: HTMLElement;
	private statusLeftEl: HTMLElement;
	private statusRightBtn: HTMLButtonElement;
	private detailPanelEl: HTMLElement;

	private rowEls: HTMLElement[] = [];
	private measureCtx: CanvasRenderingContext2D | null = null;
	private rowHeightPx = 23;
	private measuredFontString = "";
	private lastItemsRef: RankedLatexEntry[] = [];
	private lastQuery = "";
	private lastLocale: ResolvedLocale | null = null;
	private lastSelectedIndex = -1;
	private lastDetailOpen: boolean | null = null;
	private lastOpen = false;
	private lastPointer = { x: -1, y: -1 };
	private rafId: number | null = null;
	private destroyed = false;
	private ownerWin: Window;
	private unregisterPeek: () => void;

	private onViewportChange = (): void => {
		this.scheduleLayout();
	};

	constructor(private readonly view: EditorView) {
		const ownerDoc = this.view.dom.ownerDocument;
		this.ownerWin = ownerDoc.defaultView ?? window;
		this.rootEl = ownerDoc.body.createDiv({ cls: "prismtex-suggest-root is-hidden" });
		this.unregisterPeek = registerPopupPeek(view, this.rootEl);
		previewPlacement.listen(view, () => this.scheduleLayout());
		this.rootEl.addEventListener("mousedown", (evt) => {
			evt.preventDefault();
		});

		this.listPanelEl = this.rootEl.createDiv({ cls: "prismtex-suggest-list-panel" });
		this.listEl = this.listPanelEl.createDiv({ cls: "prismtex-suggest-list" });
		this.statusBarEl = this.listPanelEl.createDiv({ cls: "prismtex-suggest-status-bar" });
		this.statusLeftEl = this.statusBarEl.createDiv({ cls: "prismtex-status-left" });
		this.statusRightBtn = this.statusBarEl.createEl("button", {
			cls: "prismtex-status-action",
			attr: { type: "button" },
		});
		this.statusRightBtn.addEventListener("click", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			this.view.dispatch({ effects: toggleDetailEffect.of(null) });
		});

		this.detailPanelEl = this.rootEl.createDiv({ cls: "prismtex-suggest-detail-panel" });

		this.view.scrollDOM.addEventListener("scroll", this.onViewportChange, { passive: true });
		this.ownerWin.addEventListener("resize", this.onViewportChange, { passive: true });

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
			update.geometryChanged ||
			update.transactions.some((tr) => tr.effects.length > 0)
		) {
			this.sync();
		}
	}

	destroy(): void {
		this.destroyed = true;
		this.unregisterPeek();
		previewPlacement.listen(this.view, null);
		if (this.rafId !== null) {
			this.ownerWin.cancelAnimationFrame(this.rafId);
		}
		this.view.scrollDOM.removeEventListener("scroll", this.onViewportChange);
		this.ownerWin.removeEventListener("resize", this.onViewportChange);
		suggestPlacement.set(this.view, null);
		this.rootEl.remove();
	}

	private configureEditorTypography(): void {
		const sampleEl = this.view.contentDOM.querySelector(".cm-line") ?? this.view.contentDOM;
		const cs = getComputedStyle(sampleEl);
		const fontSize = Number.parseFloat(cs.fontSize) || 14;
		const rawLineHeight = Number.parseFloat(cs.lineHeight);
		const lineHeight = Number.isFinite(rawLineHeight)
			? Math.min(32, Math.max(27, Math.round(rawLineHeight)))
			: Math.min(32, Math.max(27, Math.round(fontSize * 1.48)));

		this.rowHeightPx = lineHeight;
		this.measuredFontString = `${cs.fontWeight || "400"} ${Math.round(fontSize)}px ${cs.fontFamily}`;

		this.rootEl.style.setProperty("--prismtex-editor-font", cs.fontFamily);
		this.rootEl.style.setProperty("--prismtex-editor-size", `${Math.round(fontSize)}px`);
		this.rootEl.style.setProperty("--prismtex-row-height", `${lineHeight}px`);
	}

	private measureContentWidth(items: RankedLatexEntry[], locale: ResolvedLocale): number {
		if (!this.measureCtx) {
			const canvas = createEl("canvas");
			this.measureCtx = canvas.getContext("2d");
		}
		const ctx = this.measureCtx;
		let maxTextWidth = 180;

		if (ctx) {
			ctx.font = this.measuredFontString || "14px monospace";
			for (const { entry } of items) {
				const desc = getEntryDescription(entry, locale);
				const w = ctx.measureText(`${entry.label}   ${desc}`).width;
				if (w > maxTextWidth) {
					maxTextWidth = w;
				}
			}
		}

		// Icon + padding + readMore affordance + scrollbar room (mirrors VS Code suggestWidget.ts)
		const chrome = this.rowHeightPx * 2 + 44;
		return Math.min(430, Math.max(270, Math.ceil(maxTextWidth + chrome)));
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
				suggestPlacement.set(this.view, null);
			}
			this.syncGhostVisibility(settings.enableGhostText);
			return;
		}

		this.configureEditorTypography();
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
			this.rebuildList(state.items, locale);
			this.lastSelectedIndex = -1;
		}

		if (state.selectedIndex !== this.lastSelectedIndex || detailOpen !== this.lastDetailOpen) {
			this.updateSelectionHighlight(state.selectedIndex);
			this.lastSelectedIndex = state.selectedIndex;
			this.lastDetailOpen = detailOpen;
			this.listPanelEl.toggleClass("docs-side", detailOpen);
			this.detailPanelEl.toggleClass("is-hidden", !detailOpen);
			this.updateStatusBar(msg, state.selectedIndex, state.items.length, detailOpen);
			if (detailOpen) {
				this.renderDetailPane();
			}
		}

		this.scheduleLayout();
	}

	private syncGhostVisibility(enabled: boolean): void {
		this.view.dom.toggleClass("prismtex-hide-ghost", !enabled);
	}

	private updateStatusBar(
		msg: ReturnType<typeof getMessages>,
		selectedIndex: number,
		total: number,
		detailOpen: boolean,
	): void {
		this.statusLeftEl.empty();
		const { tabToAccept, enterToAccept } = this.view.state.facet(suggestConfigFacet).getSettings();
		const keys = [tabToAccept && "Tab", enterToAccept && "Enter"].filter(Boolean).join(" / ");
		const hint = keys ? msg.suggestFooterAccept.replace("Tab / Enter", keys) : msg.suggestFooterClick;
		const acceptHint = this.statusLeftEl.createSpan({
			cls: "prismtex-status-hint",
			text: `${hint} · ${selectedIndex + 1}/${total}`,
		});
		acceptHint.addEventListener("click", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			acceptSuggestEntry(this.view);
		});

		this.statusRightBtn.setText(detailOpen ? "Ctrl+I" : msg.suggestFooterDetail);
		this.statusRightBtn.setAttribute("title", msg.suggestToggleDetail);
		this.statusRightBtn.toggleClass("is-active", detailOpen);
	}

	private rebuildList(items: RankedLatexEntry[], locale: ResolvedLocale): void {
		this.listEl.empty();
		this.rowEls = [];

		items.forEach(({ entry, matchIndices }, idx) => {
			const row = this.listEl.createDiv({ cls: "prismtex-suggest-row" });
			const left = row.createDiv({ cls: "prismtex-suggest-row-left" });
			const kind = getKindMeta(entry.category);

			left.createSpan({
				cls: `prismtex-kind-icon ${kind.cls}`,
				text: kind.symbol,
			});

			const labelEl = left.createSpan({ cls: "prismtex-suggest-label" });
			appendMatchedLabel(labelEl, entry.label, matchIndices);

			const right = row.createDiv({ cls: "prismtex-suggest-row-right" });
			right.createSpan({
				cls: "prismtex-suggest-details-label",
				text: getEntryDescription(entry, locale),
			});

			const readMoreBtn = right.createEl("button", {
				cls: "prismtex-read-more clickable-icon",
				attr: { type: "button", tabindex: "-1" },
			});
			setIcon(readMoreBtn, "chevron-right");
			readMoreBtn.addEventListener("click", (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
				this.view.dispatch({ effects: toggleDetailEffect.of(null) });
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
			row.toggleClass("focused", isSelected);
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
		const ranked = state.items[state.selectedIndex];
		if (!ranked) {
			return;
		}
		const { entry } = ranked;

		// VS Code SuggestDetailsWidget anatomy: header (.type + close) + scrollable docs
		const headerEl = this.detailPanelEl.createDiv({ cls: "prismtex-detail-header" });
		headerEl.createSpan({
			cls: "prismtex-detail-type",
			text: formatSnippetDisplay(entry.insert.split("\n", 1)[0] ?? ""),
		});

		const shortcut = cfg.getSettings().enableQuickInput && shortcutFor(entry);
		if (shortcut) {
			headerEl.createSpan({ cls: "prismtex-quick-hint", text: shortcut + " + Tab" });
		}

		const closeBtn = headerEl.createEl("button", {
			cls: "prismtex-detail-close clickable-icon",
			attr: { type: "button", "aria-label": "Close" },
		});
		setIcon(closeBtn, "x");
		closeBtn.addEventListener("click", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			this.view.dispatch({ effects: toggleDetailEffect.of(null) });
		});

		const docsEl = this.detailPanelEl.createDiv({ cls: "prismtex-detail-docs" });

		const sized = entry.id.startsWith("grid-");
		docsEl.toggleClass("is-grid", sized);
		const mathBox = docsEl.createDiv({ cls: "prismtex-detail-math" });
		if (isMathJaxReady()) {
			try {
				mathBox.appendChild(renderCachedPreview(entry.preview, entry.mode === "env"));
			} catch {
				mathBox.setText(entry.preview);
			}
		} else {
			mathBox.setText(entry.preview);
		}

		if (sized) {
			return;
		}

		const infoRow = docsEl.createDiv({ cls: "prismtex-detail-info-row" });
		infoRow.createSpan({
			cls: "prismtex-detail-desc",
			text: getEntryDescription(entry, locale),
		});
		infoRow.createSpan({
			cls: "prismtex-detail-category",
			text: translateCategory(entry.category, locale),
		});

		if (entry.aliases && entry.aliases.length > 0) {
			const aliasLine = docsEl.createDiv({ cls: "prismtex-detail-aliases" });
			aliasLine.setText(`${msg.suggestAliasesLabel}: ${entry.aliases.join(", ")}`);
		}
	}

	private scheduleLayout(): void {
		if (this.rafId !== null) {
			return;
		}
		this.rafId = this.ownerWin.requestAnimationFrame(() => {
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

		const scrollerRect = this.view.scrollDOM.getBoundingClientRect();
		if (scrollerRect.width < 40 || scrollerRect.height < 40) {
			this.rootEl.addClass("is-hidden");
			suggestPlacement.set(this.view, null);
			return;
		}

		const cursorHead = this.view.state.selection.main.head;
		const cursorCoords = this.view.coordsAtPos(cursorHead);
		if (!cursorCoords) {
			this.rootEl.addClass("is-hidden");
			suggestPlacement.set(this.view, null);
			return;
		}

		if (
			cursorCoords.bottom < scrollerRect.top ||
			cursorCoords.top > scrollerRect.bottom
		) {
			this.rootEl.addClass("is-hidden");
			suggestPlacement.set(this.view, null);
			return;
		}

		this.rootEl.removeClass("is-hidden");
		const viewport = getEditorViewportRect(this.view, 10);
		const cfg = this.view.state.facet(suggestConfigFacet);
		const locale = cfg.getLocale();

		const anchor: Rect = {
			left: cursorCoords.left,
			top: cursorCoords.top,
			right: Math.max(cursorCoords.right, cursorCoords.left + 8),
			bottom: cursorCoords.bottom,
		};

		const protectPreview = cfg.getSettings().avoidMathBlocks;
		const obstacles: Rect[] = [];
		if (protectPreview) {
			const native = getNativeBlockPreview(this.view, state.math);
			const card = previewPlacement.get(this.view);
			if (native) {
				obstacles.push(native);
			}
			if (card) {
				obstacles.push(card);
			}
		}
		const visibleRows = Math.min(state.items.length, 11);
		const listChrome = 34; // Status bar, borders and spacing
		const listOptions = {
			anchor,
			desiredWidth: this.measureContentWidth(state.items, locale),
			desiredHeight: listChrome + visibleRows * this.rowHeightPx,
			// Keep the threshold independent of the number of matches.
			minHeight: listChrome + 4 * this.rowHeightPx,
			viewport,
			obstacles,
			preferredSide: "below" as const,
			gap: 4,
			obstaclePadding: 6,
		};
		const listPlacement = placeSuggestionList(listOptions, this.rowHeightPx + 2);
		const minimum = listChrome + this.rowHeightPx;
		if (listPlacement.height < this.rowHeightPx + 2 || listPlacement.width < 80) {
			this.rootEl.addClass("is-hidden");
			suggestPlacement.set(this.view, null);
			return;
		}
		this.statusBarEl.toggleClass("is-hidden", listPlacement.height < minimum);

		this.listPanelEl.style.left = `${listPlacement.left}px`;
		this.listPanelEl.style.top = `${listPlacement.top}px`;
		this.listPanelEl.style.width = `${listPlacement.width}px`;
		this.listPanelEl.style.maxHeight = `${listPlacement.maxHeight}px`;

		const listRect: Rect = {
			left: listPlacement.left,
			top: listPlacement.top,
			right: listPlacement.left + listPlacement.width,
			bottom:
				listPlacement.top +
				Math.min(listPlacement.height, this.listPanelEl.offsetHeight || listPlacement.height),
		};

		const detailVisible = this.lastDetailOpen;
		let combinedRect = listRect;

		if (detailVisible) {
			this.detailPanelEl.removeClass("is-hidden");
			const detailDesiredW = 280;
			this.detailPanelEl.style.width = detailDesiredW + "px";
			this.detailPanelEl.style.removeProperty("max-height");
			const detailMeasuredH = Math.max(
				96,
				Math.min(290, Math.ceil(this.detailPanelEl.getBoundingClientRect().height) || 168),
			);
			const preferAlignAtTop = listPlacement.side !== "above";
			const detailPlacement = placeDetailPanel(
				listRect,
				detailDesiredW,
				detailMeasuredH,
				viewport,
				obstacles,
				preferAlignAtTop,
			);
			if (!detailPlacement) {
				this.detailPanelEl.addClass("is-hidden");
				suggestPlacement.set(this.view, protectPreview ? null : listRect);
				return;
			}
			this.detailPanelEl.style.left = `${detailPlacement.left}px`;
			this.detailPanelEl.style.top = `${detailPlacement.top}px`;
			this.detailPanelEl.style.width = `${detailPlacement.width}px`;
			this.detailPanelEl.style.maxHeight = `${detailPlacement.maxHeight}px`;

			const detailRect: Rect = {
				left: detailPlacement.left,
				top: detailPlacement.top,
				right: detailPlacement.left + detailPlacement.width,
				bottom:
					detailPlacement.top +
					Math.min(
						detailPlacement.height,
						this.detailPanelEl.offsetHeight || detailPlacement.height,
					),
			};
			combinedRect = unionRects(listRect, detailRect);
		}

		suggestPlacement.set(this.view, protectPreview ? null : combinedRect);
	}
}

export function triggerSuggestOnView(view: EditorView): boolean {
	if (isVscodeSuggestOpen(view.state)) {
		view.dispatch({ effects: toggleDetailEffect.of(null) });
		return true;
	}
	view.dispatch({ effects: manualTriggerSuggestEffect.of(null) });
	return true;
}

export function createVscodeSuggestExtension(config: SuggestEnvConfig): Extension {
	return [
		suggestConfigFacet.of(config),
		EditorView.focusChangeEffect?.of((_state, focused) => focused ? null : endEditingEffect.of(null)) ?? [],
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
					run: (view) => moveSuggestSelection(view, 8),
				},
				{
					key: "PageUp",
					run: (view) => moveSuggestSelection(view, -8),
				},
				{
					key: "Home",
					run: (view) => setSuggestSelectionEdge(view, false),
				},
				{
					key: "End",
					run: (view) => setSuggestSelectionEdge(view, true),
				},
				{
					key: "Tab",
					run: (view) => {
						const cfg = view.state.facet(suggestConfigFacet);
						if (view.composing) {
							return false;
						}
						return isVscodeSuggestOpen(view.state)
							? cfg.getSettings().tabToAccept && acceptSuggestEntry(view)
							: expandQuickInput(view);
					},
				},
				{
					key: "Enter",
					run: (view) => !view.composing && config.getSettings().enterToAccept && acceptSuggestEntry(view),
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