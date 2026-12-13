import assert from "node:assert/strict";
import test from "node:test";
import {
	placeDetailPanel,
	placeFloatingRect,
	rectOverlapArea,
	type Rect,
} from "../src/editor/floatingLayout.ts";

const VIEWPORT: Rect = { left: 20, top: 20, right: 1000, bottom: 720 };

test("places IntelliSense below cursor when clear", () => {
	const anchor: Rect = { left: 200, top: 150, right: 208, bottom: 172 };
	const placed = placeFloatingRect({
		anchor,
		desiredWidth: 340,
		desiredHeight: 240,
		viewport: VIEWPORT,
		obstacles: [],
		preferredSide: "below",
	});
	assert.equal(placed.side, "below");
	assert.ok(placed.top >= anchor.bottom);
});

test("flips IntelliSense above cursor when native block-math preview occupies space below", () => {
	const anchor: Rect = { left: 220, top: 320, right: 228, bottom: 342 };
	// Simulated Obsidian `.cm-embed-block.cm-math` right below the active $$...$$ line
	const blockMathPreview: Rect = { left: 160, top: 350, right: 640, bottom: 520 };

	const placed = placeFloatingRect({
		anchor,
		desiredWidth: 340,
		desiredHeight: 240,
		viewport: VIEWPORT,
		obstacles: [blockMathPreview],
		preferredSide: "below",
		gap: 6,
		obstaclePadding: 6,
	});

	assert.equal(placed.side, "above");
	const placedRect: Rect = {
		left: placed.left,
		top: placed.top,
		right: placed.left + placed.width,
		bottom: placed.top + placed.height,
	};
	assert.equal(rectOverlapArea(placedRect, blockMathPreview), 0);
	assert.equal(rectOverlapArea(placedRect, anchor), 0);
});

test("preview card dodges both block-math obstacle and IntelliSense popup", () => {
	const formulaAnchor: Rect = { left: 180, top: 260, right: 320, bottom: 282 };
	const blockMathAbove: Rect = { left: 160, top: 130, right: 620, bottom: 250 };
	const suggestBelow: Rect = { left: 240, top: 290, right: 590, bottom: 510 };

	const placed = placeFloatingRect({
		anchor: formulaAnchor,
		desiredWidth: 260,
		desiredHeight: 84,
		viewport: VIEWPORT,
		obstacles: [blockMathAbove, suggestBelow],
		preferredSide: "above",
		gap: 8,
		obstaclePadding: 6,
	});

	const placedRect: Rect = {
		left: placed.left,
		top: placed.top,
		right: placed.left + placed.width,
		bottom: placed.top + placed.height,
	};
	assert.equal(rectOverlapArea(placedRect, formulaAnchor), 0);
	assert.equal(rectOverlapArea(placedRect, blockMathAbove), 0);
	assert.equal(rectOverlapArea(placedRect, suggestBelow), 0);
});

test("detail panel attaches flush right (-1px border) and flips left near right viewport edge", () => {
	const leftList: Rect = { left: 120, top: 200, right: 460, bottom: 440 };
	const rightSide = placeDetailPanel(leftList, 240, 200, VIEWPORT, [], true);
	assert.equal(rightSide.side, "right");
	assert.equal(rightSide.left, 459);
	assert.equal(rightSide.top, 200);

	const bottomAligned = placeDetailPanel(leftList, 240, 200, VIEWPORT, [], false);
	assert.equal(bottomAligned.side, "right");
	assert.equal(bottomAligned.top + bottomAligned.height, 440);

	const edgeList: Rect = { left: 720, top: 200, right: 980, bottom: 440 };
	const flipped = placeDetailPanel(edgeList, 240, 200, VIEWPORT, [], true);
	assert.equal(flipped.side, "left");
	assert.equal(flipped.left + flipped.width, edgeList.left + 1);
});

test("preview card centers on cursor and tracks cursor across wide formulas", () => {
	const wideFormula: Rect = { left: 160, top: 300, right: 760, bottom: 322 };

	const atStart = placeFloatingRect({
		anchor: wideFormula,
		desiredWidth: 240,
		desiredHeight: 80,
		viewport: VIEWPORT,
		obstacles: [],
		preferredSide: "above",
		horizontalAlign: "center",
		targetCenterX: 180,
	});
	// 180 - 240/2 = 60
	assert.equal(atStart.left, 60);

	const atMiddle = placeFloatingRect({
		anchor: wideFormula,
		desiredWidth: 240,
		desiredHeight: 80,
		viewport: VIEWPORT,
		obstacles: [],
		preferredSide: "above",
		horizontalAlign: "center",
		targetCenterX: 460,
	});
	// 460 - 240/2 = 340
	assert.equal(atMiddle.left, 340);

	const atRightEdge = placeFloatingRect({
		anchor: wideFormula,
		desiredWidth: 240,
		desiredHeight: 80,
		viewport: VIEWPORT,
		obstacles: [],
		preferredSide: "above",
		horizontalAlign: "center",
		targetCenterX: 950,
	});
	// Clamped to viewport.right (1000) - 240 = 760
	assert.equal(atRightEdge.left, 760);

	const fallbackCentered = placeFloatingRect({
		anchor: { left: 400, top: 300, right: 520, bottom: 322 },
		desiredWidth: 240,
		desiredHeight: 80,
		viewport: VIEWPORT,
		obstacles: [],
		preferredSide: "above",
		horizontalAlign: "center",
	});
	// Formula midpoint is 460 -> 460 - 120 = 340
	assert.equal(fallbackCentered.left, 340);
});
