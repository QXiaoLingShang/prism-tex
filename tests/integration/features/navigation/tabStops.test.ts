import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { clearTabStops, jumpToNextTabStop as next, jumpToPrevTabStop as prev } from "../../../../src/features/navigation/tabStops.ts";
import { pendingTabStops, tabStopsField } from "../../../../src/features/navigation/tabStopState.ts";
import { editor } from "../../../support/editor.helper.ts";

describe("Tab stop sessions", () => {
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

	test("clicking a pending stop reanchors Tab, clicking literal text drops the stack", () => {
		const e = editor();
		e.insert("[$1, $2, $3]$0");
		e.view.dispatch({ selection: { anchor: 3 }, userEvent: "select.pointer" });
		assert.equal(e.view.state.field(tabStopsField)?.activeIndex, 1);
		e.type("x");
		next(e.view);
		assert.equal(e.text(), "[, x, |]");
		e.view.dispatch({ selection: { anchor: 2 }, userEvent: "select.pointer" });
		assert.equal(e.view.state.field(tabStopsField), null);
		assert.ok(!next(e.view));
	});

	test("a pointer selection across several stops cancels navigation before replacement", () => {
		const e = editor();
		e.insert("[$1, $2, $3]$0");
		e.view.dispatch({ selection: { anchor: 1, head: 5 }, userEvent: "select.pointer" });
		e.type("abc");
		assert.equal(e.view.state.field(tabStopsField), null);
	});

	test("deleting a structural delimiter clears the nested session chain", () => {
		const e = editor();
		e.insert("[$1,$2]$0");
		e.insert("\\frac{$1}{$2}$0");
		const end = e.view.state.selection.main.head;
		e.view.dispatch({ changes: { from: end, to: end + 1 }, userEvent: "delete.forward" });
		assert.equal(e.view.state.field(tabStopsField), null);
		assert.ok(!next(e.view));
		e.insert("[$1,$2]$0");
		assert.ok(next(e.view));
		const pos = e.view.state.selection.main.head;
		e.view.dispatch({ changes: { from: pos - 1, to: pos }, userEvent: "delete.backward" });
		assert.equal(e.view.state.field(tabStopsField), null);
	});

	test("clicking an outer stop dismisses the entire inner session", () => {
		const e = editor();
		e.insert("[$1, $2, $3]$0");
		e.insert("($1+$2)$0");
		const outer = e.view.state.field(tabStopsField)!.parent!;
		e.view.dispatch({ selection: { anchor: outer.stops[1]!.from }, userEvent: "select.pointer" });
		assert.equal(e.view.state.field(tabStopsField)?.parent, null);
		assert.equal(e.view.state.field(tabStopsField)?.activeIndex, 1);
	});

	test("backtracking at a child's first stop leaves both sessions intact", () => {
		const e = editor();
		e.insert("[$1,$2,$3]$0");
		e.type("a");
		assert.ok(next(e.view));
		e.insert("($1+$2)");
		assert.equal(prev(e.view), false);
		assert.equal(e.text(), "[a,(|+),]");
		assert.ok(next(e.view));
		assert.ok(prev(e.view));
		assert.equal(e.text(), "[a,(|+),]");
		assert.ok(next(e.view));
		assert.ok(next(e.view));
		assert.equal(e.text(), "[a,(+),|]");
	});
});
