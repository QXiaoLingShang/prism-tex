import type { EditorView } from "@codemirror/view";
import { editorConfig } from "../../editor/config";
import { getEditorViewportRect, getNativeBlockPreview, measureRangeRect } from "../../ui/floating/measurement";
import { placeFloatingRect, type Rect } from "../../ui/floating/geometry";
import type { MathContext } from "../../math/mathParser";

export function placePreview(view: EditorView, card: HTMLElement, mathCtx: MathContext, menu: Rect | null): Rect | null {
	function hide() {
		card.addClass("is-hidden");
		return null;
	}

	const scrollerRect = view.scrollDOM.getBoundingClientRect();
	if (scrollerRect.width < 40 || scrollerRect.height < 40) {
		return hide();
	}

	const rangeRect = measureRangeRect(
		view, mathCtx.from, mathCtx.closed ? mathCtx.to : mathCtx.contentTo,
	);
	if (!rangeRect) {
		return hide();
	}

	if (rangeRect.bottom < scrollerRect.top || rangeRect.top > scrollerRect.bottom) {
		return hide();
	}

	const settings = view.state.facet(editorConfig).getSettings();
	const native = settings.suppressDuplicateBlockPreview || settings.avoidMathBlocks
		? getNativeBlockPreview(view, mathCtx)
		: null;
	if (native && settings.suppressDuplicateBlockPreview) {
		return hide();
	}

	card.removeClass("is-hidden");

	const viewport = getEditorViewportRect(view, 10);
	const obstacles = [menu, settings.avoidMathBlocks ? native : null].filter((r): r is Rect => !!r);

	const availableWidth = viewport.right - viewport.left;
	if (availableWidth < 160) {
		return hide();
	}
	card.style.maxWidth = Math.min(520, availableWidth) + "px";
	card.style.removeProperty("max-height");
	const measuredWidth = card.offsetWidth;
	const measuredHeight = Math.min(260, card.offsetHeight);
	const cursor = view.coordsAtPos(view.state.selection.main.head);
	const minHeight = Math.min(80, measuredHeight);
	const placement = placeFloatingRect({
		anchor: rangeRect,
		desiredWidth: measuredWidth,
		desiredHeight: measuredHeight,
		minHeight,
		viewport,
		obstacles,
		preferredSide: settings.previewPosition,
		horizontalAlign: "center",
		targetCenterX: cursor ? (cursor.left + cursor.right) / 2 : undefined,
		gap: 8,
		obstaclePadding: 8,
	});

	// Re-evaluate on the next layout, including when suggestions close.
	if (placement.height < minHeight) {
		return hide();
	}
	card.style.left = `${placement.left}px`;
	card.style.top = `${placement.top}px`;
	card.style.maxHeight = `${placement.maxHeight}px`;
	return card.getBoundingClientRect();
}
