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
	/** Optional focal Y coordinate (e.g. cursor center) used for lateral fallback alignment. */
	targetCenterY?: number;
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

function expandRect(r: Rect, pad: number): Rect {
	if (pad <= 0) {
		return r;
	}
	return {
		left: r.left - pad,
		top: r.top - pad,
		right: r.right + pad,
		bottom: r.bottom + pad,
	};
}

function clamp(val: number, min: number, max: number): number {
	if (max < min) {
		return min;
	}
	return Math.min(Math.max(val, min), max);
}

function clippedArea(r: Rect, viewport: Rect): number {
	const total = rectWidth(r) * rectHeight(r);
	const inside = rectOverlapArea(r, viewport);
	return Math.max(0, total - inside);
}

function anchorDistance(r: Rect, anchor: Rect): number {
	const dx = Math.max(0, anchor.left - r.right, r.left - anchor.right);
	const dy = Math.max(0, anchor.top - r.bottom, r.top - anchor.bottom);
	return Math.hypot(dx, dy);
}

/**
 * Computes a collision-free floating rectangle around `anchor`, avoiding `anchor`,
 * all `obstacles` (e.g. Obsidian's rendered `$$...$$` widgets and sibling popups),
 * and viewport edges.
 */
export function placeFloatingRect(options: PlaceFloatingOptions): FloatingPlacement {
	const {
		anchor,
		desiredWidth,
		desiredHeight,
		minHeight = Math.min(desiredHeight, 110),
		viewport,
		obstacles,
		preferredSide,
		horizontalAlign = "start",
		targetCenterX,
		targetCenterY,
		gap = 8,
		obstaclePadding = 4,
	} = options;

	const vpWidth = Math.max(120, rectWidth(viewport));
	const vpHeight = Math.max(80, rectHeight(viewport));
	const width = Math.min(desiredWidth, vpWidth);
	const baseHeight = Math.min(desiredHeight, vpHeight);
	const effectiveMinHeight = Math.min(minHeight, baseHeight);

	const paddedAnchor = expandRect(anchor, 2);
	const paddedObstacles = obstacles.map((o) => expandRect(o, obstaclePadding));

	const focalCenterX = targetCenterX ?? (anchor.left + anchor.right) / 2;
	const rawLeft =
		horizontalAlign === "center"
			? focalCenterX - width / 2
			: anchor.left;
	const defaultLeft = clamp(rawLeft, viewport.left, viewport.right - width);

	interface Candidate {
		rect: Rect;
		side: PlacedSide;
	}

	const candidates: Candidate[] = [];

	const addVerticalCandidate = (
		left: number,
		top: number,
		height: number,
		side: "above" | "below",
	): void => {
		const clampedTop = clamp(top, viewport.top, viewport.bottom - height);
		candidates.push({
			rect: {
				left,
				top: clampedTop,
				right: left + width,
				bottom: clampedTop + height,
			},
			side,
		});
	};

	const tryHeights = (topAtBottomAlign: number | null, topAtTopAlign: number | null, side: "above" | "below"): void => {
		const lefts = [defaultLeft];
		for (const obs of paddedObstacles) {
			if (obs.right + gap + width <= viewport.right) {
				lefts.push(obs.right + gap);
			}
			if (obs.left - gap - width >= viewport.left) {
				lefts.push(obs.left - gap - width);
			}
		}

		for (const left of lefts) {
			if (topAtBottomAlign !== null) {
				const maxAvail = topAtBottomAlign - viewport.top;
				const h = clamp(baseHeight, effectiveMinHeight, Math.max(effectiveMinHeight, maxAvail));
				addVerticalCandidate(left, topAtBottomAlign - h, h, side);
				if (h < baseHeight) {
					addVerticalCandidate(left, topAtBottomAlign - baseHeight, baseHeight, side);
				}
			}
			if (topAtTopAlign !== null) {
				const maxAvail = viewport.bottom - topAtTopAlign;
				const h = clamp(baseHeight, effectiveMinHeight, Math.max(effectiveMinHeight, maxAvail));
				addVerticalCandidate(left, topAtTopAlign, h, side);
				if (h < baseHeight) {
					addVerticalCandidate(left, topAtTopAlign, baseHeight, side);
				}
			}
		}
	};

	// 1. Directly above & directly below anchor.
	tryHeights(anchor.top - gap, null, "above");
	tryHeights(null, anchor.bottom + gap, "below");

	// 2. Dodge obstacles by jumping above/below any obstacle near the anchor band.
	for (const obs of paddedObstacles) {
		tryHeights(obs.top - gap, null, "above");
		tryHeights(null, obs.bottom + gap, "below");
	}

	// 3. Lateral placements (right / left of anchor) if vertical bands are heavily blocked by block math.
	const rawLateralTop =
		targetCenterY !== undefined ? targetCenterY - baseHeight / 2 : anchor.top;
	const lateralTop = clamp(rawLateralTop, viewport.top, viewport.bottom - baseHeight);
	if (anchor.right + gap + width <= viewport.right) {
		candidates.push({
			rect: {
				left: anchor.right + gap,
				top: lateralTop,
				right: anchor.right + gap + width,
				bottom: lateralTop + baseHeight,
			},
			side: "right",
		});
	}
	if (anchor.left - gap - width >= viewport.left) {
		candidates.push({
			rect: {
				left: anchor.left - gap - width,
				top: lateralTop,
				right: anchor.left - gap,
				bottom: lateralTop + baseHeight,
			},
			side: "left",
		});
	}

	let best: Candidate | null = null;
	let bestScore = Number.POSITIVE_INFINITY;

	for (const cand of candidates) {
		const anchorHit = rectOverlapArea(cand.rect, paddedAnchor);
		let obstacleHit = 0;
		for (const obs of paddedObstacles) {
			obstacleHit += rectOverlapArea(cand.rect, obs);
		}
		const clipped = clippedArea(cand.rect, viewport);
		const heightLoss = Math.max(0, baseHeight - rectHeight(cand.rect));
		const dist = anchorDistance(cand.rect, anchor);
		const horizontalDrift = Math.abs(cand.rect.left - defaultLeft) * 0.2;
		const sidePenalty =
			cand.side === preferredSide
				? 0
				: cand.side === "above" || cand.side === "below"
					? 24
					: 90;

		const score =
			anchorHit * 10000 +
			obstacleHit * 1500 +
			clipped * 600 +
			heightLoss * 2.5 +
			dist +
			horizontalDrift +
			sidePenalty;

		if (score < bestScore) {
			bestScore = score;
			best = cand;
		}
	}

	if (!best) {
		const fallbackTop = clamp(anchor.top - gap - baseHeight, viewport.top, viewport.bottom - baseHeight);
		return {
			left: defaultLeft,
			top: fallbackTop,
			width,
			height: baseHeight,
			maxHeight: baseHeight,
			side: preferredSide,
		};
	}

	const finalHeight = rectHeight(best.rect);
	return {
		left: Math.round(best.rect.left),
		top: Math.round(best.rect.top),
		width: Math.round(rectWidth(best.rect)),
		height: Math.round(finalHeight),
		maxHeight: Math.round(finalHeight),
		side: best.side,
	};
}

