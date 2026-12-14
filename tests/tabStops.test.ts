import assert from "node:assert/strict";
import test from "node:test";
import { editor } from "./editor.ts";
import {
	clearTabStops, pendingTabStops, jumpToNextTabStop as next, jumpToPrevTabStop as prev, tabStopsField,
} from "../src/editor/tabStops.ts";

test("nested completions restore a matrix after a fraction and a root", () => {
	const e = editor();
	e.insert("\\begin{matrix}$1 & $2\\end{matrix}$0");
	e.type("\\fra");
	e.insert("\\frac{$1}{$2}$0", 4);
	e.insert("\\sqrt{$1}$0");
	e.type("x");
	assert.ok(next(e.view));
	assert.ok(next(e.view));
	assert.equal(e.text(), "\\begin{matrix}\\frac{\\sqrt{x}}{|} & \\end{matrix}");
	e.type("2");
	assert.ok(next(e.view));
	assert.ok(next(e.view));
	assert.equal(e.text(), "\\begin{matrix}\\frac{\\sqrt{x}}{2} & |\\end{matrix}");
	assert.ok(prev(e.view));
	assert.equal(e.text(), "\\begin{matrix}\\frac{\\sqrt{x}}{2}| & \\end{matrix}");
});

test("a symbol or a child without $0 keeps the outer navigation", () => {
	const e = editor();
	e.insert("[$1,$2,$3]$0");
	e.insert("\\alpha$0");
	assert.ok(next(e.view));
	e.insert("($1+$2)");
	e.type("a");
	assert.ok(next(e.view));
	e.type("b");
	assert.ok(next(e.view));
	assert.equal(e.text(), "[\\alpha,(a+b),|]");
	assert.ok(next(e.view));
	assert.equal(e.view.state.field(tabStopsField), null);
});

test("moving out pops the child, Escape and leaving the parent end navigation", () => {
	const e = editor("before");
	e.insert("[$1,$2]$0");
	e.insert("($1)$0");
	e.view.dispatch({ selection: { anchor: 11 } });
	assert.equal(e.view.state.field(tabStopsField)?.boundsFrom, 6);
	e.view.dispatch({ selection: { anchor: 0 } });
	assert.equal(e.view.state.field(tabStopsField), null);
	e.insert("[$1,$2]$0");
	e.insert("($1)$0");
	clearTabStops(e.view);
	assert.ok(!next(e.view));
});

test("replacing the whole note, undoing or deleting a snippet drops stale dots", () => {
	for (const text of ["$\\fra$", "a much longer unrelated document", ""]) {
		const e = editor();
		e.insert("[$1,$2,$3]$0");
		e.view.dispatch({ changes: { from: 0, to: e.view.state.doc.length, insert: text }, selection: { anchor: 0 } });
		assert.equal(e.view.state.field(tabStopsField), null);
	}
	const e = editor();
	e.insert("[$1,$2]$0");
	e.view.dispatch({ changes: {from: 1, insert: "x"}, userEvent: "undo" });
	assert.equal(e.view.state.field(tabStopsField), null);
});

test("filled or selected placeholders never get a pending dot after backtracking", () => {
	const e = editor();
	e.insert("[$1,$2,$3]$0");
	const pending = () => pendingTabStops(e.view.state.field(tabStopsField), e.view.state.selection.main.head);
	assert.equal(pending().length, 2);
	next(e.view);
	e.type("xyz");
	prev(e.view);
	assert.deepEqual(pending().map(s => s.tabIndex), [3]);
	next(e.view);
	e.view.dispatch({changes: { from: 2, to: 5, insert: "" }, selection: { anchor: 2 }});
	prev(e.view);
	assert.equal(pending().length, 2);
	e.view.dispatch({selection: { anchor: 2 }});
	assert.equal(pending().length, 1);
});
