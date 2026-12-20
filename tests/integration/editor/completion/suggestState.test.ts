import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { manualTriggerSuggestEffect, vscodeSuggestField } from "../../../../src/editor/completion/suggestState.ts";
import { editing } from "../../../support/editor.helper.ts";

describe("Automatic search", () => {
	test("selection closes an existing menu, typing starts a fresh search", () => {
		const e = editing();
		e.type("\\fra");
		e.check(true, true);
		e.view.dispatch({ selection: { anchor: 2, head: 5 }, userEvent: "select.pointer" });
		e.check(false, true);
		e.view.dispatch({ effects: manualTriggerSuggestEffect.of(null) });
		e.check(false, true);
		e.type("sqrt");
		e.check(true, true);
		assert.equal(e.view.state.field(vscodeSuggestField).items[0]?.entry.id, "sqrt");
	});

	test("history, paste, drop and unrelated changes do not restart a search", () => {
		for (const userEvent of ["undo", "redo", "input.paste", "input.drop"]) {
			const e = editing();
			e.view.dispatch({ changes: { from: 1, insert: "\\fr" }, selection: { anchor: 4 }, userEvent });
			e.check(false, true);
		}
		const e = editing("x $\\frac{a}{b}$", 6);
		e.view.dispatch({ changes: { from: 0, insert: "abc" } });
		e.check(false, true);
	});

	test("backspace refines active suggestions but does not summon one during revision", () => {
		const e = editing();
		e.type("\\frac");
		e.view.dispatch({ changes: { from: 5, to: 6 }, userEvent: "delete.backward" });
		e.check(true, true);
		e.view.dispatch({ selection: { anchor: 4 }, userEvent: "select" });
		e.check(false, true);
		e.view.dispatch({ changes: { from: 4, to: 5 }, userEvent: "delete.forward" });
		e.check(false, true);
	});

	test("editing an existing name does not suggest over its trailing letters", () => {
		const e = editing("$\\fac{a}{b}$", 3);
		e.type("r");
		e.check(false, true);
		assert.equal(e.view.state.doc.toString(), "$\\frac{a}{b}$");
	});
});