/**
 * Places the VS Code-style detail/preview pane flush against `listRect` (-1px shared border),
 * following VS Code's `SuggestDetailsOverlay`: East -> West -> South/North,
 * top-aligned when the list is below the cursor and bottom-aligned when the list is above.
 */
export function placeDetailPanel(
	listRect: Rect,
	desiredWidth: number,
	desiredHeight: number,
	viewport: Rect,
	obstacles: Rect[],
	preferAlignAtTop = true,
): FloatingPlacement {
	const width = Math.min(desiredWidth, Math.max(160, rectWidth(viewport) - 12));
	const height = Math.min(desiredHeight, Math.max(100, rectHeight(viewport)));
	const borderOverlap = 1;

	const alignedTop = preferAlignAtTop
		? clamp(listRect.top, viewport.top, viewport.bottom - height)
		: clamp(listRect.bottom - height, viewport.top, viewport.bottom - height);

	const eastRect: Rect = {
		left: listRect.right - borderOverlap,
		top: alignedTop,
		right: listRect.right - borderOverlap + width,
		bottom: alignedTop + height,
	};
	const westRect: Rect = {
		left: listRect.left + borderOverlap - width,
		top: alignedTop,
		right: listRect.left + borderOverlap,
		bottom: alignedTop + height,
	};

	const listWidth = Math.max(width, rectWidth(listRect));
	const southTop = listRect.bottom - borderOverlap;
	const southRect: Rect = {
		left: clamp(listRect.left, viewport.left, viewport.right - listWidth),
		top: southTop,
		right: clamp(listRect.left, viewport.left, viewport.right - listWidth) + listWidth,
		bottom: southTop + height,
	};
	const northTop = listRect.top + borderOverlap - height;
	const northRect: Rect = {
		left: clamp(listRect.left, viewport.left, viewport.right - listWidth),
		top: northTop,
		right: clamp(listRect.left, viewport.left, viewport.right - listWidth) + listWidth,
		bottom: northTop + height,
	};

	const candidates: Array<{ rect: Rect; side: PlacedSide; orderPenalty: number }> = [
		{ rect: eastRect, side: "right", orderPenalty: 0 },
		{ rect: westRect, side: "left", orderPenalty: 12 },
		preferAlignAtTop
			? { rect: southRect, side: "below", orderPenalty: 35 }
			: { rect: northRect, side: "above", orderPenalty: 35 },
		preferAlignAtTop
			? { rect: northRect, side: "above", orderPenalty: 55 }
			: { rect: southRect, side: "below", orderPenalty: 55 },
	];

	let best = candidates[0]!;
	let bestScore = Number.POSITIVE_INFINITY;

	for (const cand of candidates) {
		const clipped = clippedArea(cand.rect, viewport);
		let obsHit = 0;
		for (const obs of obstacles) {
			obsHit += rectOverlapArea(cand.rect, obs);
		}
		const score = clipped * 1000 + obsHit * 800 + cand.orderPenalty;
		if (score < bestScore) {
			bestScore = score;
			best = cand;
		}
	}

	const clampedLeft = clamp(best.rect.left, viewport.left, viewport.right - rectWidth(best.rect));
	const clampedTop = clamp(best.rect.top, viewport.top, viewport.bottom - rectHeight(best.rect));

	return {
		left: Math.round(clampedLeft),
		top: Math.round(clampedTop),
		width: Math.round(rectWidth(best.rect)),
		height: Math.round(rectHeight(best.rect)),
		maxHeight: Math.round(rectHeight(best.rect)),
		side: best.side,
	};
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
	const top = Math.max(margin, scrollerRect.top + margin);
	const right = Math.min(winW - margin, scrollerRect.right - margin);
	const bottom = Math.min(winH - margin, scrollerRect.bottom - margin);

	return {
		left,
		top,
		right: Math.max(left + 120, right),
		bottom: Math.max(top + 80, bottom),
	};
}

