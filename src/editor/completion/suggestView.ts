import { RangeSetBuilder, type Extension } from "@codemirror/state";
import {
	Decoration,
	EditorView,
	ViewPlugin,
	WidgetType,
	type DecorationSet,
	type PluginValue,
	type ViewUpdate,
} from "@codemirror/view";
import { setIcon } from "obsidian";
import { shortcutFor, type RankedLatexEntry } from "../../catalog/latexCatalog";
import type { LatexCategory } from "../../catalog/types";
import { getEntryDescription, getMessages, translateCategory } from "../../i18n/messages";
import { completionTemplate, type CompletionTriggerMatch } from "../../math/completionRules";
import {
	ensureMathJaxReady,
	isMathJaxReady,
	renderCachedPreview,
} from "../../ui/mathRenderer";
import type { ResolvedLocale } from "../../settings/settings";
import { acceptSuggestEntry, completionKeys } from "./completionActions";
import { endEditingEffect } from "../editing";
import {
	getNativeBlockPreview,
	getEditorViewportRect,
	placeDetailPanel,
	placeSuggestionList,
	type Rect,
} from "../../ui/floatingLayout";
import { previewPlacement, registerPopupPeek, suggestPlacement } from "../../ui/floatingRegistry";
import { mathIndex } from "../mathIndex";
import {
	selectIndexEffect, suggestConfigFacet, toggleDetailEffect, vscodeSuggestField, type SuggestEnvConfig,
} from "./suggestState";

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

const ghostText = EditorView.decorations.compute([vscodeSuggestField], (state): DecorationSet => {
	const suggestState = state.field(vscodeSuggestField);
	if (!suggestState.open) {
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
	const suffix = state.sliceDoc(replaceTo, state.doc.lineAt(replaceTo).to);
	const template = completionTemplate(ranked.entry, suggestState.math.type === "inline", suffix);
	return buildGhostDecoration(template, suggestState.trigger);
});

function buildGhostDecoration(
	template: string,
	trigger: CompletionTriggerMatch,
): DecorationSet {
	if (template.includes("\n") || trigger.mode === "env") {
		return Decoration.none;
	}
	const rawPreview = formatSnippetDisplay(template);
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
		if (!this.lastOpen && !isMathJaxReady()) {
			void ensureMathJaxReady().then(ready => {
				if (ready && !this.destroyed && this.lastOpen && this.lastDetailOpen) {
					this.renderDetailPane();
					this.scheduleLayout();
				}
			});
		}
		this.lastOpen = true;
		this.rootEl.removeClass("is-hidden");

		const detailOpen = state.detailOverride ?? settings.showDetailPanel;
		const query = state.trigger.query;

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
		if (!state?.open) {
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

export function createVscodeSuggestExtension(config: SuggestEnvConfig): Extension {
	return [
		mathIndex,
		suggestConfigFacet.of(config),
		EditorView.focusChangeEffect?.of((_state, focused) => focused ? null : endEditingEffect.of(null)) ?? [],
		vscodeSuggestField,
		ghostText,
		ViewPlugin.fromClass(VscodeSuggestViewPlugin),
		completionKeys(),
	];
}
