import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { gridCompletion, insertionTemplate } from "../../../../src/catalog/gridEntries.ts";
import { gridKey } from "../../../../src/features/navigation/gridNavigation.ts";
import { jumpToNextTabStop } from "../../../../src/features/navigation/tabStops.ts";
import { tabStopsField, pendingTabStops } from "../../../../src/features/navigation/tabStopState.ts";
import { editor } from "../../../support/editor.helper.ts";

function gridEditor(query: string, inline = false) {
	const delim = inline ? "$" : "$$";
	const e = editor(delim + delim, delim.length);
	e.insert(insertionTemplate(gridCompletion(query, "command")!, inline));
	return e;
}

describe("Grid editing and Tab navigation", () => {
	test("fill six cells, return to the previous row, then exit", () => {
		const e = gridEditor("bmat2x3");
		for (let i = 1; i <= 6; i++) {
			e.type(String(i));
			assert.ok(gridKey(e.view, "next"));
			if (i === 3) {
				assert.ok(gridKey(e.view, "prev"));
				assert.ok(e.text().includes("3| "));
				assert.ok(gridKey(e.view, "next"));
			}
		}
		assert.equal(e.text(), "$$\\begin{bmatrix}\n\t1 & 2 & 3 \\\\\n\t4 & 5 & 6\n\\end{bmatrix}|$$");
		assert.equal(e.view.state.field(tabStopsField), null);
	});

	test("a nested fraction owns both Tabs before returning to the next cell", () => {
		const e = gridEditor("pmat2");
		e.insert("\\frac{$1}{$2}$0");
		for (const value of ["a", "b"]) {
			e.type(value);
			assert.ok(!gridKey(e.view, "next"));
			assert.ok(jumpToNextTabStop(e.view));
		}
		assert.ok(gridKey(e.view, "next"));
		assert.ok(e.text().includes("\\frac{a}{b} & |"));
		assert.ok(gridKey(e.view, "exit"));
		assert.ok(e.text().endsWith("\\end{pmatrix}|$$"));
	});

	test("adding a row and column preserves populated cells in a handwritten array", () => {
		const doc = "$$\\begin{array}{lr}a & b \\\\ c & d\\end{array}$$";
		const e = editor(doc, doc.indexOf("a &") + 1);
		assert.ok(gridKey(e.view, "column"));
		assert.equal(e.text(), "$$\\begin{array}{llr}a & | & b \\\\ c &  & d\\end{array}$$");
		e.type("z");
		assert.ok(gridKey(e.view, "row"));
		e.type("1");
		for (const n of ["2", "3"]) {
			assert.ok(gridKey(e.view, "next"));
			e.type(n);
		}
		assert.ok(e.text().includes("1 & 2 & 3| \\\\ c &  & d"));
	});

	test("cases, aligned and inline matrices retain their separator style", () => {
		for (const [cmd, token] of [["cases2", ", & "], ["align2", " &= "]] as const) {
			const e = gridEditor(cmd);
			assert.ok(!gridKey(e.view, "column"));
			assert.ok(gridKey(e.view, "row"));
			assert.ok(e.text().includes("\n\t|" + token));
		}
		const e = gridEditor("mat1x3", true);
		assert.ok(gridKey(e.view, "row"));
		assert.ok(gridKey(e.view, "column"));
		assert.ok(!e.text().includes("\n"));
		assert.equal((e.text().match(/&/g) ?? []).length, 6);
	});

	test("editing a nested matrix remaps its parent and exits cleanly", () => {
		const e = gridEditor("bmat2");
		e.insert(gridCompletion("mat1x2", "command")!.insert);
		assert.ok(gridKey(e.view, "column"));
		assert.ok(gridKey(e.view, "row"));
		assert.ok(gridKey(e.view, "exit"));
		assert.ok(gridKey(e.view, "next"));
		assert.ok(e.text().includes("\\end{matrix} & |"));
	});

	test("do not consume normal editor keys outside grids or during menu selection", () => {
		for (const doc of ["hello", "$x$", "\\begin{matrix}x\\end{matrix}", "\x60$\\begin{matrix}x\\end{matrix}$\x60"]) {
			const e = editor(doc, doc.indexOf("}x") + 1);
			for (const action of ["row", "column", "exit", "next", "prev"] as const) {
				assert.ok(!gridKey(e.view, action));
			}
		}
		const doc = "$\\begin{pmatrix}x\\end{pmatrix}$";
		const e = editor(doc, doc.indexOf("}x") + 1, true);
		assert.ok(!gridKey(e.view, "row"));
		assert.ok(!gridKey(e.view, "next"));
	});

	test("grow a vector without losing the final stop or changing its neighbours", () => {
		const e = gridEditor("mat2x1");
		e.type("x");
		assert.ok(gridKey(e.view, "row"));
		e.type("y");
		assert.ok(gridKey(e.view, "next"));
		e.type("z");
		assert.ok(gridKey(e.view, "next"));
		assert.equal(e.text(), "$$\\begin{matrix}\n\tx \\\\\n\ty \\\\\n\tz\n\\end{matrix}|$$");
	});

	test("the exit command works while the menu blocks row insertion", () => {
		const doc = "$\\begin{matrix}\\fra & 2\\end{matrix}$";
		const e = editor(doc, doc.indexOf(" &"), true);
		assert.ok(!gridKey(e.view, "row"));
		assert.ok(gridKey(e.view, "exit"));
		assert.ok(e.text().endsWith("\\end{matrix}|$"));
	});

	test("inserting a column does not rewrite ragged rows or complex column specs", () => {
		for (const body of ["\\begin{matrix}a & b \\\\ c\\end{matrix}", "\\begin{array}{c|r}a & b\\end{array}"]) {
			const doc = "$" + body + "$";
			const e = editor(doc, doc.indexOf("a &") + 1);
			assert.ok(!gridKey(e.view, "column"));
			assert.equal(e.view.state.doc.toString(), doc);
		}
	});

	test("aligned input keeps the equals sign and row indentation on extension", () => {
		const e = gridEditor("align2");
		e.type("x");
		gridKey(e.view, "next");
		e.type("1");
		gridKey(e.view, "row");
		e.type("y");
		gridKey(e.view, "next");
		e.type("2");
		assert.ok(e.text().includes("\n\tx &= 1 \\\\\n\ty &= 2|"));
	});

	test("inline matrices work before the final math delimiter is typed", () => {
		const e = editor("$");
		e.insert(insertionTemplate(gridCompletion("mat1x2", "command")!, true));
		assert.ok(gridKey(e.view, "next"));
		assert.ok(gridKey(e.view, "exit"));
		assert.ok(e.text().endsWith("\\end{matrix}|"));
	});

	test("moving back skips dots in populated cells including nested expressions", () => {
		const e = gridEditor("mat2");
		gridKey(e.view, "next");
		e.type("x");
		gridKey(e.view, "prev");
		const pending = pendingTabStops(e.view.state.field(tabStopsField), e.view.state.selection.main.head);
		assert.deepEqual(pending.map(s => s.tabIndex), [3, 4]);
	});
});
