import assert from "node:assert/strict";
import test from "node:test";
import { editor } from "./editor.ts";
import {
	clearTabStops, jumpToNextTabStop as next, jumpToPrevTabStop as prev, tabStopsField,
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
