import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { triggerSuggestOnView } from "../../../../src/features/completion/completionActions.ts";
import { visibleMenu } from "../../../../src/features/completion/completionState.ts";
import { tabStopsField } from "../../../../src/features/navigation/tabStopState.ts";
import { editing, highlighted, tab, pressKey } from "../../../support/editor.helper.ts";

describe("Environment closing tags", () => {
	test("end completion closes only the innermost open environment and keeps the outer tag", () => {
		for (const suffix of ["", "}"]) {
			const before = "$$\n\\begin{aligned}\nx &= \\begin{pmatrix}a & b\n";
			const after = "\n\\end{aligned}\n$$";
			const e = editing(before + suffix + after, before.length);
			e.type("\\end{");
			assert.equal(visibleMenu(e.view.state)?.items[0]?.entry.label, "\\end{pmatrix}");
			e.type("pm");
			assert.equal(visibleMenu(e.view.state)?.items.length, 1);
			assert.ok(tab(e.view));
			const expected = before + "\\end{pmatrix}";
			assert.equal(e.view.state.sliceDoc(), expected + after);
			assert.equal(e.view.state.selection.main.head, expected.length);
			assert.equal(e.view.state.field(tabStopsField), null);
			assert.deepEqual(highlighted(e.view), ["\\begin{pmatrix}", "\\end{pmatrix}"]);
		}
	});

	test("same-name ancestors reserve exactly their own closing tags", () => {
		const prefix = "$$\\begin{matrix}\\begin{matrix}x";
		const close = "\\end{matrix}";
		for (const after of [close, close + "\\begin{matrix}x" + close]) {
			const e = editing(prefix + after + "$$", prefix.length);
			e.type("\\end{ma");
			assert.ok(tab(e.view));
			assert.equal(e.view.state.sliceDoc(), prefix + close + after + "$$");
		}
		const full = editing(prefix + close + close + "$$", prefix.length);
		full.type("\\end{");
		assert.equal(visibleMenu(full.view.state), null);
	});

	test("textstyle keeps its contents in math mode", () => {
		const prefix = "$\\textstyle{\\begin{matrix}x";
		const e = editing(prefix + "}$", prefix.length);
		e.type("\\end{m");
		assert.ok(tab(e.view));
		assert.equal(e.view.state.sliceDoc(), prefix + "\\end{matrix}}$");
	});

	test("verbatim examples do not supply environment names or accept end tags", () => {
		for (const before of ["\\verb+\\begin{matrix}+ x", "\\begin{matrix}\\verb+x ", "\\text{\\begin{matrix}}"]) {
			const prefix = "$$" + before;
			const e = editing(prefix + "$$", prefix.length);
			e.type("\\end{");
			assert.equal(visibleMenu(e.view.state), null);
		}
	});

	test("manual end completion supports starred names, comments and adjacent complete environments", () => {
		const prefix = "$$\n\\begin{align*}\n% \\end{align*}\n\\begin{matrix}x\\end{matrix}\n\\end{al";
		const suffix = "\n\\begin{align*}y\\end{align*}\n$$";
		const e = editing(prefix + suffix, prefix.length);
		e.settings.enableAutocomplete = false;
		e.type("i");
		assert.equal(visibleMenu(e.view.state), null);
		assert.ok(triggerSuggestOnView(e.view));
		assert.equal(visibleMenu(e.view.state)?.items[0]?.entry.insert, "\\end{align*}");
		assert.ok(pressKey(e.view, "Enter"));
		assert.equal(e.view.state.sliceDoc(), prefix + "ign*}" + suffix);
	});

	test("end completion rejects duplicates, unrelated prefixes, literal text and invalid nesting", () => {
		for (const marked of [
			"|", "\\begin{matrix}|\\end{matrix}", "\\begin{matrix}|atrix}",
			"\\begin{matrix}\\end{matrix}|", "\\begin{matrix}\\end{cases}|",
			"\\begin{matrix}% |", "% \\begin{matrix}\n|", "\\\\begin{matrix}|",
			"\\begin{matrix}\\|", "\\begin{matrix}\\begin{cases}|\\end{cases}\\end{matrix}",
		]) {
			const doc = "$$\n" + marked + "\n$$";
			const e = editing(doc.replace("|", ""), doc.indexOf("|"));
			e.type("\\end{");
			assert.equal(visibleMenu(e.view.state), null, marked);
		}
		const prefix = "$\\begin{pmatrix}x";
		const e = editing(prefix + "$", prefix.length);
		e.type("\\end{b");
		assert.equal(visibleMenu(e.view.state), null);
	});

	test("end completion keeps the surrounding group's brace and Escape leaves the source untouched", () => {
		const prefix = "$\\boxed{\\begin{matrix}x";
		const e = editing(prefix + "}}$", prefix.length);
		e.type("\\end{m");
		assert.ok(pressKey(e.view, "Escape"));
		assert.equal(e.view.state.sliceDoc(), prefix + "\\end{m}}$");
		assert.ok(triggerSuggestOnView(e.view));
		assert.ok(tab(e.view));
		assert.equal(e.view.state.sliceDoc(), prefix + "\\end{matrix}}$");
		assert.equal(e.view.state.selection.main.head, e.view.state.doc.length - 2);
	});

	test("end completion preserves outer groups with and without automatic braces", () => {
		for (const [before, after, suffix] of [
			["\\boxed{", "}", "}"], ["\\boxed{", "}}", "}"], ["\\boxed{", " }\n}", "\n}"],
			["\\frac{\\boxed{", "}}{y}", "}}{y}"], ["\\frac{", "}}{y}", "}{y}"],
			["\\boxed{", "}+\\{x\\} % }\n", "}+\\{x\\} % }\n"], ["", " }", ""],
		] as const) {
			const prefix = "$$\n" + before + "\\begin{matrix}x";
			const e = editing(prefix + after + "\n$$", prefix.length);
			e.type("\\end{m");
			assert.ok(tab(e.view), prefix + after);
			const end = prefix + "\\end{matrix}";
			assert.equal(e.view.state.sliceDoc(), end + suffix + "\n$$");
			assert.equal(e.view.state.selection.main.head, end.length);
		}
	});

	test("end completion respects literal arguments and whitespace around existing tags", () => {
		for (const [before, after] of [
			["\\text{abc ", "}"], ["\\text{a {b ", "}}"], ["\\operatorname{", "}"],
			["", "\\end\n{matrix}"], ["", "\\end {matrix}"],
		] as const) {
			const prefix = "$$\n\\begin{matrix}" + before;
			const e = editing(prefix + after + "\n$$", prefix.length);
			e.type("\\end{");
			assert.equal(visibleMenu(e.view.state), null);
			triggerSuggestOnView(e.view);
			assert.equal(visibleMenu(e.view.state), null);
		}
	});

	test("end completion works inline and never reads the next formula", () => {
		const prefix = "$\\begin{pmatrix}x";
		const suffix = "$ then $\\end{pmatrix}$";
		const e = editing(prefix + suffix, prefix.length);
		e.type("\\end{p");
		assert.ok(tab(e.view));
		assert.equal(e.view.state.sliceDoc(), prefix + "\\end{pmatrix}" + suffix);
	});
});
