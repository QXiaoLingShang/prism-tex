import assert from "node:assert/strict";
import test from "node:test";
import { keymap } from "@codemirror/view";
import { BUILTIN_LATEX_ENTRIES, LatexCatalog } from "../src/catalog/latexCatalog.ts";
import { createEditorExtensions } from "../src/editor/extensions.ts";
import { acceptSuggestEntry } from "../src/editor/completion/completionActions.ts";
import { planAt, vscodeSuggestField } from "../src/editor/completion/suggestState.ts";
import { gridKey, resumeGridNavigation } from "../src/editor/navigation/gridNavigation.ts";
import { tabStopsField } from "../src/editor/navigation/tabStopState.ts";
import { prepareCompletion } from "../src/math/completionPlan.ts";
import { parseSnippetTemplate } from "../src/math/snippetParser.ts";
import { DEFAULT_SETTINGS } from "../src/settings/settings.ts";
import { testView } from "./editor.ts";

function input(raw: string, doc = "$¦$") {
	const catalog = new LatexCatalog(raw);
	const view = testView(doc.replace("¦", ""), doc.indexOf("¦"), createEditorExtensions({
		catalog, getSettings: () => DEFAULT_SETTINGS, getLocale: () => "en",
	}));
	return {
		view, catalog,
		type(text: string) { view.dispatch({ ...view.state.replaceSelection(text), userEvent: "input.type" }); },
		tab() { return view.state.facet(keymap).flat().some(key => key.key === "Tab" && key.run?.(view)); },
		text() {
			const { from, to } = view.state.selection.main;
			return view.state.sliceDoc(0, from) + "¦" + view.state.sliceDoc(to);
		},
	};
}

test("all built-in templates compile for both contexts, including a full size grid", () => {
	const catalog = new LatexCatalog();
	for (const entry of [...BUILTIN_LATEX_ENTRIES, catalog.quickEntry("mat32x32")!]) {
		for (const inline of [false, true]) {
			const parsed = prepareCompletion(entry, inline, "");
			assert.ok(parsed, entry.id);
			assert.equal(parsed.stops.at(-1)?.tabIndex, 0, entry.id);
			if (inline) assert.ok(!parsed.text.includes("\n"));
			for (const stop of parsed.stops) {
				assert.ok(stop.from >= 0 && stop.from <= stop.to && stop.to <= parsed.text.length);
			}
		}
	}
});

test("braced stops, TeX defaults, escapes and emoji agree across every projection", () => {
	const source = "𝛼 ${2} ${1:\\frac{a}{b}} + \\$10 + \\\\$3${0}";
	const parsed = parseSnippetTemplate(source);
	assert.equal(parsed.text, "𝛼  \\frac{a}{b} + \\$10 + \\\\");
	assert.equal(parsed.display, "𝛼 □ [\\frac{a}{b}] + \\$10 + \\\\□");
	assert.equal(parsed.preview, "𝛼 x \\frac{a}{b} + \\$10 + \\\\x");
	assert.deepEqual(parsed.stops.map(s => s.tabIndex), [1, 2, 3, 0]);
	assert.equal(parsed.stops[1]?.from, 3);
	assert.equal(parseSnippetTemplate("${1:\\{a\\}}$0").text, "\\{a\\}");
	assert.equal(parseSnippetTemplate("a\r\n$1$0").stops[0]?.from, 2);
});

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

test("description separators leave absolute values, norms and conditional probability intact", () => {
	for (const body of ["|$1|", "\\left|$1\\right|", "\\|$1\\|", "P(A|B)", "P(A | B)", "\\{a|b\\}", "a=b", "${1:|x|}"]) {
		const catalog = new LatexCatalog("demo = " + body + "$0 | note | details");
		assert.equal(catalog.quickEntry("demo")?.insert, body + "$0");
		assert.equal(catalog.quickEntry("demo")?.description, "note | details");
	}
	assert.equal(new LatexCatalog("demo=x|y").quickEntry("demo")?.insert, "x|y");
	assert.equal(new LatexCatalog("demo=x | note").quickEntry("demo")?.description, "note");
});

