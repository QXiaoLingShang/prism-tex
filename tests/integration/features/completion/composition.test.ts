import { setComposing } from "../../../../src/editor/composition.ts";
import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { inlinePreviewStateField } from "../../../../src/features/preview/previewState.ts";
import { acceptSuggestEntry, triggerSuggestOnView } from "../../../../src/features/completion/completionActions.ts";
import { detailCoversFormula, visibleMenu } from "../../../../src/features/completion/completionState.ts";
import { tabStopsField } from "../../../../src/features/navigation/tabStopState.ts";
import { editing, tab, pressKey } from "../../../support/editor.helper.ts";

describe("IME composition", () => {
	test("manual searches survive composition without covering the live preview", () => {
		const e = editing("$\\f$", 3);
		e.settings.enableAutocomplete = false;
		assert.ok(triggerSuggestOnView(e.view));
		e.view.dispatch({ effects: setComposing.of(true) });
		e.view.dispatch({ ...e.view.state.replaceSelection("ra"), userEvent: "input.type.compose" });
		assert.equal(visibleMenu(e.view.state), null);
		assert.equal(detailCoversFormula(e.view.state, e.view.state.field(inlinePreviewStateField)!), false);
		e.view.dispatch({ effects: setComposing.of(false) });
		assert.equal(visibleMenu(e.view.state)?.trigger.query, "fra");
		assert.ok(tab(e.view));
		assert.equal(e.view.state.sliceDoc(), "$\\frac{}{}$");
	});

	test("the first IME keystroke cannot expand a short code before CodeMirror reports composing", () => {
		const e = editing();
		e.type("ff");
		e.view.dispatch({ effects: setComposing.of(true) });
		assert.equal(pressKey(e.view, "Escape"), false);
		assert.equal(tab(e.view), false);
		assert.equal(e.view.state.sliceDoc(), "$ff $");
		e.view.dispatch({ effects: setComposing.of(false) });
		assert.ok(tab(e.view));
	});

	test("IME composition leaves menu confirmation and navigation to the input method", () => {
		const e = editing();
		e.type("\\fra");
		const before = e.view.state;
		Object.assign(e.view, { composing: true });
		for (const key of ["Enter", "Tab", "ArrowDown", "ArrowUp", "Escape"]) {
			assert.equal(pressKey(e.view, key), false, key);
		}
		assert.equal(acceptSuggestEntry(e.view, 0), false);
		assert.equal(e.view.state, before);
		Object.assign(e.view, { composing: false });
		assert.ok(tab(e.view));
		assert.equal(e.view.state.sliceDoc(), "$\\frac{}{} $");
	});

	test("composition does not fall through to Tab navigation and an external jump clears stale markers", () => {
		const e = editing();
		e.type("\\fra");
		assert.ok(tab(e.view));
		Object.assign(e.view, { composing: true });
		assert.equal(tab(e.view), false);
		assert.equal(e.view.state.selection.main.head, 7);
		Object.assign(e.view, { composing: false });
		e.view.dispatch({ selection: { anchor: 3 } });
		assert.equal(e.view.state.field(tabStopsField), null);
	});
});
