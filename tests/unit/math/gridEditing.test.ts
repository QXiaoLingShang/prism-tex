import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { activeGrid } from "../../../src/math/gridEditing.ts";

describe("Nested grid parsing", () => {
	test("environment detection ignores escaped, grouped and nested separators", () => {
		const doc = "$$\\begin{pmatrix}a\\&b & \\text{d&f} \\\\ \\begin{matrix}e & f\\end{matrix} & h\\end{pmatrix}$$";
		const outer = activeGrid(doc, doc.indexOf("h\\"))!;
		assert.deepEqual(outer.rows.map((r) => r.length), [2, 2]);
		const inner = activeGrid(doc, doc.indexOf("e & f"))!;
		assert.equal(inner.name, "matrix");
		assert.equal(inner.rows.length, 1);
	});
});
