import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { inlinePreviewStateField } from "../../../src/features/preview/previewState.ts";
import { refreshEditorSettings } from "../../../src/plugin/editorExtensions.ts";
import { togglePopups, popupsHidden } from "../../../src/editor/popups.ts";
import { acceptSuggestEntry, triggerSuggestOnView, toggleSuggestDetail } from "../../../src/features/completion/completionActions.ts";
import { dismissSuggestEffect, manualTriggerSuggestEffect, completionField, detailCoversFormula, visibleMenu } from "../../../src/features/completion/completionState.ts";
import { editing, pressKey } from "../../support/editor.helper.ts";

describe("Popup visibility and details", () => {
	test("settings refresh preserves a manually opened menu and preview independence", () => {
		const e = editing("$\\fra$", 5);
		e.settings.enableAutocomplete = false;
		e.view.dispatch({ effects: manualTriggerSuggestEffect.of(null) });
		e.view.dispatch(refreshEditorSettings());
		e.check(true, true);
		const math = e.view.state.field(inlinePreviewStateField)!;
		assert.equal(detailCoversFormula(e.view.state, math), true);
		e.view.dispatch({ selection: { anchor: 2, head: 4 } });
		e.check(false, true);
		assert.equal(detailCoversFormula(e.view.state, math), false);
	});

	test("Mod-i toggles only the open suggestion detail, leaving italic to the host otherwise", () => {
		const e = editing();
		const toggle = () => pressKey(e.view, "Mod-i");
		assert.equal(toggle(), false);
		e.type("\\fra");
		const { doc, selection } = e.view.state;
		Object.assign(e.view, { composing: true });
		assert.equal(toggle(), false);
		Object.assign(e.view, { composing: false });
		for (const expected of [false, true]) {
			assert.ok(toggle());
			assert.equal(e.view.state.field(completionField).detailOverride, expected);
			assert.equal(e.view.state.doc, doc);
			assert.ok(e.view.state.selection.eq(selection));
			e.check(true, true);
		}
		e.view.dispatch({ effects: dismissSuggestEffect.of(selection.main.head) });
		assert.equal(toggle(), false);
	});

	test("hidden suggestions keep their selection without intercepting keys", () => {
		const e = editing();
		e.type("\\fra");
		assert.ok(pressKey(e.view, "ArrowDown"));
		const original = visibleMenu(e.view.state);
		assert.ok(original);
		assert.ok(togglePopups(e.view, true));
		assert.equal(popupsHidden(e.view.state), false);
		assert.ok(togglePopups(e.view));
		assert.equal(visibleMenu(e.view.state), null);
		for (const key of ["ArrowDown", "Home", "Tab", "Enter", "Mod-i"]) {
			assert.equal(pressKey(e.view, key), false, key);
		}
		assert.equal(acceptSuggestEntry(e.view), false);
		assert.ok(togglePopups(e.view));
		assert.equal(visibleMenu(e.view.state), original);
		assert.ok(triggerSuggestOnView(e.view));
		e.check(false, true);
		assert.ok(triggerSuggestOnView(e.view));
		e.check(true, true);
		assert.equal(visibleMenu(e.view.state)?.detailOverride, null);
		assert.ok(toggleSuggestDetail(e.view));
		assert.equal(visibleMenu(e.view.state)?.detailOverride, false);
	});

	test("popup visibility follows one formula and explicit completion restores it", () => {
		const e = editing("$x$ and $y$", 2);
		assert.ok(togglePopups(e.view));
		e.view.dispatch({ changes: { from: 0, insert: "intro " } });
		e.type("\\fra");
		assert.ok(popupsHidden(e.view.state));
		assert.equal(visibleMenu(e.view.state), null);
		assert.ok(togglePopups(e.view));
		assert.ok(visibleMenu(e.view.state));
		togglePopups(e.view);
		assert.ok(triggerSuggestOnView(e.view));
		assert.ok(!popupsHidden(e.view.state));
		togglePopups(e.view);
		e.view.dispatch({ selection: { anchor: e.view.state.doc.length - 1 } });
		assert.ok(!popupsHidden(e.view.state));
		e.view.dispatch({ selection: { anchor: 0 } });
		assert.equal(togglePopups(e.view), false);
	});
});