test("a pasted environment is one block-only rule even with assignments, comments and nested groups", () => {
	const body = "\\begin{aligned}\n  x &= $1 \\\\ % \\end{aligned}\n  y &= \\begin{matrix}$2\\end{matrix}\n\\end{aligned}$0";
	const raw = ("demo = " + body + " | rows\nnext = Y").replace(/\n/g, "\r\n");
	const catalog = new LatexCatalog(raw);
	assert.equal(catalog.quickEntry("demo")?.insert, body);
	assert.equal(catalog.quickEntry("demo")?.description, "rows");
	assert.equal(catalog.quickEntry("next")?.insert, "Y");
	assert.equal(catalog.issue, undefined);
	assert.equal(catalog.search("command", "", 500).filter(e => e.category === "custom").length, 2);
	const inline = input(raw);
	inline.type("demo");
	assert.equal(inline.tab(), false);
	assert.equal(inline.text(), "$demo¦$");
	const menu = input(raw);
	menu.type("\\demo");
	assert.ok(!menu.view.state.field(vscodeSuggestField).items.some(item => item.entry.label === "\\demo"));
	for (const trigger of ["demo", "\\demo"]) {
		const block = input(raw, "$$\n¦\n$$");
		block.type(trigger);
		assert.ok(block.tab());
		assert.equal(block.text(), "$$\n" + body.replace("$1", "¦").replace("$2", "").replace("$0", "") + "\n$$");
	}
});

test("multiline rules continue Markdown indentation without shifting reordered fields", () => {
	for (const prefix of ["  ", "> ", "> > ", "  > \t"]) {
		for (const key of ["demo", "\\demo"]) {
			const e = input('demo = """\n$2\n  $1\n$0\n"""', prefix + "$$\n" + prefix + "¦\n" + prefix + "$$");
			e.type(key);
			assert.ok(e.tab());
			e.type("a");
			assert.ok(e.tab());
			e.type("b");
			assert.ok(e.tab());
			assert.equal(e.text(), prefix + ["$$", "b", "  a", "¦", "$$"].join("\n" + prefix));
		}
	}
});

test("explicit blocks preserve literal pipes and whitespace without shadowing inline bindings", () => {
	const e = input('ff = """ | raw\n  $1 | $2  \n\n  x = y$0  \n"""', "$$\n¦\n$$");
	e.type("ff");
	assert.ok(e.tab());
	assert.equal(e.text(), "$$\n  ¦ |   \n\n  x = y  \n$$");
	assert.equal(e.catalog.quickEntry("ff", true)?.id, "frac");
	assert.deepEqual(e.catalog.shortcutsFor(e.catalog.quickEntry("fr")!, true), ["ff", "fr"]);
	assert.deepEqual(e.catalog.shortcutsFor(e.catalog.quickEntry("fr")!), ["fr"]);
});

