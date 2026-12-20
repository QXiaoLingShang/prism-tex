import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import { mathAt, mathIndex } from "../../../src/editor/mathIndex.ts";
import { detectMathContext } from "../../../src/math/mathParser.ts";

function check(state: EditorState) {
	const doc = state.sliceDoc();
	for (let pos = 0; pos <= doc.length; pos++) {
		assert.deepEqual(mathAt(state, pos), detectMathContext(doc, pos), doc + " at " + pos);
	}
}

describe("Incremental math index", () => {
	test("nonadjacent changes update the final range even when the first change converges", () => {
		const old = EditorState.create({ doc: "title\ntext\n$x$\n$$\na+b\n$$\nend", extensions: mathIndex });
		const next = old.update({ changes: [
			{ from: 1, insert: "!" }, { from: old.doc.line(2).to, insert: "\n~~~" },
		] }).state;
		check(old);
		check(next);
		check(next.update({ changes: { from: 0, to: next.doc.line(4).from, insert: "汉🍎\n" } }).state);
		check(old);
	});

	test("incremental math matches the full scan after insertions, deletions and line breaks", () => {
		let seed = 11;
		function random(n: number) {
			seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
			return seed % n;
		}
		const tokens = ["", "a", "$", "$$", "$x$", "\\$", "\x60", "\n", "\n~~~\n", "\n$$\n", "汉🍎", "\n\x60\x60\x60\n"];
		let state = EditorState.create({ doc: "$$\nx\n$$\n\n~~~\n$y$\n~~~\n$z$\n", extensions: mathIndex });
		for (let i = 0; i < 180; i++) {
			const from = random(state.doc.length + 1);
			const to = Math.min(state.doc.length, from + random(6));
			state = state.update({ changes: { from, to, insert: tokens[random(tokens.length)]! } }).state;
			check(state);
		}
	});

	test("fences end at their opening quote depth or when the quote ends", () => {
		for (const doc of [
			"> ~~~\n> $a$\n> ~~~\n> $b$",
			"> ~~~\n> $a$\n$b$",
			"> > ~~~\n>> $a$\n> $b$",
			"~~~\n> ~~~\n$a$\n~~~\n$b$",
		]) {
			const state = EditorState.create({ doc, extensions: mathIndex });
			assert.equal(mathAt(state, doc.indexOf("a")), null);
			assert.equal(mathAt(state, doc.indexOf("b"))?.content, "b");
			check(state);
			check(state.update({ changes: { from: 0, insert: "> " } }).state);
		}
	});

	test("ordinary prose reuses the index and cursor queries share one immutable context", () => {
		const state = EditorState.create({ doc: "text\n$x$\n".repeat(250), extensions: mathIndex });
		const next = state.update({ changes: { from: 1, insert: "abc" } }).state;
		assert.equal(state.field(mathIndex), next.field(mathIndex));
		const pos = next.doc.line(2).from + 1;
		assert.equal(mathAt(next, pos)?.content, "x");
		assert.equal(mathAt(next, pos), mathAt(next, pos));
	});
});
