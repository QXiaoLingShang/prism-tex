import assert from "node:assert/strict";
import test from "node:test";
import type { EditorView } from "@codemirror/view";
import { detectMathContext } from "../src/math/mathParser.ts";
import { DEFAULT_SETTINGS } from "../src/settings/settings.ts";
import {
	getEditorViewportRect,
	getNativeBlockPreview,
	placeSuggestionList,
	placeDetailPanel,
	placeFloatingRect,
	rectOverlapArea,
	type Rect,
} from "../src/ui/floatingLayout.ts";

const VIEWPORT: Rect = { left: 20, top: 20, right: 1000, bottom: 720 };

function viewportForPane(groupTop: number | null, editorTop: number): Rect {
	const view = {
		dom: {
			ownerDocument: { defaultView: { innerWidth: 1200, innerHeight: 800 } },
			closest: () => groupTop === null ? null : {
				getBoundingClientRect: () => ({ top: groupTop }),
			},
		},
		scrollDOM: {
			getBoundingClientRect: () => ({ left: 300, top: editorTop, right: 1000, bottom: 780 }),
		},
	} as unknown as EditorView;
	return getEditorViewportRect(view, 10);
}

test("the first line can use the header space above the editor for its preview", () => {
	const viewport = viewportForPane(0, 78);
	assert.deepEqual(viewport, { left: 310, top: 10, right: 990, bottom: 770 });
	const preview = placeFloatingRect({
		anchor: { left: 420, top: 94, right: 480, bottom: 115 },
		desiredWidth: 200, desiredHeight: 66, viewport,
		obstacles: [], preferredSide: "above",
	});
	assert.equal(preview.side, "above");
	assert.equal(preview.top, 20);
});

test("the top limit respects stacked panes and the owning window", () => {
	assert.equal(viewportForPane(400, 478).top, 410);
	assert.equal(viewportForPane(-5, 73).top, 10);
	assert.equal(viewportForPane(null, 78).top, 10);
});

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

test("preview has no space when the block above and the menu below leave no gap", () => {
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

	assert.equal(placed.height, 0);
});

