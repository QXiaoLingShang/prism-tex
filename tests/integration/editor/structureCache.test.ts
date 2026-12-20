import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import { mathAt, mathIndex, structureAt } from "../../../src/editor/mathIndex.ts";

describe("Formula structure cache", () => {
	test("reuse the current formula across caret moves and invalidate on edits or formula changes", () => {
		const state = EditorState.create({ doc: "$[x]$ and $(y)$", extensions: mathIndex });
		const first = structureAt(state, mathAt(state, 1)!);
		const moved = state.update({ selection: { anchor: 3 } }).state;
		assert.equal(structureAt(moved, mathAt(moved, 3)!), first);
		const edited = moved.update({ changes: { from: 3, to: 4, insert: ")" } }).state;
		assert.equal(structureAt(edited, mathAt(edited, 2)!).pairs.size, 0);
		assert.notEqual(structureAt(moved, mathAt(moved, 12)!), first);
	});
});
