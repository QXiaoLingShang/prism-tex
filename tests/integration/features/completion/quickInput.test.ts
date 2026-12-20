import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { EditorSelection } from "@codemirror/state";
import { endEditingEffect } from "../../../../src/editor/editing.ts";
import { refreshEditorSettings } from "../../../../src/plugin/editorExtensions.ts";
import { quickInputAt } from "../../../../src/features/completion/quickInput.ts";
import { manualTriggerSuggestEffect } from "../../../../src/features/completion/completionState.ts";
import { tabStopsField } from "../../../../src/features/navigation/tabStopState.ts";
import { EditorView } from "@codemirror/view";
import { editing, tab, pressKey } from "../../../support/editor.helper.ts";

describe("Quick input and Tab priority", () => {
	test("Tab requires a continuously typed word, even when bare suggestions are enabled", () => {
		for (const triggerOnBackslashOnly of [true, false]) {
			const part = editing("$alph$", 5);
			part.settings.triggerOnBackslashOnly = triggerOnBackslashOnly;
			part.type("a");
			part.check(false, true);
			assert.equal(tab(part.view), false);
			for (const userEvent of ["input.paste", "input.drop", "undo", "redo", "input.complete", undefined]) {
				const e = editing();
				e.settings.triggerOnBackslashOnly = triggerOnBackslashOnly;
				e.view.dispatch({ ...e.view.state.replaceSelection("alpha"), userEvent });
				e.check(false, true);
				assert.equal(tab(e.view), false, userEvent);
				assert.equal(e.view.state.sliceDoc(), "$alpha $");
			}
		}
		const e = editing("$x+alpha$", 8);
		assert.equal(tab(e.view), false);
		e.view.dispatch({ effects: manualTriggerSuggestEffect.of(null) });
		assert.ok(tab(e.view));
		assert.equal(e.view.state.sliceDoc(), "$x+\\alpha$");
	});

	test("focus, pointer, selection and composition constrain quick input independently of preview", () => {
		for (const spec of [
			{ effects: endEditingEffect.of(null) },
			{ selection: { anchor: 6 }, userEvent: "select.pointer" },
			{ selection: { anchor: 2 } },
			{ selection: EditorSelection.create([EditorSelection.cursor(1), EditorSelection.cursor(6)]) },
		]) {
			const e = editing();
			e.type("alpha");
			e.view.dispatch(spec);
			e.view.dispatch({ selection: { anchor: 6 } });
			e.check(false, true);
			assert.equal(tab(e.view), false);
		}
		const e = editing();
		e.type("al");
		e.view.dispatch({ ...e.view.state.replaceSelection("pha"), userEvent: "input.type.compose" });
		Object.assign(e.view, { composing: true });
		assert.equal(tab(e.view), false);
		Object.assign(e.view, { composing: false, hasFocus: false });
		assert.equal(tab(e.view), false);
		Object.assign(e.view, { hasFocus: true });
		assert.ok(tab(e.view));
		assert.equal(e.view.state.sliceDoc(), "$\\alpha $");
	});

	test("backspace can correct fresh input but cannot expose a pre-existing word for expansion", () => {
		for (const fresh of [true, false]) {
			const e = fresh ? editing() : editing("$ffx $", 4);
			if (fresh) e.type("ffx");
			e.view.dispatch({ changes: { from: 3, to: 4 }, userEvent: "delete.backward" });
			assert.equal(tab(e.view), fresh);
		}
	});

	test("an open menu has exclusive priority and quick input is independent of menu search", () => {
		const e = editing();
		e.type("ff");
		assert.ok(tab(e.view));
		e.settings.triggerOnBackslashOnly = false;
		e.settings.tabToAccept = false;
		e.type("sq");
		e.check(true, true);
		const before = e.view.state;
		assert.equal(tab(e.view), false);
		assert.equal(e.view.state, before);
		e.settings.enableQuickInput = false;
		e.settings.tabToAccept = true;
		assert.ok(tab(e.view));
		assert.equal(e.view.state.sliceDoc(), "$\\frac{\\sqrt{}}{} $");
		const closed = editing();
		closed.settings.enableQuickInput = false;
		closed.type("ff");
		assert.equal(tab(closed.view), false);
		closed.type("+\\ff");
		assert.ok(tab(closed.view));
		assert.equal(closed.view.state.sliceDoc(), "$ff+\\frac{}{} $");
	});

	test("Escape ends navigation without reinterpreting the same word on the next Tab", () => {
		const e = editing();
		e.type("ff");
		tab(e.view);
		e.type("in");
		assert.equal(pressKey(e.view, "Escape"), false, "let the host handle Escape");
		assert.equal(e.view.state.field(tabStopsField), null);
		assert.equal(tab(e.view), false);
		assert.equal(e.view.state.sliceDoc(), "$\\frac{in}{} $");
		e.check(false, true);
	});

	test("only actionable quick input gets an inline cue, including after a settings refresh", () => {
		const e = editing();
		const marks = () => e.view.state.facet(EditorView.decorations)
			.reduce((n, d) => n + (typeof d === "function" ? 0 : d.size), 0);
		e.type("ff");
		assert.equal(quickInputAt(e.view.state)?.entry.id, "frac");
		assert.equal(marks(), 1);
		e.settings.enableGhostText = false;
		e.view.dispatch(refreshEditorSettings());
		assert.equal(marks(), 0);
		assert.ok(quickInputAt(e.view.state));
		e.settings.enableGhostText = true;
		e.settings.enableQuickInput = false;
		e.view.dispatch(refreshEditorSettings());
		assert.equal(marks(), 0);
		assert.equal(tab(e.view), false);
		e.settings.enableQuickInput = true;
		e.type("q");
		assert.equal(marks(), 0);
		assert.equal(tab(e.view), false);
		e.view.dispatch({ changes: { from: 3, to: 4 }, userEvent: "delete.backward" });
		assert.equal(marks(), 1);
		assert.ok(tab(e.view));
		e.type("sin");
		assert.equal(quickInputAt(e.view.state), null);
		assert.ok(tab(e.view));
		assert.equal(e.view.state.sliceDoc(), "$\\frac{sin}{} $");
	});
});
