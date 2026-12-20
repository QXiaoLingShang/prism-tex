import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { gridKey } from "../../../../src/features/navigation/gridNavigation.ts";
import { editor } from "../../../support/editor.helper.ts";

function insertAt(marked: string): string {
	const e = editor(marked.replace("|", ""), marked.indexOf("|"));
	assert.ok(gridKey(e.view, "row"), marked);
	return e.text();
}

describe("Grid row insertion", () => {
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
});
