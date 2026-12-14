import type { MathContext } from "../math/mathContext";
import type { EditorView } from "@codemirror/view";

export interface Rect {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

export type PlacedSide = "above" | "below" | "left" | "right";

export interface FloatingPlacement {
	left: number;
	top: number;
	width: number;
	height: number;
	maxHeight: number;
	side: PlacedSide;
}

export interface PlaceFloatingOptions {
	anchor: Rect;
	desiredWidth: number;
	desiredHeight: number;
	minHeight?: number;
	viewport: Rect;
	obstacles: Rect[];
	preferredSide: "above" | "below";
	/** `"start"` aligns left edges (default); `"center"` centers around `targetCenterX` or `anchor` midpoint. */
	horizontalAlign?: "start" | "center";
	/** Optional focal X coordinate (e.g. cursor center) used when `horizontalAlign === "center"`. */
	targetCenterX?: number;
	gap?: number;
	/** Margin around anchor & obstacles to keep breathing room. */
	obstaclePadding?: number;
}

export function rectWidth(r: Rect): number {
	return Math.max(0, r.right - r.left);
}

export function rectHeight(r: Rect): number {
	return Math.max(0, r.bottom - r.top);
}

export function rectOverlapArea(a: Rect, b: Rect): number {
	const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
	if (x <= 0) {
		return 0;
	}
	const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
	return x * y;
}

function clamp(val: number, min: number, max: number): number {
	if (max < min) {
		return min;
	}
	return Math.min(Math.max(val, min), max);
}

/**
 * Stay attached to the editing line. A short, scrollable list is preferable
 * to a full-height list that moves across the editor as results change.
 */
export function placeFloatingRect(options: PlaceFloatingOptions): FloatingPlacement {
	const {
		anchor, desiredWidth, desiredHeight, viewport, obstacles, preferredSide,
		minHeight = Math.min(desiredHeight, 110), gap = 8, obstaclePadding = 4,
	} = options;
	const width = Math.min(desiredWidth, rectWidth(viewport));
	const center = options.targetCenterX ?? (anchor.left + anchor.right) / 2;
	const left = clamp(
		options.horizontalAlign === "center" ? center - width / 2 : anchor.left,
		viewport.left, viewport.right - width,
	);
	const upperEdge = Math.min(anchor.top - gap, viewport.bottom);
	const lowerEdge = Math.max(anchor.bottom + gap, viewport.top);
	let above = upperEdge - viewport.top;
	let below = viewport.bottom - lowerEdge;

	// Only the nearest overlapping obstacle in each direction matters.
	for (const rect of obstacles) {
		if (rect.right + obstaclePadding <= left || rect.left - obstaclePadding >= left + width) {
			continue;
		}
		if (rect.top - obstaclePadding < upperEdge) {
			above = Math.min(above, upperEdge - rect.bottom - obstaclePadding);
		}
		if (rect.bottom + obstaclePadding > lowerEdge) {
			below = Math.min(below, rect.top - obstaclePadding - lowerEdge);
		}
	}
	above = Math.max(0, Math.floor(above));
	below = Math.max(0, Math.floor(below));
	const useAbove = preferredSide === "above"
		? above >= minHeight || above >= below
		: below < minHeight && above > below;
	const height = Math.min(desiredHeight, useAbove ? above : below);
	return {
		left: Math.round(left),
		top: Math.round(useAbove ? upperEdge - height : lowerEdge),
		width: Math.floor(width),
		height,
		maxHeight: height,
		side: useAbove ? "above" : "below",
	};
}

/** Keep details on the list's side of the cursor. Never clamp them over the list. */
export function placeDetailPanel(
	listRect: Rect,
	desiredWidth: number,
	desiredHeight: number,
	viewport: Rect,
	obstacles: Rect[],
	preferAlignAtTop = true,
): FloatingPlacement | null {
	const width = Math.min(desiredWidth, rectWidth(viewport));
	const available = preferAlignAtTop
		? viewport.bottom - listRect.top
		: listRect.bottom - viewport.top;
	const height = Math.min(desiredHeight, available);
	const top = preferAlignAtTop ? listRect.top : listRect.bottom - height;
	const stackedWidth = Math.max(width, rectWidth(listRect));
	const stackedLeft = clamp(listRect.left, viewport.left, viewport.right - stackedWidth);
	const stackedHeight = Math.min(desiredHeight, available - rectHeight(listRect) + 1);
	const candidates: FloatingPlacement[] = [
		{ side: "right", left: listRect.right - 1, top, width, height, maxHeight: height },
		{ side: "left", left: listRect.left + 1 - width, top, width, height, maxHeight: height },
		{
			side: preferAlignAtTop ? "below" : "above",
			left: stackedLeft,
			top: preferAlignAtTop ? listRect.bottom - 1 : listRect.top + 1 - stackedHeight,
			width: stackedWidth,
			height: stackedHeight,
			maxHeight: stackedHeight,
		},
	];

	for (const candidate of candidates) {
		if (candidate.height < 96 || candidate.left < viewport.left ||
			candidate.left + candidate.width > viewport.right) {
			continue;
		}
		const rect = {
			left: candidate.left, top: candidate.top,
			right: candidate.left + candidate.width, bottom: candidate.top + candidate.height,
		};
		if (!obstacles.some((obs) => rectOverlapArea(rect, obs) > 0)) {
			return candidate;
		}
	}
	return null;
}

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

/** If the cursor is near the edge, stack suggestions beyond the active preview. */
export function placeSuggestionList(
	options: PlaceFloatingOptions,
	rowHeight: number,
): FloatingPlacement {
	const direct = placeFloatingRect(options);
	const { obstacles, anchor } = options;
	if (!obstacles.length || direct.height >= rowHeight) {
		return direct;
	}
	const stacked = placeFloatingRect({
		...options,
		anchor: {
			...anchor,
			top: Math.min(anchor.top, ...obstacles.map((rect) => rect.top)),
			bottom: Math.max(anchor.bottom, ...obstacles.map((rect) => rect.bottom)),
		},
		obstacles: [],
	});
	if (stacked.height >= rowHeight) {
		return stacked;
	}
	// Extremely short panes still need one visible row for keyboard selection.
	return placeFloatingRect({ ...options, obstacles: [], desiredHeight: rowHeight });
}
