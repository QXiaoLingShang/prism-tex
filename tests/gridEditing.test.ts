import assert from "node:assert/strict";
import test from "node:test";
import { activeGrid } from "../src/math/gridEditing.ts";
import { gridCompletion, insertionTemplate } from "../src/math/environments.ts";
import { gridKey } from "../src/editor/navigation/gridNavigation.ts";
import { jumpToNextTabStop } from "../src/editor/navigation/tabStops.ts";
import { tabStopsField, pendingTabStops } from "../src/editor/navigation/tabStopState.ts";
import { editor } from "./editor.ts";

function gridEditor(query: string, inline = false) {
	const delim = inline ? "$" : "$$";
	const e = editor(delim + delim, delim.length);
	e.insert(insertionTemplate(gridCompletion(query, "command")!, inline));
	return e;
}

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

test("environment detection ignores escaped, grouped and nested separators", () => {
	const doc = "$$\\begin{pmatrix}a\\&b & \\text{d&f} \\\\ \\begin{matrix}e & f\\end{matrix} & h\\end{pmatrix}$$";
	const outer = activeGrid(doc, doc.indexOf("h\\"))!;
	assert.deepEqual(outer.rows.map((r) => r.length), [2, 2]);
	const inner = activeGrid(doc, doc.indexOf("e & f"))!;
	assert.equal(inner.name, "matrix");
	assert.equal(inner.rows.length, 1);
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

function insertAt(marked: string): string {
	const e = editor(marked.replace("|", ""), marked.indexOf("|"));
	assert.ok(gridKey(e.view, "row"), marked);
	return e.text();
}

test("inserting a row on either side of a row break or between its slashes opens the same row", () => {
	const first = "$$\n\\begin{bmatrix}\n\ta & b";
	const tail = "\n\tc & d \\\\\n\te & f\n\\end{bmatrix}\n$$";
	const expected = first + " \\\\\n\t| &  \\\\" + tail;
	for (const end of ["| \\\\", " |\\\\", " \\|\\", " \\\\|"]) {
		assert.equal(insertAt(first + end + tail), expected);
	}
});

test("insertion after the middle row keeps the next row intact and Tab fills the inserted cells", () => {
	const prefix = "$$\n\\begin{pmatrix}\n  a & b & c \\\\\n  d & e & f \\\\";
	const suffix = "\n  g & h & i\n\\end{pmatrix}\n$$";
	const e = editor(prefix + suffix, prefix.length);
	assert.ok(gridKey(e.view, "row"));
	assert.equal(e.text(), prefix + "\n  | &  &  \\\\" + suffix);
	for (const value of ["1", "2", "3"]) {
		e.type(value);
		assert.ok(gridKey(e.view, "next"));
	}
	assert.equal(e.text(), prefix + "\n  1 & 2 & 3 \\\\\n  g| & h & i\n\\end{pmatrix}\n$$");
});

test("spacing, trailing spaces and row comments remain attached to the original row", () => {
	const prefix = "$$\\begin{matrix}\n\ta & b ";
	const suffix = "\n\tc & d\n\\end{matrix}$$";
	for (const end of ["\\\\|[3pt]", "\\\\[3pt]|   ", "\\\\[3pt]   |", "\\\\| % note", "\\\\ % note|"]) {
		assert.equal(insertAt(prefix + end + suffix), prefix + end.replace("|", "") + "\n\t| &  \\\\" + suffix);
	}
});

test("a caret after the physical newline belongs to the following row", () => {
	const prefix = "$$\\begin{matrix}\n\ta & b \\\\\n  ";
	const suffix = "\n\\end{matrix}$$";
	assert.equal(insertAt(prefix + "|c & d" + suffix), prefix + "c & d \\\\\n  | & " + suffix);
});

test("row insertion preserves inline formatting and uses the current row width", () => {
	assert.equal(insertAt("$\\begin{matrix}a & b \\\\| c\\end{matrix}$"),
		"$\\begin{matrix}a & b \\\\ | &  \\\\ c\\end{matrix}$");
});

test("insertion on a trailing row break reuses it without a phantom empty row", () => {
	assert.equal(insertAt("$$\\begin{matrix}\n\ta & b \\\\|\n\\end{matrix}$$"),
		"$$\\begin{matrix}\n\ta & b \\\\\n\t| & \n\\end{matrix}$$");
});

test("the new row break goes before the final comment, including after an escaped percent", () => {
	const doc = "$$\\begin{bmatrix}\n\t10\\% & 20\\% % total|\n\\end{bmatrix}$$";
	assert.equal(insertAt(doc), "$$\\begin{bmatrix}\n\t10\\% & 20\\% \\\\ % total\n\t| & \n\\end{bmatrix}$$");
});

test("repeated row insertion opens consecutive rows, preserving the original neighbours", () => {
	const a = "$$\\begin{matrix}\n\ta & b \\\\";
	const b = "\n\tc & d\n\\end{matrix}$$";
	const e = editor(a + b, a.length);
	assert.ok(gridKey(e.view, "row"));
	assert.ok(gridKey(e.view, "row"));
	e.type("x");
	assert.ok(gridKey(e.view, "next"));
	e.type("y");
	assert.equal(e.text(), a + "\n\t &  \\\\\n\tx & y| \\\\" + b);
});


test("adding a column edits all rows before comments with absolute document offsets", () => {
	const doc = "prefix $a$\n$$\n\\begin{matrix}\n1 & 2 \\\\\n3 & 4\\% % note\n\\end{matrix}\n$$\nsuffix";
	const e = editor(doc, doc.indexOf("2") + 1);
	assert.ok(gridKey(e.view, "column"));
	assert.equal(e.text(), doc.replace("2 ", "2 & | ").replace("4\\% ", "4\\% &  "));
	assert.ok(gridKey(e.view, "next"));
	e.type("z");
	assert.ok(e.text().includes("3z| & 4\\% &  % note"));
});

test("Tab never lands in a cell comment or the preceding row's break comment", () => {
	const doc = "$$\n\\begin{matrix}\n1 & 2 \\\\ % first\n  & 4 % last\n\\end{matrix}\n$$";
	const e = editor(doc, doc.indexOf("2") + 1);
	assert.ok(gridKey(e.view, "next"));
	e.type("3");
	assert.ok(gridKey(e.view, "next"));
	e.type("x");
	assert.equal(e.text(), doc.replace("\n  &", "\n 3 &").replace("4 %", "4x| %"));
});

test("a starred row separator keeps its spacing when opening a row", () => {
	const start = "$$\n\\begin{matrix}\na & b \\\\*[3pt]";
	const end = "\nc & d\n\\end{matrix}\n$$";
	assert.equal(insertAt(start + "|" + end), start + "\n\t| &  \\\\" + end);
});
