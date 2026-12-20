import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { matchBareToken } from "../../../src/math/completionRules.ts";
import { getEntryDescription } from "../../../src/i18n/messages.ts";
import { DEFAULT_SETTINGS } from "../../../src/settings/settings.ts";
import { DEFAULT_SHORTCUTS, type CatalogSource } from "../../../src/catalog/bindings.ts";
import { BUILTIN_STRUCTURE_ENTRIES } from "../../../src/catalog/builtinStructures.ts";
import { BUILTIN_LATEX_ENTRIES, LatexCatalog } from "../../../src/catalog/latexCatalog.ts";

const fraction = BUILTIN_STRUCTURE_ENTRIES.find(entry => entry.id === "frac")!;
const root = BUILTIN_STRUCTURE_ENTRIES.find(entry => entry.id === "sqrt")!;
const source: CatalogSource = {
	entries: [
		fraction,
		...BUILTIN_STRUCTURE_ENTRIES.filter(entry => entry.id === "dfrac"),
		root,
		BUILTIN_STRUCTURE_ENTRIES.find(entry => entry.id === "sqrtn")!,
	],
	shortcuts: [["ff", "frac"], ["fr", "frac"], ["qq", "frac"]],
};

describe("Catalog bindings", () => {
	test("a definition change reaches every binding without depending on the display label or order", () => {
		const changed = { ...fraction, label: "F", insert: String.raw`\dfrac{$1}{$2}$0` };
		const catalog = new LatexCatalog("dv = d$1$0", {
			...source,
			entries: [...source.entries.slice(1).reverse(), changed],
		});
		for (const key of ["frac", "ff", "fr", "qq"]) assert.equal(catalog.quickEntry(key)?.insert, changed.insert);
		assert.equal(catalog.quickEntry("sqrt")?.id, "sqrt");
		assert.equal(catalog.quickEntry("dv")?.insert, "d$1$0");
		assert.equal(catalog.quickEntry("bmat2x3")?.id, "grid-bmat2x3");
		assert.equal(catalog.quickEntry("fraction"), undefined);
		assert.equal(catalog.search("command", "qq")[0]?.insert, changed.insert);
	});

	test("rebinding a single key changes only its target and the effective hints", () => {
		const catalog = new LatexCatalog("", { ...source, shortcuts: [["ff", "dfrac"], ["fr", "frac"], ["qq", "frac"]] });
		assert.equal(catalog.quickEntry("ff")?.id, "dfrac");
		assert.equal(catalog.search("command", "ff")[0]?.id, "dfrac");
		assert.equal(catalog.search("command", "qq")[0]?.id, "frac");
		assert.deepEqual(catalog.shortcutsFor(fraction), ["fr", "qq"]);
		assert.deepEqual(catalog.shortcutsFor(catalog.quickEntry("ff")!), ["ff"]);
		for (const key of ["frac", "fr", "qq"]) assert.equal(catalog.quickEntry(key)?.id, "frac");
	});

	test("reject ambiguous, missing and reserved shortcut targets at load time", () => {
		assert.throws(() => new LatexCatalog("", { ...source, shortcuts: [["ff", "missing"]] }), /target/);
		assert.throws(() => new LatexCatalog("", { ...source, shortcuts: [["ff", "frac"], ["ff", "sqrt"]] }), /Duplicate/);
		assert.throws(() => new LatexCatalog("", { ...source, shortcuts: [["bmat2x3", "frac"]] }), /Reserved/);
	});

	test("each effective hint resolves to the same entry in menu and quick input", () => {
		const catalog = new LatexCatalog(DEFAULT_SETTINGS.customCommands);
		const hints = new Set<string>();
		for (const entry of BUILTIN_LATEX_ENTRIES) {
			for (const key of catalog.shortcutsFor(entry)) {
				assert.ok(!hints.has(key), key);
				hints.add(key);
				assert.equal(matchBareToken(key, key.length)?.query, key);
				assert.equal(catalog.quickEntry(key)?.id, entry.id);
				assert.equal(catalog.search("command", key, 1)[0]?.id, entry.id);
			}
		}
		assert.equal(hints.size, DEFAULT_SHORTCUTS.length);
	});

	test("menu history can promote a variant without changing its default or short code", () => {
		const catalog = new LatexCatalog();
		for (let i = 0; i < 10; i++) catalog.recordUsage("sqrtn", "command", "sqrt");
		assert.equal(catalog.search("command", "sqrt")[0]?.id, "sqrtn");
		assert.equal(catalog.quickEntry("sqrt")?.id, "sqrt");
		assert.equal(catalog.quickEntry("sq")?.id, "sqrt");
		assert.equal(catalog.quickEntry("nroot"), undefined);
		assert.equal(catalog.quickEntry("begin"), undefined);
	});

	test("exact signatures inherit bindings while a name-only variant stays independent", () => {
		const catalog = new LatexCatalog("\\alpha = A\n\\frac{}{} = G");
		assert.equal(catalog.quickEntry("@a")?.insert, "A");
		for (const key of ["frac", "ff", "fr"]) assert.equal(catalog.quickEntry(key)?.insert, "G");
		catalog.reload("\\frac = F");
		assert.equal(catalog.quickEntry("frac")?.insert, "F");
		assert.equal(catalog.quickEntry("ff")?.insert, fraction.insert);
		assert.equal(catalog.quickEntry("@a")?.insert, "\\alpha$0");
		const menu = catalog.search("command", "frac");
		assert.equal(menu[0]?.insert, "F");
		assert.ok(menu.some(entry => entry.id === "frac"));
	});

	test("user spelling hides only the shadowed hint and reload restores it", () => {
		const catalog = new LatexCatalog("ff = F");
		assert.deepEqual(catalog.shortcutsFor(fraction), ["fr"]);
		assert.equal(catalog.quickEntry("ff")?.insert, "F");
		assert.equal(catalog.quickEntry("fr")?.id, "frac");
		catalog.reload("");
		assert.deepEqual(catalog.shortcutsFor(fraction), ["ff", "fr"]);
		assert.equal(catalog.quickEntry("ff")?.id, "frac");
	});

	test("duplicate definitions block saving without hiding the draft preview", () => {
		const catalog = new LatexCatalog("# comment\nfoo = X\n\\foo = Y\nbroken\nbmat2x3 = C\nbar_2 = A");
		assert.deepEqual(catalog.issue, { field: "commands", line: 3, code: "conflict" });
		assert.equal(catalog.quickEntry("foo")?.insert, "Y");
		assert.equal(catalog.quickEntry("bmat2x3")?.id, "grid-bmat2x3");
		assert.equal(catalog.quickEntry("bar")?.id, "bar");
		const id = catalog.quickEntry("foo")?.id;
		catalog.reload("foo = Z");
		assert.equal(catalog.issue, undefined);
		assert.equal(catalog.quickEntry("foo")?.id, id);
		assert.equal(catalog.quickEntry("foo")?.insert, "Z");
	});

	test("single-letter variables are protected and missing descriptions follow the active locale", () => {
		const catalog = new LatexCatalog("R = \\mathbb{R}\n@q = OK");
		assert.equal(catalog.quickEntry("R"), undefined);
		const entry = catalog.search("command", "R")[0]!;
		assert.equal(entry.insert, "\\mathbb{R}");
		assert.equal(getEntryDescription(entry, "en"), "Custom snippet");
		assert.equal(getEntryDescription(entry, "zh-CN"), "自定义片段");
		assert.equal(catalog.quickEntry("@q")?.insert, "OK");
	});

	test("default grid sizes agree across synonyms and the middle of * dimensions stays protected", () => {
		const catalog = new LatexCatalog();
		for (const prefix of ["", "p", "b", "B", "v", "V"]) {
			const long = prefix + "matrix";
			const short = prefix + "mat";
			assert.equal(catalog.quickEntry(long)?.insert, catalog.quickEntry(short)?.insert);
			assert.equal(catalog.quickEntry(long)?.insert, catalog.quickEntry(short + "2x2")?.insert);
			for (const mode of ["env", "command"] as const) {
				assert.equal(catalog.search(mode, long)[0]?.insert, catalog.quickEntry(long)?.insert);
			}
		}
		assert.equal(matchBareToken("bmat2*3", 5), null);
		assert.equal(matchBareToken("bmat2*3", 7)?.query, "bmat2*3");
		assert.equal(matchBareToken("ff*3", 2)?.query, "ff");
	});

	test("two signatures for the same name are deterministic in either order", () => {
		const rules = ["frac = F", "frac{}{} = G"];
		for (const raw of [rules.join("\n"), rules.reverse().join("\n")]) {
			const catalog = new LatexCatalog(raw);
			assert.equal(catalog.quickEntry("frac")?.insert, "F");
			assert.equal(catalog.quickEntry("ff")?.insert, "G");
			assert.equal(catalog.quickEntry("fr")?.insert, "G");
		}
	});

	test("clearing a custom definition drops its old menu preferences", () => {
		const catalog = new LatexCatalog("zero = A\nzinc = B");
		assert.equal(catalog.search("command", "z")[0]?.insert, "A");
		const id = catalog.quickEntry("zinc")!.id;
		catalog.recordUsage(id, "command", "z");
		catalog.reload("# moved\nzinc = C\nzero = A");
		assert.equal(catalog.search("command", "z")[0]?.insert, "C");
		catalog.reload("");
		catalog.reload("zinc = D\nzero = A");
		const items = catalog.searchWithMatches("command", "z");
		assert.equal(items[catalog.pickPreselectedIndex(items, "command", "z")]?.entry.insert, "A");
	});
});
