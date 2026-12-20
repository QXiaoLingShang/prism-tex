import type { MathContext } from "../../math/mathParser";
import type { EditorView } from "@codemirror/view";

import { clamp, rectOverlapArea, type Rect } from "./geometry";

/**
 * Measures the bounding viewport `Rect` of a document range `[from, to]`,
 * accurately spanning multi-line inline or display math formulas.
 */
export function measureRangeRect(view: EditorView, from: number, to: number): Rect | null {
	const docLen = view.state.doc.length;
	const safeFrom = clamp(from, 0, docLen);
	const safeTo = clamp(to, safeFrom, docLen);

	const startCoords = view.coordsAtPos(safeFrom);
	const endCoords = view.coordsAtPos(safeTo);
	if (!startCoords && !endCoords) {
		return null;
	}

	let left = startCoords?.left ?? endCoords!.left;
	let right = endCoords?.right ?? startCoords!.right;
	let top = Math.min(startCoords?.top ?? Number.POSITIVE_INFINITY, endCoords?.top ?? Number.POSITIVE_INFINITY);
	let bottom = Math.max(
		startCoords?.bottom ?? Number.NEGATIVE_INFINITY,
		endCoords?.bottom ?? Number.NEGATIVE_INFINITY,
	);

	// Sample intermediate lines if the formula spans multiple lines so horizontal width is accurate.
	const startLine = view.state.doc.lineAt(safeFrom).number;
	const endLine = view.state.doc.lineAt(safeTo).number;
	for (let ln = startLine; ln <= endLine && ln - startLine <= 24; ln++) {
		const line = view.state.doc.line(ln);
		const p1 = Math.max(safeFrom, line.from);
		const p2 = Math.min(safeTo, line.to);
		const c1 = view.coordsAtPos(p1);
		const c2 = view.coordsAtPos(p2);
		for (const c of [c1, c2]) {
			if (!c) {
				continue;
			}
			left = Math.min(left, c.left);
			right = Math.max(right, c.right);
			top = Math.min(top, c.top);
			bottom = Math.max(bottom, c.bottom);
		}
	}

	if (!Number.isFinite(top) || !Number.isFinite(bottom)) {
		return null;
	}
	if (right < left) {
		right = left + 4;
	}
	return { left, top, right, bottom };
}

export function getEditorViewportRect(view: EditorView, margin = 8): Rect {
	const scrollerRect = view.scrollDOM.getBoundingClientRect();
	const ownerWin = view.dom.ownerDocument.defaultView ?? window;
	const winW = ownerWin.innerWidth;
	const winH = ownerWin.innerHeight;

	const left = Math.max(margin, scrollerRect.left + margin);
	// Fixed overlays may extend into the header, but not into the pane above.
	const groupTop = view.dom.closest(".workspace-tabs")?.getBoundingClientRect().top ?? 0;
	const top = Math.max(0, groupTop) + margin;
	const right = Math.min(winW - margin, scrollerRect.right - margin);
	const bottom = Math.min(winH - margin, scrollerRect.bottom - margin);

	return {
		left,
		top,
		right: Math.max(left, right),
		bottom: Math.max(top, bottom),
	};
}

/**
 * In Live Preview, CodeMirror attaches the editing widget directly after
 * the closing $$ delimiter. A neighbouring formula has a different offset.
 */
export function getNativeBlockPreview(
	view: EditorView,
	math: MathContext | undefined,
): Rect | null {
	if (
		math?.type !== "display" ||
		!math.closed ||
		!view.dom.closest(".markdown-source-view.is-live-preview")
	) {
		return null;
	}
	const widgets = view.contentDOM.querySelectorAll(
		".math-block, .cm-embed-block.cm-math, .cm-embed-block mjx-container[display='true']",
	);
	for (const widget of Array.from(widgets)) {
		if (view.posAtDOM(widget) !== math.to) {
			continue;
		}
		const rect = widget.getBoundingClientRect();
		if (rect.width >= 10 && rect.height >= 10 &&
			rectOverlapArea(rect, view.scrollDOM.getBoundingClientRect()) > 0) {
			return rect;
		}
	}
	return null;
}
