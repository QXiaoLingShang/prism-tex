import { describe, test } from "vitest";
import assert from "node:assert/strict";
import type { EditorView } from "@codemirror/view";
import { detectMathContext } from "../../../src/math/mathParser.ts";
import { getEditorViewportRect, getNativeBlockPreview, placeFloatingRect, type Rect } from "../../../src/ui/floatingLayout.ts";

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

describe("Editor viewport and native previews", () => {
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
});
