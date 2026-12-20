import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { endEditingEffect } from "../../../../src/editor/editing.ts";
import { inlinePreviewStateField, refreshPreviewEffect } from "../../../../src/editor/preview/previewState.ts";
import { gridKey } from "../../../../src/editor/navigation/gridNavigation.ts";
import { acceptSuggestEntry } from "../../../../src/editor/completion/completionActions.ts";
import { dismissSuggestEffect, refreshSuggestEffect } from "../../../../src/editor/completion/suggestState.ts";
import { jumpToNextTabStop } from "../../../../src/editor/navigation/tabStops.ts";
import { editing, tab } from "../../../support/editor.helper.ts";

describe("Live formula tracking", () => {
	test("entering or selecting a finished command previews it without starting completion", () => {
		const doc = "$\\frac{a+b}{c}+\\alpha$";
		const e = editing(doc, 4);
		e.check(false, true);
		for (const userEvent of ["select.pointer", "select", undefined]) {
			for (const [anchor, head] of [[3, 3], [6, 6], [2, 9], [9, 2], [0, 8], [9, 9]] as const) {
				e.view.dispatch({ selection: { anchor, head }, userEvent });
				e.view.dispatch({ effects: [refreshSuggestEffect.of(null), refreshPreviewEffect.of(null)] });
				e.check(false, anchor !== 0);
			}
		}
		e.type("z");
		e.check(false, true);
	});

	test("exiting the final Tab stop keeps the preview inside math", () => {
		const e = editing();
		e.type("\\fra");
		assert.ok(acceptSuggestEntry(e.view));
		e.check(false, true);
		e.type("x");
		assert.ok(jumpToNextTabStop(e.view));
		e.check(false, true);
		e.type("y");
		assert.ok(jumpToNextTabStop(e.view));
		e.check(false, true);
		assert.equal(e.view.state.doc.toString(), "$\\frac{x}{y} $");
	});

	test("preview follows the current formula and hides for selections spanning formulas", () => {
		const e = editing("A $x+1$ and $y^2$ end", 0);
		for (const [anchor, head, expected] of [
			[4, 4, "x+1"], [6, 3, "x+1"], [14, 14, "y^2"], [3, 14, null],
			[14, 3, null], [16, 13, "y^2"], [17, 17, null],
		] as const) {
			e.view.dispatch({ selection: { anchor, head }, userEvent: "select.pointer" });
			e.check(false, expected !== null);
			assert.equal(e.view.state.field(inlinePreviewStateField)?.content ?? null, expected);
		}
	});

	test("closing completion leaves the current formula available for preview", () => {
		const e = editing("$x+ $", 3);
		e.type("\\fra");
		e.check(true, true);
		e.view.dispatch({ effects: dismissSuggestEffect.of(e.view.state.selection.main.head) });
		e.check(false, true);
		assert.equal(e.view.state.field(inlinePreviewStateField)?.content, "x+\\fra ");
	});

	test("toggling preview settings recomputes the current formula without typing", () => {
		const e = editing("$x$", 2);
		for (const enable of [false, true]) {
			e.settings.enableInlinePreview = enable;
			e.view.dispatch({ effects: refreshPreviewEffect.of(null) });
			e.check(false, enable);
		}
		const block = editing("$$\nx+y\n$$", 4);
		block.check(false, false);
		block.settings.previewBlockMath = true;
		block.view.dispatch({ effects: refreshPreviewEffect.of(null) });
		block.check(false, true);
		const partial = editing("$x+y", 4);
		partial.view.dispatch({ selection: { anchor: 2 } });
		assert.equal(partial.view.state.field(inlinePreviewStateField)?.content, "x");
		partial.settings.previewUnclosedMath = false;
		partial.view.dispatch({ effects: refreshPreviewEffect.of(null) });
		partial.check(false, false);
	});

	test("edits away from the caret update the formula and its position", () => {
		const e = editing("ab $x+y$", 5);
		e.view.dispatch({ changes: { from: 6, to: 7, insert: "z" } });
		assert.equal(e.view.state.field(inlinePreviewStateField)?.content, "x+z");
		e.view.dispatch({ changes: { from: 0, insert: "123" } });
		assert.equal(e.view.state.field(inlinePreviewStateField)?.from, 6);
		e.view.dispatch({ changes: { from: 7, to: 10, insert: " " } });
		e.check(false, false);
	});

	test("an unclosed preview tracks only inserted text across nested edits and cursor movement", () => {
		for (const enableTabStops of [true, false]) {
			const e = editing("$ trailing prose");
			e.settings.enableTabStops = enableTabStops;
			const preview = () => e.view.state.field(inlinePreviewStateField)?.content;
			e.type("ff");
			assert.ok(tab(e.view));
			assert.equal(preview(), "\\frac{}{}");
			e.type("sq");
			assert.ok(tab(e.view));
			e.type("x");
			assert.equal(preview(), "\\frac{\\sqrt{x}}{}");
			e.view.dispatch({ effects: endEditingEffect.of(null) });
			e.view.dispatch({ selection: { anchor: e.view.state.sliceDoc().indexOf("{}") + 1 } });
			e.type("2");
			assert.equal(preview(), "\\frac{\\sqrt{x}}{2}");
			e.view.dispatch({ changes: { from: 0, insert: "intro " } });
			assert.equal(preview(), "\\frac{\\sqrt{x}}{2}");
			e.view.dispatch({ selection: { anchor: e.view.state.sliceDoc().indexOf(" trailing") } });
			e.view.dispatch({ selection: { anchor: 14 } });
			assert.equal(preview(), "\\frac{\\sqrt{x}}{2}");
			e.view.dispatch({ changes: { from: e.view.state.sliceDoc().indexOf(" trailing"), insert: "+y$" } });
			assert.equal(preview(), "\\frac{\\sqrt{x}}{2}+y");
		}
	});

	test("replacing or leaving an open formula discards its inserted suffix", () => {
		const e = editing("$ prose");
		e.type("ff");
		tab(e.view);
		e.view.dispatch({ changes: { from: 0, to: e.view.state.doc.length, insert: "$a prose" },
			selection: { anchor: 2 }, userEvent: "input.paste" });
		assert.equal(e.view.state.field(inlinePreviewStateField)?.content, "a");
		e.view.dispatch({ selection: { anchor: 0 } });
		e.check(false, false);
	});

	test("open display math previews the entire inserted grid while keeping following prose out", () => {
		const e = editing("$$\n\nfollowing", 3);
		e.settings.previewBlockMath = true;
		e.type("bmat2x3");
		assert.ok(tab(e.view));
		const preview = () => e.view.state.field(inlinePreviewStateField)?.content;
		assert.ok(preview()?.endsWith("\\end{bmatrix}"));
		assert.ok(gridKey(e.view, "row"));
		assert.equal(preview(), e.view.state.sliceDoc(2).split("\nfollowing")[0]);
	});
});
