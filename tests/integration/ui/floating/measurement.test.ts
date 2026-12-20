// @vitest-environment jsdom
import { describe, test, vi } from "vitest";
import assert from "node:assert/strict";
import { mountEditor } from "../../../support/view.helper.ts";
import { detectMathContext } from "../../../../src/math/mathParser.ts";
import { getEditorViewportRect, getNativeBlockPreview } from "../../../../src/ui/floating/measurement.ts";
import { placeFloatingRect, type Rect } from "../../../../src/ui/floating/geometry.ts";

function viewportForPane(groupTop: number | null, editorTop: number): Rect {
	const { view, scroller } = mountEditor();
	vi.stubGlobal("innerWidth", 1200);
	vi.stubGlobal("innerHeight", 800);
	scroller.mockReturnValue(new DOMRect(300, editorTop, 700, 780 - editorTop));
	if (groupTop !== null) {
		const group = document.body.createDiv("workspace-tabs");
		group.appendChild(view.dom);
		vi.spyOn(group, "getBoundingClientRect").mockReturnValue(new DOMRect(0, groupTop, 1000, 800));
	}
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
		const { view } = mountEditor();
		view.dom.classList.add("markdown-source-view", "is-live-preview");
		const rect = new DOMRect(50, 260, 490, 55);
		const neighbor = view.contentDOM.createDiv("math-block");
		const own = view.contentDOM.createDiv("math-block");
		const measured = vi.spyOn(neighbor, "getBoundingClientRect");
		vi.spyOn(own, "getBoundingClientRect").mockReturnValue(rect);
		vi.spyOn(view, "posAtDOM").mockImplementation(node => node === own ? math.to : math.to + 2);
		assert.equal(getNativeBlockPreview(view, math), rect);
		own.remove();
		assert.equal(getNativeBlockPreview(view, math), null);
		assert.equal(measured.mock.calls.length, 0);
	});

	test("skip native widget lookups for inline and unfinished display formulas", () => {
		const { view } = mountEditor();
		const lookup = vi.spyOn(view.dom, "closest");
		assert.equal(getNativeBlockPreview(view, detectMathContext("$x$", 2)!), null);
		assert.equal(getNativeBlockPreview(view, detectMathContext("$$x", 3)!), null);
		assert.equal(lookup.mock.calls.length, 0);
	});
});
