import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { EditorSelection } from "@codemirror/state";
import { endEditingEffect } from "../../../../src/editor/editing.ts";
import { refreshEditorSettings } from "../../../../src/plugin/editorExtensions.ts";
import { acceptSuggestEntry } from "../../../../src/features/completion/completionActions.ts";
import { tabStopsField } from "../../../../src/features/navigation/tabStopState.ts";
import { EditorView } from "@codemirror/view";
import { editing, tab } from "../../../support/editor.helper.ts";

describe("Navigation and selection", () => {
	test("blur, keyboard ranges and multiple selections discard old stops and completion", () => {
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
			e.check(false, e.view.state.selection.ranges.length === 1);
			assert.equal(e.view.state.field(tabStopsField), null);
		}
	});

	test("moving within a slot keeps Tab usable, crossing a delimiter exits navigation", () => {
		const e = editing();
		e.type("\\fra");
		acceptSuggestEntry(e.view);
		e.type("abc");
		e.view.dispatch({ selection: { anchor: 8 }, userEvent: "select" });
		e.check(false, true);
		assert.ok(e.view.state.field(tabStopsField));
		e.view.dispatch({ selection: { anchor: 5 }, userEvent: "select" });
		assert.equal(e.view.state.field(tabStopsField), null);
	});

	test("hiding markers updates decorations without discarding navigation", () => {
		const e = editing();
		e.type("\\fra");
		assert.ok(tab(e.view));
		const pendingDots = () => {
			let count = 0;
			for (const set of e.view.state.facet(EditorView.decorations)) {
				if (typeof set !== "function") set.between(0, e.view.state.doc.length, (from, to) => {
					if (from === to) count++;
				});
			}
			return count;
		};
		assert.equal(pendingDots(), 1);
		e.settings.showTabStops = false;
		e.view.dispatch(refreshEditorSettings());
		assert.equal(pendingDots(), 0);
		assert.ok(tab(e.view));
		assert.equal(e.view.state.selection.main.head, 9);
		e.settings.enableTabStops = false;
		e.view.dispatch(refreshEditorSettings());
		assert.equal(e.view.state.field(tabStopsField), null);
	});
});
