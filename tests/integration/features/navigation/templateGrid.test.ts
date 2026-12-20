import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { gridKey, resumeGridNavigation } from "../../../../src/features/navigation/gridNavigation.ts";
import { tabStopsField } from "../../../../src/features/navigation/tabStopState.ts";
import { pressKey, input } from "../../../support/editor.helper.ts";

describe("Template and grid navigation", () => {
	test("numbered fields control both directions across a matrix boundary", () => {
		const e = input("foo = \\begin{matrix}$2 & $1\\end{matrix}+$3$0");
		const back = () => pressKey(e.view, "Shift-Tab");
		e.type("foo");
		assert.ok(e.tab());
		e.type("a");
		assert.ok(e.tab());
		assert.equal(e.text(), "$\\begin{matrix}¦ & a\\end{matrix}+$");
		assert.ok(back());
		assert.equal(e.text(), "$\\begin{matrix} & a¦\\end{matrix}+$");
		e.tab();
		e.type("b");
		assert.ok(e.tab());
		assert.equal(e.text(), "$\\begin{matrix}b & a\\end{matrix}+¦$");
		e.type("c");
		assert.ok(e.tab());
		assert.equal(e.text(), "$\\begin{matrix}b & a\\end{matrix}+c¦$");
		assert.equal(e.view.state.field(tabStopsField), null);
	});

	test("aligned templates skip unnumbered cells while generated tables visit every cell", () => {
		for (const query of ["align", "align2"]) {
			const e = input("");
			e.type(query);
			e.tab();
			e.type("x");
			e.tab();
			e.type("y");
			e.tab();
			assert.ok(e.text().includes(query === "align" ? "\\\\ &= ¦" : "\\\\ ¦ &="), e.text());
		}
	});

	test("short codes, personal bindings and sized grids can nest without ordinary words stealing Tab", () => {
		const e = input("dv = D$0");
		for (const word of ["ff", "in", "mat1x2", "dv", "pi", "sq", "sin"]) {
			e.type(word);
			assert.ok(e.tab(), word);
		}
		assert.equal(e.text(), "$\\frac{in}{\\begin{matrix} Dpi & \\sqrt{sin}¦ \\end{matrix}}$");
		assert.ok(e.tab());
		assert.ok(e.tab());
		assert.equal(e.text(), "$\\frac{in}{\\begin{matrix} Dpi & \\sqrt{sin} \\end{matrix}}¦$");
		assert.equal(e.view.state.field(tabStopsField), null);
	});

	test("handwritten matrices leave Tab to the host until navigation resumes", () => {
		const e = input("", "$\\begin{matrix}¦ & \\end{matrix}$");
		e.type("pi");
		assert.equal(e.tab(), false);
		const before = e.view.state;
		assert.ok(resumeGridNavigation(e.view, true));
		assert.equal(e.view.state, before);
		assert.ok(resumeGridNavigation(e.view));
		assert.equal(e.view.state.doc, before.doc);
		assert.ok(e.tab());
		assert.equal(e.text(), "$\\begin{matrix}pi & ¦\\end{matrix}$");
		e.type("\\alpha");
		assert.ok(e.tab());
		assert.ok(e.tab());
		assert.equal(e.text(), "$\\begin{matrix}pi & \\alpha\\end{matrix}¦$");
	});

	test("explicit exit and row insertion discard superseded fields but preserve the enclosing template", () => {
		for (const row of [true, false]) {
			const e = input("foo = \\begin{matrix}$1 & $2\\end{matrix}+$3$0");
			e.type("foo");
			e.tab();
			e.type("x");
			if (row) assert.ok(gridKey(e.view, "row"));
			assert.ok(gridKey(e.view, "exit"));
			assert.ok(e.tab());
			assert.ok(e.text().endsWith("\\end{matrix}+¦$"), e.text());
		}
	});
});
