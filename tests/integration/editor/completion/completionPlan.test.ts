import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { acceptSuggestEntry } from "../../../../src/editor/completion/completionActions.ts";
import { planAt, vscodeSuggestField } from "../../../../src/editor/completion/suggestState.ts";
import { tabStopsField } from "../../../../src/editor/navigation/tabStopState.ts";
import { input } from "../../../support/editor.helper.ts";

describe("Completion plans and existing arguments", () => {
	test("menu and direct expansion select the complete default and reuse the same preview", () => {
		for (const trigger of ["\\demo", "demo"]) {
			const e = input("demo = ${1:\\frac{a}{b}} + ${2}$0");
			e.type(trigger);
			const menu = e.view.state.field(vscodeSuggestField);
			if (trigger.startsWith("\\")) {
				assert.ok(menu.open);
				const entry = menu.items[menu.selectedIndex]!.entry;
				assert.equal(entry.preview, "\\frac{a}{b} + x");
				assert.equal(planAt(e.view.state, entry, menu.math, menu.trigger)?.display, "[\\frac{a}{b}] + □");
			}
			assert.ok(e.tab());
			assert.equal(e.view.state.sliceDoc(1, e.view.state.selection.main.to), "\\frac{a}{b}");
			e.type("z");
			assert.ok(e.tab());
			assert.equal(e.text(), "$z + ¦$");
		}
	});

	test("existing function arguments survive acceptance without dropping a custom derivative", () => {
		for (const [trigger, suffix, expected] of [
			["\\sin", "(x)", "\\sin¦(x)"], ["sin", " {x}", "\\sin¦ {x}"],
			["\\frac", "{x}{y}", "\\dfrac¦{x}{y}"], ["frac", "{x}{y}", "\\dfrac¦{x}{y}"],
			["dv", "{x}", "\\frac{d ¦}{d }{x}"],
		] as const) {
			const e = input("frac = \\dfrac{$1}{$2}$0\ndv = \\frac{d $1}{d $2}$0", "$¦" + suffix + "$");
			e.type(trigger);
			assert.ok(e.tab());
			assert.equal(e.text(), "$" + expected + "$");
		}
	});

	test("only complete groups matching the template suppress its placeholders", () => {
		const open = input("", "$¦{a}{b}");
		open.type("ff");
		assert.ok(open.tab());
		assert.equal(open.text(), "$\\frac¦{a}{b}");
		for (const suffix of ["^2", "_i", "[n]", "{a}", "{a}{", "{a}{b\\}"]) {
			for (const key of ["ff", "\\frac", "pair"]) {
				const e = input("pair = \\frac{$2}{$1}$0", "$¦" + suffix + "$");
				e.type(key);
				assert.ok(e.tab());
				const template = key === "pair" ? "\\frac{}{¦}" : "\\frac{¦}{}";
				assert.equal(e.text(), "$" + template + suffix + "$");
			}
		}
		for (const [key, command, suffix] of [
			["ff", "\\frac", "{\\sqrt{x}} {\\{y\\}}"],
			["pair", "\\frac", "{a}{b}^2"],
			["root", "\\sqrt", "[n]{x}"],
			["sum", "\\sum", "_{i=0}^{n}"],
		] as const) {
			const e = input("pair = \\frac{$2}{$1}$0\nroot = \\sqrt[$1]{$2}$0", "$¦" + suffix + "$");
			e.type(key);
			assert.ok(e.tab());
			assert.equal(e.text(), "$" + command + "¦" + suffix + "$");
		}
	});

	test("a no-op shortcut releases Tab to the host or enclosing snippet", () => {
		const e = input("foo = foo$0");
		e.type("foo");
		assert.equal(e.tab(), false);
		assert.equal(e.tab(), false);
		assert.equal(e.text(), "$foo¦$");
		const nested = input("foo = foo$0");
		nested.type("ff");
		nested.tab();
		nested.type("foo");
		assert.ok(nested.tab());
		assert.equal(nested.text(), "$\\frac{foo}{¦}$");
	});

	test("a missing exit leaves the last delimiter only at the top level", () => {
		const e = input("demo = \\frac{$1}{$2}");
		e.type("demo");
		e.tab();
		e.type("a");
		e.tab();
		e.type("b");
		assert.ok(e.tab());
		assert.equal(e.text(), "$\\frac{a}{b}¦$");
		assert.equal(e.view.state.field(tabStopsField), null);
	});

	test("accepting an outdated result never inserts a removed definition", () => {
		const e = input("demo = OLD");
		e.type("\\demo");
		e.catalog.reload("demo = NEW");
		assert.equal(acceptSuggestEntry(e.view), false);
		assert.equal(e.text(), "$\\demo¦$");
		assert.equal(e.view.state.field(vscodeSuggestField).open, false);
	});
});