test("detail panel attaches flush right (-1px border) and flips left near right viewport edge", () => {
	const leftList: Rect = { left: 120, top: 200, right: 460, bottom: 440 };
	const rightSide = placeDetailPanel(leftList, 240, 200, VIEWPORT, [], true);
	assert.ok(rightSide);
	assert.equal(rightSide.side, "right");
	assert.equal(rightSide.left, 459);
	assert.equal(rightSide.top, 200);

	const bottomAligned = placeDetailPanel(leftList, 240, 200, VIEWPORT, [], false);
	assert.ok(bottomAligned);
	assert.equal(bottomAligned.side, "right");
	assert.equal(bottomAligned.top + bottomAligned.height, 440);

	const edgeList: Rect = { left: 720, top: 200, right: 980, bottom: 440 };
	const flipped = placeDetailPanel(edgeList, 240, 200, VIEWPORT, [], true);
	assert.ok(flipped);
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

test("active preview protection remains opt-in", () => {
	assert.equal(DEFAULT_SETTINGS.avoidMathBlocks, false);
});

test("shortens a long list and keeps its side as results narrow", () => {
	for (const desiredHeight of [310, 54]) {
		const options = {
			anchor: { left: 200, top: 510, right: 208, bottom: 532 },
			desiredWidth: 340, desiredHeight, minHeight: 120,
			viewport: VIEWPORT, obstacles: [], preferredSide: "below" as const,
		};
		const below = placeFloatingRect(options);
		assert.equal(below.side, "below");
		assert.equal(below.top, 540);
		assert.equal(below.height, Math.min(180, desiredHeight));

		const above = placeFloatingRect({
			...options, anchor: { left: 200, top: 630, right: 208, bottom: 652 },
		});
		assert.equal(above.side, "above");
		assert.equal(above.top + above.height, 622);
	}
});

test("narrow panes stack details away from the cursor or leave them out", () => {
	const viewport = { left: 0, top: 0, right: 300, bottom: 480 };
	const list = { left: 0, top: 128, right: 300, bottom: 320 };
	const below = placeDetailPanel(list, 280, 200, viewport, [], true);
	assert.ok(below);
	assert.equal(below.top, list.bottom - 1);
	assert.equal(below.top + below.height, viewport.bottom);
	const above = placeDetailPanel(list, 280, 200, viewport, [], false);
	assert.ok(above);
	assert.equal(above.top + above.height, list.top + 1);
	assert.equal(placeDetailPanel({ ...list, bottom: 440 }, 280, 200, viewport, [], true), null);
});

test("the preview yields to the suggestion list even without math block avoidance", () => {
	const options = {
		anchor: { left: 180, top: 100, right: 320, bottom: 122 },
		desiredWidth: 260, desiredHeight: 84, minHeight: 64,
		viewport: VIEWPORT, preferredSide: "below" as const,
		obstacles: [{ left: 220, top: 126, right: 600, bottom: 342 }],
	};
	const preview = placeFloatingRect(options);
	assert.equal(preview.side, "above");
	assert.equal(preview.height, 72);
	assert.equal(preview.top, VIEWPORT.top);
	assert.equal(placeFloatingRect({ ...options, obstacles: [] }).side, "below");
});

test("only the active display formula owns the Live Preview widget at its closing delimiter", () => {
	const doc = "$$a$$\n\n$$\nx = y\n$$\n\n$$b$$";
	const math = detectMathContext(doc, doc.indexOf("x") + 1)!;
	const rect = { left: 50, top: 260, right: 540, bottom: 315, width: 490, height: 55 };
	const neighbor = { offset: math.to + 2, getBoundingClientRect() { throw Error("measured unrelated preview"); } };
	const own = { offset: math.to, getBoundingClientRect: () => rect };
	const nodes = [neighbor, own];
	const view = {
		dom: { closest: () => true },
		contentDOM: { querySelectorAll: () => nodes },
		posAtDOM: (node: typeof own) => node.offset,
		scrollDOM: { getBoundingClientRect: () => VIEWPORT },
	} as unknown as EditorView;
	assert.equal(getNativeBlockPreview(view, math), rect);
	nodes.pop();
	assert.equal(getNativeBlockPreview(view, math), null);
});

test("skip native widget lookups for inline and unfinished display formulas", () => {
	const view = {} as EditorView;
	assert.equal(getNativeBlockPreview(view, detectMathContext("$x$", 2)!), null);
	assert.equal(getNativeBlockPreview(view, detectMathContext("$$x", 3)!), null);
});

test("suggestions stack past the active preview at the top of the pane", () => {
	const native = { left: 20, top: 68, right: 980, bottom: 138 };
	const options = {
		anchor: { left: 260, top: 32, right: 268, bottom: 54 },
		desiredWidth: 360, desiredHeight: 250,
		viewport: VIEWPORT, obstacles: [native], preferredSide: "below" as const,
	};
	const placed = placeSuggestionList(options, 26);
	assert.ok(placed.top >= native.bottom);
	assert.equal(placed.height, 250);
	const atBottom = placeSuggestionList({
		...options,
		anchor: { left: 260, top: 680, right: 268, bottom: 700 },
		obstacles: [{ left: 200, top: 590, right: 530, bottom: 672 }],
	}, 26);
	assert.ok(atBottom.top + atBottom.height <= 590);
	assert.equal(atBottom.height, 250);
});

test("the list clears a card above and a native preview below by moving beyond them", () => {
	const card = { left: 210, top: 225, right: 520, bottom: 300 };
	const native = { left: 20, top: 336, right: 980, bottom: 390 };
	const list = placeSuggestionList({
		anchor: { left: 260, top: 308, right: 268, bottom: 330 },
		desiredWidth: 360, desiredHeight: 250,
		viewport: VIEWPORT, obstacles: [card, native], preferredSide: "below",
	}, 26);
	assert.ok(list.top >= native.bottom);
	assert.equal(list.height, 250);
});