/**
 * Collects bounding rectangles of Obsidian's rendered block-math / embed widgets
 * currently visible in the editor so floating popups avoid occluding them.
 */
export function collectMathObstacles(view: EditorView, extraObstacles: Rect[] = []): Rect[] {
	const obstacles: Rect[] = [...extraObstacles];
	const seen = new Set<Element>();
	const nodes = view.dom.querySelectorAll(
		".cm-embed-block.cm-math, .cm-embed-block, .math-block, mjx-container[display='true']",
	);

	for (const el of Array.from(nodes)) {
		if (seen.has(el)) {
			continue;
		}
		seen.add(el);
		const rect = el.getBoundingClientRect();
		if (rect.width < 12 || rect.height < 12) {
			continue;
		}
		obstacles.push({
			left: rect.left,
			top: rect.top,
			right: rect.right,
			bottom: rect.bottom,
		});
	}

	return obstacles;
}

/**
 * Checks whether Obsidian Live Preview is currently rendering a native block-math
 * preview adjacent to the active `$$...$$` range.
 */
export function isNativeBlockMathPreviewVisible(view: EditorView, rangeRect: Rect | null): boolean {
	if (!view.dom.closest(".markdown-source-view.is-live-preview")) {
		return false;
	}
	if (!rangeRect) {
		return false;
	}
	const widgets = view.dom.querySelectorAll(".cm-embed-block.cm-math, .cm-embed-block mjx-container");
	for (const widget of Array.from(widgets)) {
		const rect = widget.getBoundingClientRect();
		if (rect.height < 10 || rect.width < 10) {
			continue;
		}
		const verticalDist = Math.max(0, rect.top - rangeRect.bottom, rangeRect.top - rect.bottom);
		if (verticalDist < 120) {
			return true;
		}
	}
	return false;
}
