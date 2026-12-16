import type { EditorView } from "@codemirror/view";
import type { RankedLatexEntry } from "../../catalog/latexCatalog";
import { getEntryDescription } from "../../i18n/messages";
import type { ResolvedLocale } from "../../settings/settings";
import {
	getNativeBlockPreview,
	getEditorViewportRect,
	placeDetailPanel,
	placeSuggestionList,
	type FloatingPlacement,
	type Rect,
} from "../../ui/floatingLayout";
import { previewPlacement, suggestPlacement } from "../../ui/floatingRegistry";
import type { SuggestionList } from "./suggestList";
import { suggestConfigFacet, vscodeSuggestField } from "./suggestState";

function applyPlacement(el: HTMLElement, placement: FloatingPlacement): Rect {
	const { left, top, width, height, maxHeight } = placement;
	el.style.left = `${left}px`;
	el.style.top = `${top}px`;
	el.style.width = `${width}px`;
	el.style.maxHeight = `${maxHeight}px`;
	return { left, top, right: left + width, bottom: top + Math.min(height, el.offsetHeight || height) };
}

function unionRects(a: Rect, b: Rect): Rect {
	return {
		left: Math.min(a.left, b.left),
		top: Math.min(a.top, b.top),
		right: Math.max(a.right, b.right),
		bottom: Math.max(a.bottom, b.bottom),
	};
}

export class SuggestionLayout {
	private measureCtx: CanvasRenderingContext2D | null = null;
	private rowHeightPx = 23;
	private measuredFontString = "";

	constructor(
		private readonly view: EditorView,
		private readonly rootEl: HTMLElement,
		private readonly list: SuggestionList,
		private readonly detailPanelEl: HTMLElement,
	) {}

	hide(): void {
		this.rootEl.addClass("is-hidden");
		suggestPlacement.set(this.view, null);
	}

	configureEditorTypography(): void {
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

	apply(detailVisible: boolean): void {
		const state = this.view.state.field(vscodeSuggestField, false);
		if (!state?.open) {
			return;
		}

		const scrollerRect = this.view.scrollDOM.getBoundingClientRect();
		if (scrollerRect.width < 40 || scrollerRect.height < 40) {
			this.hide();
			return;
		}

		const cursorHead = this.view.state.selection.main.head;
		const cursorCoords = this.view.coordsAtPos(cursorHead);
		if (!cursorCoords) {
			this.hide();
			return;
		}

		if (
			cursorCoords.bottom < scrollerRect.top ||
			cursorCoords.top > scrollerRect.bottom
		) {
			this.hide();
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
			this.hide();
			return;
		}
		this.list.statusBarEl.toggleClass("is-hidden", listPlacement.height < minimum);

		const listRect = applyPlacement(this.list.panelEl, listPlacement);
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
			const detailRect = applyPlacement(this.detailPanelEl, detailPlacement);
			combinedRect = unionRects(listRect, detailRect);
		}

		suggestPlacement.set(this.view, protectPreview ? null : combinedRect);
	}
}
