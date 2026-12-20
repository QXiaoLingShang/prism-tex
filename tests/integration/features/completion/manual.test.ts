import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { acceptSuggestEntry, triggerSuggestOnView } from "../../../../src/features/completion/completionActions.ts";
import { manualTriggerSuggestEffect, visibleMenu } from "../../../../src/features/completion/completionState.ts";
import { editing, tab, pressKey } from "../../../support/editor.helper.ts";

describe("Manual completion", () => {
	test("manual completion opens between adjacent dollars without editing the empty formula", () => {
		for (const [prefix, suffix] of [["", ""], ["text ", " end"], ["$x$ and ", " plus $y$"]] as const) {
			const doc = prefix + "$$" + suffix;
			const e = editing(doc, prefix.length + 1);
			e.settings.enableAutocomplete = false;
			assert.ok(triggerSuggestOnView(e.view, true));
			e.check(false, false);
			assert.ok(triggerSuggestOnView(e.view));
			assert.equal(visibleMenu(e.view.state)?.math.type, "inline");
			assert.ok(pressKey(e.view, "Escape"));
			assert.equal(e.view.state.sliceDoc(), doc);
			assert.equal(e.view.state.selection.main.head, prefix.length + 1);
			assert.ok(triggerSuggestOnView(e.view));
			e.type("f");
			e.type("ra");
			assert.equal(visibleMenu(e.view.state)?.trigger.query, "fra");
			assert.ok(pressKey(e.view, "Enter"));
			assert.equal(e.view.state.sliceDoc(), prefix + "$\\frac{}{}$" + suffix);
			assert.equal(e.view.state.selection.main.head, prefix.length + 7);
		}
	});

	test("manual completion leaves paired display delimiters, escapes and code alone", () => {
		for (const marked of [
			"$x$|$y$",
			"$|$x$$", "$|$\nx\n$$", "$$\nx\n$|$", "$|$$", "\\$|$", "code `$|$`", "~~~\n$|$\n~~~",
		]) {
			const e = editing(marked.replace("|", ""), marked.indexOf("|"));
			assert.equal(triggerSuggestOnView(e.view), false, marked);
			assert.equal(visibleMenu(e.view.state), null, marked);
		}
	});

	test("manual completion keeps filtering the same token with automatic suggestions disabled", () => {
		for (const prefix of ["\\f", ""]) {
			const e = editing("$x+" + prefix + "$", 3 + prefix.length);
			e.settings.enableAutocomplete = false;
			assert.ok(triggerSuggestOnView(e.view));
			const query = () => {
				const menu = visibleMenu(e.view.state);
				assert.ok(menu?.manual);
				return menu.trigger.query;
			};
			if (!prefix) e.type("f");
			assert.equal(query(), "f");
			e.type("r");
			assert.equal(query(), "fr");
			const { head } = e.view.state.selection.main;
			e.view.dispatch({ changes: { from: head - 1, to: head }, userEvent: "delete.backward" });
			assert.equal(query(), "f");
			e.type("ra");
			assert.equal(query(), "fra");
			assert.ok(tab(e.view));
			assert.equal(e.view.state.sliceDoc(), "$x+\\frac{}{}$");
			e.check(false, true);
		}
	});

	test("manual completion ends at a token boundary or dismissal", () => {
		for (const end of [" ", "+", "\\s", "Escape"]) {
			const e = editing("$\\f$", 3);
			e.settings.enableAutocomplete = false;
			assert.ok(triggerSuggestOnView(e.view));
			if (end === "Escape") assert.ok(pressKey(e.view, end));
			else e.type(end);
			e.type("r");
			e.check(false, true);
		}
	});

	test("manual completion replaces the whole command without duplicating its arguments", () => {
		for (const [doc, result] of [["$\\fra$", "$\\frac{}{}$"], ["$\\frac{a}{b}$", "$\\frac{a}{b}$"]]) {
			const e = editing(doc, 4);
			e.check(false, true);
			e.view.dispatch({ effects: manualTriggerSuggestEffect.of(null) });
			e.check(true, true);
			assert.ok(acceptSuggestEntry(e.view));
			assert.equal(e.view.state.doc.toString(), result);
			e.check(false, true);
		}
	});
});
