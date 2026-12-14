import test from "node:test";
import assert from "node:assert/strict";
import { EditorSelection, EditorState, type TransactionSpec } from "@codemirror/state";
import { LatexCatalog } from "../src/data/latexCatalog.ts";
import { DEFAULT_SETTINGS } from "../src/settings.ts";
import { endEditingEffect } from "../src/editor/editing.ts";
import {
	createInlineMathPreviewExtension, inlinePreviewStateField, refreshPreviewEffect,
} from "../src/editor/inlineMathPreview.ts";
import {
	acceptSuggestEntry, createVscodeSuggestExtension, manualTriggerSuggestEffect,
	refreshSuggestEffect, vscodeSuggestField,
} from "../src/editor/vscodeSuggest.ts";
import {
	createTabStopExtension, jumpToNextTabStop, tabStopsField,
} from "../src/editor/tabStops.ts";
import type { EditorView } from "@codemirror/view";

function editing(doc = "$ $", head = 1) {
	const cfg = {
		getSettings: () => DEFAULT_SETTINGS,
		getLocale: () => "en" as const,
		catalog: new LatexCatalog(),
	};
	const view = {
		state: EditorState.create({
			doc, selection: { anchor: head },
			extensions: [
				EditorState.allowMultipleSelections.of(true),
				createInlineMathPreviewExtension(cfg),
				createVscodeSuggestExtension(cfg),
				createTabStopExtension(cfg.getSettings, () => false),
			],
		}),
		dispatch(spec: TransactionSpec) {
			this.state = this.state.update(spec).state;
		},
		focus() {},
	} as unknown as EditorView;
	return {
		view,
		type(text: string) {
			view.dispatch(view.state.replaceSelection(text));
		},
		check(menu: boolean, preview: boolean) {
			assert.equal(view.state.field(vscodeSuggestField).open, menu, "completion");
			assert.equal(!!view.state.field(inlinePreviewStateField), preview, "preview");
		},
	};
}

test("entering or selecting a finished command stays quiet, even after refresh", () => {
	const doc = "$\\frac{a+b}{c}+\\alpha$";
	const e = editing(doc, 4);
	e.check(false, false);
	for (const userEvent of ["select.pointer", "select", undefined]) {
		for (const [anchor, head] of [[3, 3], [6, 6], [2, 9], [9, 2], [0, 8], [9, 9]]) {
			e.view.dispatch({ selection: { anchor, head }, userEvent });
			e.view.dispatch({ effects: [refreshSuggestEffect.of(null), refreshPreviewEffect.of(null)] });
			e.check(false, false);
		}
	}
	e.type("z");
	e.check(false, true);
});

test("selection closes an existing menu, typing starts a fresh search", () => {
	const e = editing();
	e.type("\\fra");
	e.check(true, true);
	e.view.dispatch({ selection: { anchor: 2, head: 5 }, userEvent: "select.pointer" });
	e.check(false, false);
	e.view.dispatch({ effects: manualTriggerSuggestEffect.of(null) });
	e.check(false, false);
	e.type("sqrt");
	e.check(true, true);
	assert.equal(e.view.state.field(vscodeSuggestField).items[0]?.entry.id, "sqrt");
});

test("Tab keeps the live card while filling slots and closes it on exit", () => {
	const e = editing();
	e.type("\\fra");
	assert.ok(acceptSuggestEntry(e.view));
	e.check(false, true);
	e.type("x");
	assert.ok(jumpToNextTabStop(e.view));
	e.check(false, true);
	e.type("y");
	assert.ok(jumpToNextTabStop(e.view));
	e.check(false, false);
	assert.equal(e.view.state.doc.toString(), "$\\frac{x}{y} $");
});

test("blur, keyboard ranges and multiple selections discard old stops and overlays", () => {
	for (const spec of [
		{ effects: endEditingEffect.of(null) },
		{ selection: { anchor: 7, head: 6 }, userEvent: "select" },
		{ selection: EditorSelection.create([EditorSelection.cursor(2), EditorSelection.cursor(7)]) },
	]) {
		const e = editing();
		e.type("\\fra");
		acceptSuggestEntry(e.view);
		e.type("x");
		assert.ok(e.view.state.field(tabStopsField));
		e.view.dispatch(spec);
		e.check(false, false);
		assert.equal(e.view.state.field(tabStopsField), null);
	}
});

test("history, paste, drop and unrelated changes do not restart a search", () => {
	for (const userEvent of ["undo", "redo", "input.paste", "input.drop"]) {
		const e = editing();
		e.view.dispatch({ changes: { from: 1, insert: "\\fr" }, selection: { anchor: 4 }, userEvent });
		e.check(false, false);
	}
	const e = editing("x $\\frac{a}{b}$", 6);
	e.view.dispatch({ changes: { from: 0, insert: "abc" } });
	e.check(false, false);
});

test("backspace refines active suggestions but does not summon one during revision", () => {
	const e = editing();
	e.type("\\frac");
	e.view.dispatch({ changes: { from: 5, to: 6 }, userEvent: "delete.backward" });
	e.check(true, true);
	e.view.dispatch({ selection: { anchor: 4 }, userEvent: "select" });
	e.check(false, false);
	e.view.dispatch({ changes: { from: 4, to: 5 }, userEvent: "delete.forward" });
	e.check(false, true);
});

test("manual completion replaces the whole command without duplicating its arguments", () => {
	for (const [doc, result] of [["$\\fra$", "$\\frac{}{}$"], ["$\\frac{a}{b}$", "$\\frac{a}{b}$"]]) {
		const e = editing(doc, 4);
		e.check(false, false);
		e.view.dispatch({ effects: manualTriggerSuggestEffect.of(null) });
		e.check(true, false);
		assert.ok(acceptSuggestEntry(e.view));
		assert.equal(e.view.state.doc.toString(), result);
		if (doc === result) e.check(false, false);
	}
});

test("moving within a slot keeps Tab usable, crossing a delimiter exits navigation", () => {
	const e = editing();
	e.type("\\fra");
	acceptSuggestEntry(e.view);
	e.type("abc");
	e.view.dispatch({ selection: { anchor: 8 }, userEvent: "select" });
	e.check(false, false);
	assert.ok(e.view.state.field(tabStopsField));
	e.view.dispatch({ selection: { anchor: 5 }, userEvent: "select" });
	assert.equal(e.view.state.field(tabStopsField), null);
});

test("editing an existing name does not suggest over its trailing letters", () => {
	const e = editing("$\\fac{a}{b}$", 3);
	e.type("r");
	e.check(false, true);
	assert.equal(e.view.state.doc.toString(), "$\\frac{a}{b}$");
});