test("invalid templates do not install broken targets or partially strip placeholder syntax", () => {
	for (const body of ["${1:\\frac{a}{b}", "${1:foo ${2:x}}", "${1|x,y|}", "$0a$0", "$1$2$0", "($1)".repeat(1025), '"""\na\nb']) {
		const catalog = new LatexCatalog("demo = OK\ndemo = " + body);
		assert.equal(catalog.quickEntry("demo")?.insert, "OK");
		assert.equal(catalog.issue?.line, 2);
	}
	const bad = new LatexCatalog("demo = \\begin{aligned}\nx &= $1\n\\safe = OK");
	assert.equal(bad.quickEntry("demo"), undefined);
	assert.equal(bad.quickEntry("safe")?.insert, "OK");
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

test("a TeX assignment inside a complete environment is never parsed as a separate rule", () => {
	const catalog = new LatexCatalog("demo = \\begin{aligned}\n\\alpha = P(A | B) \\\\\n\\beta = $1\n\\end{aligned}$0 | example");
	assert.equal(catalog.quickEntry("alpha")?.insert, "\\alpha$0");
	assert.ok(catalog.quickEntry("demo")?.insert.includes("\\alpha = P(A | B)"));
	assert.equal(catalog.quickEntry("demo")?.description, "example");
	const compact = new LatexCatalog("foo = \\begin{matrix} x | y \\end{matrix}$0 | test  ");
	assert.equal(compact.quickEntry("foo")?.insert, "\\begin{matrix} x | y \\end{matrix}$0");
});

test("incomplete blocks cannot swallow the following explicit rule", () => {
	for (const start of ['"""', "\\begin{aligned}", "\\begin{aligned}\n\\end{cases}"]) {
		const catalog = new LatexCatalog("broken = " + start + "\nx &= $1\n\\safe = OK");
		assert.equal(catalog.quickEntry("safe")?.insert, "OK");
		assert.equal(catalog.quickEntry("broken"), undefined);
		assert.equal(catalog.issue?.line, 1);
	}
});

test("numbered fields control both directions across a matrix boundary", () => {
	const e = input("foo = \\begin{matrix}$2 & $1\\end{matrix}+$3$0");
	const back = () => e.view.state.facet(keymap).flat().some(key => key.key === "Shift-Tab" && key.run?.(e.view));
	e.type("foo");
	assert.ok(e.tab());
	e.type("a");
	assert.ok(e.tab());
	assert.equal(e.text(), "$\\begin{matrix}¦ & a\\end{matrix}+$");
	assert.ok(back());
	assert.equal(e.text(), "$\\begin{matrix} & a¦\\end{matrix}+$");
	e.tab();
	e.type("b");
	assert.ok(e.tab());
	assert.equal(e.text(), "$\\begin{matrix}b & a\\end{matrix}+¦$");
	e.type("c");
	assert.ok(e.tab());
	assert.equal(e.text(), "$\\begin{matrix}b & a\\end{matrix}+c¦$");
	assert.equal(e.view.state.field(tabStopsField), null);
});

test("aligned templates skip unnumbered cells while generated tables visit every cell", () => {
	for (const query of ["align", "align2"]) {
		const e = input("");
		e.type(query);
		e.tab();
		e.type("x");
		e.tab();
		e.type("y");
		e.tab();
		assert.ok(e.text().includes(query === "align" ? "\\\\ &= ¦" : "\\\\ ¦ &="), e.text());
	}
});

test("short codes, personal bindings and sized grids can nest without ordinary words stealing Tab", () => {
	const e = input("dv = D$0");
	for (const word of ["ff", "in", "mat1x2", "dv", "pi", "sq", "sin"]) {
		e.type(word);
		assert.ok(e.tab(), word);
	}
	assert.equal(e.text(), "$\\frac{in}{\\begin{matrix} Dpi & \\sqrt{sin}¦ \\end{matrix}}$");
	assert.ok(e.tab());
	assert.ok(e.tab());
	assert.equal(e.text(), "$\\frac{in}{\\begin{matrix} Dpi & \\sqrt{sin} \\end{matrix}}¦$");
	assert.equal(e.view.state.field(tabStopsField), null);
});

test("handwritten matrices leave Tab to the host until navigation resumes", () => {
	const e = input("", "$\\begin{matrix}¦ & \\end{matrix}$");
	e.type("pi");
	assert.equal(e.tab(), false);
	const before = e.view.state;
	assert.ok(resumeGridNavigation(e.view, true));
	assert.equal(e.view.state, before);
	assert.ok(resumeGridNavigation(e.view));
	assert.equal(e.view.state.doc, before.doc);
	assert.ok(e.tab());
	assert.equal(e.text(), "$\\begin{matrix}pi & ¦\\end{matrix}$");
	e.type("\\alpha");
	assert.ok(e.tab());
	assert.ok(e.tab());
	assert.equal(e.text(), "$\\begin{matrix}pi & \\alpha\\end{matrix}¦$");
});

test("explicit exit and row insertion discard superseded fields but preserve the enclosing template", () => {
	for (const row of [true, false]) {
		const e = input("foo = \\begin{matrix}$1 & $2\\end{matrix}+$3$0");
		e.type("foo");
		e.tab();
		e.type("x");
		if (row) assert.ok(gridKey(e.view, "row"));
		assert.ok(gridKey(e.view, "exit"));
		assert.ok(e.tab());
		assert.ok(e.text().endsWith("\\end{matrix}+¦$"), e.text());
	}
});

test("every direct built-in resolves to its own menu entry and supports both entry points", () => {
	const catalog = new LatexCatalog();
	const spellings = new Set<string>();
	for (const entry of BUILTIN_LATEX_ENTRIES) {
		const key = entry.quickName ?? entry.id;
		if (entry.mode !== "command" || !key) continue;
		assert.ok(!spellings.has(key), key);
		spellings.add(key);
		assert.equal(catalog.quickEntry(key)?.id, entry.id);
		assert.equal(catalog.search("command", key, 1)[0]?.id, entry.id, key);
		const expected = prepareCompletion(entry, true, "")!;
		for (const trigger of [key, "\\" + key]) {
			const e = input("");
			e.type(trigger);
			assert.ok(e.tab() || expected.text === trigger, trigger);
			assert.equal(e.view.state.sliceDoc(), "$" + expected.text + "$", trigger);
			assert.equal(e.view.state.selection.main.from, 1 + expected.stops[0]!.from, trigger);
		}
	}
});

test("spacing separates following letters and new functions reuse existing arguments", () => {
	for (const key of ["quad", "qquad"]) {
		const e = input("");
		e.type(key);
		assert.ok(e.tab());
		e.type("x");
		assert.equal(e.text(), "$\\" + key + " x¦$");
	}
	for (const [key, args] of [["boxed", "{x}"], ["mathfrak", "{g}"], ["operatorname", "{rank}"], ["sinh", "(a)"], ["limsup", "_{n}"]] as const) {
		const e = input("", "$¦" + args + "$");
		e.type(key);
		assert.ok(e.tab());
		assert.equal(e.text(), "$\\" + key + "¦" + args + "$");
	}
});
