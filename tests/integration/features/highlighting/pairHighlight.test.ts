import { setComposing } from "../../../../src/editor/composition.ts";
import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { EditorSelection } from "@codemirror/state";
import { triggerSuggestOnView } from "../../../../src/features/completion/completionActions.ts";
import { structureDiagnostic } from "../../../../src/features/diagnostics/structureDiagnostics.ts";
import { editing, highlighted } from "../../../support/editor.helper.ts";

describe("Matching pair decorations", () => {
	test("the caret highlights only one nested pair, including both ends of a multiline environment", () => {
		const doc = "note\n$$\n\\begin{aligned}\n\\frac{\\sqrt{xy}}{[z]}\n\\end{aligned}\n$$";
		const e = editing(doc, doc.indexOf("xy"));
		assert.deepEqual(highlighted(e.view), ["{", "}"]);
		for (const token of ["\\begin", "\\end", "aligned"]) {
			e.view.dispatch({ selection: { anchor: doc.indexOf(token) + 2 } });
			assert.deepEqual(highlighted(e.view), ["\\begin{aligned}", "\\end{aligned}"]);
		}
		const anchor = doc.indexOf("xy") + 1;
		e.view.dispatch({ selection: { anchor } });
		assert.deepEqual(highlighted(e.view), []);
		e.view.dispatch({ selection: { anchor: doc.indexOf("[") } });
		assert.deepEqual(highlighted(e.view), ["[", "]"]);
		assert.equal(e.view.state.sliceDoc(), doc);
	});

	test("caret filtering keeps command interiors, spaced tags and invisible delimiters", () => {
		assert.deepEqual(highlighted(editing("$(a)", 3).view), ["(", ")"]);
		for (const [open, close] of [
			["\\begin   {matrix}", "\\end\n{matrix}"], ["\\langle", "\\rangle"],
			["\\left  .", "\\right|"], ["\\left\\langle", "\\right\\rangle"],
		] as const) {
			const doc = "$$\n" + open + " abc " + close + "\n$$";
			const { view } = editing(doc, 3);
			for (const token of [open, close]) {
				for (let i = 0; i <= token.length; i++) {
					view.dispatch({ selection: { anchor: doc.indexOf(token) + i } });
					assert.deepEqual(highlighted(view), [open, close], token + " at " + i);
				}
			}
			view.dispatch({ selection: { anchor: doc.indexOf("abc") + 1 } });
			assert.deepEqual(highlighted(view), []);
		}
	});

	test("matching pairs stay quiet for selections, IME composition, code and deleted partners", () => {
		const e = editing("$\\left( x \\right)$", 5);
		assert.deepEqual(highlighted(e.view), ["\\left(", "\\right)"]);
		e.view.dispatch({ effects: setComposing.of(true) });
		assert.deepEqual(highlighted(e.view), []);
		e.view.dispatch({ effects: setComposing.of(false) });
		assert.equal(highlighted(e.view).length, 2);
		e.view.dispatch({ selection: { anchor: 5, head: 8 } });
		assert.deepEqual(highlighted(e.view), []);
		e.view.dispatch({ selection: EditorSelection.create([EditorSelection.cursor(5), EditorSelection.cursor(8)]) });
		assert.deepEqual(highlighted(e.view), []);
		e.view.dispatch({ selection: { anchor: 5 }, changes: { from: 10, to: 17 } });
		assert.deepEqual(highlighted(e.view), []);
		assert.deepEqual(highlighted(editing("~~~\n$(x)$\n~~~", 6).view), []);
		assert.deepEqual(highlighted(editing("plain (x)", 7).view), []);
	});

	test("quoted code fences isolate completion, highlighting, diagnostics and preview", () => {
		for (const quote of ["> ", "> > ", ">> "]) {
			for (const fence of ["~~~", "```"]) {
				const prefix = quote + fence + "latex\n" + quote + "$\\begin{matrix}x";
				const e = editing(prefix + "}()$\n" + quote + fence, prefix.length);
				e.type("\\end{");
				e.check(false, false);
				assert.equal(triggerSuggestOnView(e.view), false);
				assert.equal(structureDiagnostic(e.view.state), null);
				e.view.dispatch({ selection: { anchor: prefix.length + 6 } });
				assert.deepEqual(highlighted(e.view), []);
			}
		}
	});
});
