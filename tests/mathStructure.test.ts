import assert from "node:assert/strict";
import test from "node:test";
import { EditorState } from "@codemirror/state";
import { mathAt, mathIndex, structureAt } from "../src/editor/mathIndex.ts";
import { scanMathStructure } from "../src/math/mathStructure.ts";

function pairs(source: string) {
	return [...new Set(scanMathStructure(source).pairs.values())].map(({ open, close }) =>
		[source.slice(open.from, open.to), source.slice(close.from, close.to)]);
}

test("nested TeX groups, scalable delimiters and environments keep source offsets", () => {
	const source = "🍎\\begin{align*}\n\\left.\\frac{(x)}{[y]}\\right|\\end{align*}";
	assert.deepEqual(pairs(source), [
		["(", ")"], ["{", "}"], ["[", "]"], ["{", "}"],
		["\\left.", "\\right|"], ["\\begin{align*}", "\\end{align*}"],
	]);
	const { pairs: index, environments } = scanMathStructure(source);
	assert.equal(index.get(2), index.get(source.length - 1));
	assert.equal(index.get(2)?.open.from, 2);
	assert.deepEqual(environments.map(tag => tag.name), ["align*", "align*"]);
});

test("comments, escaped percent signs, row breaks and command boundaries", () => {
	const source = "\\% \\{x\\} % [ \\end{fake}\n\\\\(x) \\langle y\\rangle \\leftarrow (z)";
	assert.deepEqual(pairs(source), [["\\{", "\\}"], ["(", ")"], ["\\langle", "\\rangle"], ["(", ")"]]);
	assert.deepEqual(scanMathStructure(source).environments, []);
	assert.deepEqual(pairs("\\left\\langle x \\right\\rangle"), [["\\left\\langle", "\\right\\rangle"]]);
});

test("unfinished or mismatched tokens do not invent partners", () => {
	for (const source of ["\\begin{a}x\\end{b}", "\\left(", "([)]", "(a,b]", "\\langlex\\rangle", "x}"]) {
		assert.deepEqual(pairs(source), [], source);
	}
});

test("reuse the current formula across caret moves and invalidate on edits or formula changes", () => {
	const state = EditorState.create({ doc: "$[x]$ and $(y)$", extensions: mathIndex });
	const first = structureAt(state, mathAt(state, 1)!);
	const moved = state.update({ selection: { anchor: 3 } }).state;
	assert.equal(structureAt(moved, mathAt(moved, 3)!), first);
	const edited = moved.update({ changes: { from: 3, to: 4, insert: ")" } }).state;
	assert.equal(structureAt(edited, mathAt(edited, 2)!).pairs.size, 0);
	assert.notEqual(structureAt(moved, mathAt(moved, 12)!), first);
});
