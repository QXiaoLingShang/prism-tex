import assert from "node:assert/strict";
import test from "node:test";
import { keymap } from "@codemirror/view";
import { LatexCatalog } from "../src/catalog/latexCatalog.ts";
import { literalRule, ruleChanges } from "../src/catalog/customRules.ts";
import { createEditorExtensions } from "../src/editor/extensions.ts";
import { DEFAULT_SETTINGS, EXAMPLE_COMMANDS, readSettings } from "../src/settings/settings.ts";
import { initialCatalog, inputDraft, originalInput, SettingsWriter } from "../src/settings/settingsWriter.ts";
import { testView } from "./editor.ts";

function draft(commands = "", keys = "") {
	return inputDraft(DEFAULT_SETTINGS, commands, keys);
}

test("personal short codes rebind, disable and restore individual targets and hints", () => {
	const catalog = new LatexCatalog(draft("dv = D\nfrac = F", "qq = frac\nff = \\dfrac\nzz = dv\nsq = -\nqqq = custom:frac"));
	assert.ok(catalog.valid);
	for (const [key, id] of Object.entries({ qq: "frac", fr: "frac", ff: "dfrac", zz: "custom:dv", qqq: "custom:frac" })) {
		const entry = catalog.quickEntry(key)!;
		assert.equal(entry.id, id);
		assert.ok(catalog.shortcutsFor(entry).includes(key));
		assert.equal(catalog.search("command", key)[0]?.id, id);
	}
	assert.equal(catalog.quickEntry("sq"), undefined);
	assert.equal(catalog.quickEntry("frac")?.insert, "F");
	assert.deepEqual(catalog.shortcutsFor(catalog.quickEntry("fr")!), ["fr", "qq"]);
	catalog.reload(draft());
	assert.equal(catalog.quickEntry("ff")?.id, "frac");
	assert.equal(catalog.quickEntry("sq")?.id, "sqrt");
	assert.equal(catalog.quickEntry("qq"), undefined);
});

test("block-only bindings never insert a different definition inline", () => {
	const catalog = new LatexCatalog(draft('steps = """\nx\ny\n"""', "ff = steps"));
	assert.ok(catalog.valid);
	assert.equal(catalog.quickEntry("ff", true), undefined);
	assert.equal(catalog.quickEntry("ff")?.insert, "x\ny");
	assert.deepEqual(catalog.shortcutsFor(catalog.quickEntry("fr")!, true), ["fr"]);
});

test("diagnostics identify conflicting lines and reject partial, reserved and chained bindings", () => {
	const catalog = new LatexCatalog(draft("dv = D", "# comment\nqq = frac\n\nqq = sqrt\nbmat2x3 = dv\nff = qq\ndv = sqrt\nsin = sqrt\nxx ="));
	assert.equal(catalog.valid, false);
	assert.deepEqual(catalog.shortcutIssues, [
		{ line: 4, code: "duplicate", previousLine: 2 },
		{ line: 5, code: "reserved" }, { line: 6, code: "unknown" },
		{ line: 7, code: "conflict" }, { line: 8, code: "conflict" }, { line: 9, code: "invalid" },
	]);
	for (const raw of ["x =", "x = $0$0", "bmat2x3 = X", "foo = a\nfoo = b"]) {
		assert.equal(new LatexCatalog(draft(raw)).valid, false);
	}
});

test("explicit spellings work in the production keymap without capturing ordinary variables", () => {
	const catalog = new LatexCatalog(draft("R = Real\nabc2 = C\n中文 = H", "q = R\n分式 = frac\n@ab = abc2\nx2 = 中文"));
	assert.ok(catalog.valid);
	for (const [word, expected] of Object.entries({
		R: "R", q: "Real", "\\R": "Real", "\\abc2": "C", "\\中文": "H",
		"分式": "\\frac{}{}", "\\分式": "\\frac{}{}", "@ab": "C", x2: "H", "abc2": "abc2", x: "x",
	})) {
		const view = testView("$$", 1, createEditorExtensions({ getSettings: () => DEFAULT_SETTINGS, getLocale: () => "en", catalog }));
		for (const ch of word) view.dispatch({ ...view.state.replaceSelection(ch), userEvent: "input.type" });
		view.state.facet(keymap).flat().some(binding => binding.key === "Tab" && binding.run?.(view));
		assert.equal(view.state.sliceDoc(), "$" + expected + "$", word);
	}
});

test("legacy migration compares physical lines, keeps comments and restores the original exactly", () => {
	const raw = "# note\r\n\r\nabs = |x|$0 | norm\r\nsteps = \\begin{aligned}\r\nx = y\r\n\\end{aligned}$0";
	const settings = readSettings({ customCommands: raw });
	assert.equal(settings.inputFormat, "legacy");
	const catalog = new LatexCatalog(settings);
	assert.equal(catalog.quickEntry("abs"), undefined);
	assert.equal(catalog.search("command", "x")[0]?.insert, "y");
	const changes = ruleChanges(raw, raw);
	assert.deepEqual(changes.map(item => item.line), [3, 4, 5]);
	assert.equal(changes[0]?.newRule?.insert, "|x|$0");
	const next = inputDraft(settings, raw, "qq = frac");
	catalog.reload(next);
	assert.ok(catalog.valid);
	assert.equal(catalog.quickEntry("abs")?.insert, "|x|$0");
	assert.equal(catalog.quickEntry("steps", true), undefined);
	const edited = inputDraft(next, "foo = OK", "");
	assert.equal(edited.originalCommands, raw);
	assert.deepEqual(originalInput(edited), { ...next, inputFormat: "legacy", customShortcuts: "" });
	assert.equal(settings.customCommands, raw);
});

test("an empty legacy list remains empty, examples are opt-in and quoted spaces survive", () => {
	for (const settings of [readSettings(null), readSettings({ customCommands: "" })]) {
		assert.equal(new LatexCatalog(settings).quickEntry("pd"), undefined);
	}
	assert.ok(new LatexCatalog(draft(EXAMPLE_COMMANDS)).quickEntry("pd"));
	assert.equal(new LatexCatalog(draft('dd = """ \\mathrm{d} """ | differential')).quickEntry("dd")?.insert, " \\mathrm{d} ");
	assert.throws(() => readSettings({ customCommands: null as unknown as string }));
});

test("failed and invalid drafts never publish, later writes run in order with the latest settings", async () => {
	const settings = readSettings({ customCommands: "dv = OLD" });
	const catalog = new LatexCatalog(settings);
	const writes: string[] = [];
	let release!: () => void;
	const pause = new Promise<void>(resolve => { release = resolve; });
	const writer = new SettingsWriter(settings, catalog, async snapshot => {
		writes.push(snapshot.customCommands + "/" + snapshot.customShortcuts);
		if (writes.length === 1) {
			await pause;
			throw new Error("disk full");
		}
	});
	await assert.rejects(writer.save(draft("bad =")));
	const failed = assert.rejects(writer.save(draft("dv = A")), /disk full/);
	const good = writer.save(draft("dv = B", "zz = dv"));
	const latest = writer.save(draft("dv = C", "zz = dv"));
	const ordinary = writer.save();
	await Promise.resolve();
	assert.deepEqual(writes, ["dv = A/"]);
	assert.equal(catalog.quickEntry("dv")?.insert, "OLD");
	assert.equal(settings.customCommands, "dv = OLD");
	release();
	await Promise.all([failed, good, latest, ordinary]);
	assert.deepEqual(writes, ["dv = A/", "dv = B/zz = dv", "dv = C/zz = dv", "dv = C/zz = dv"]);
	assert.equal(catalog.revision, 2);
	assert.equal(catalog.quickEntry("zz")?.insert, "C");
	assert.equal(settings.customCommands, "dv = C");
});

test("a menu-only command remains searchable, invalid saved drafts never install partial bindings", () => {
	const catalog = new LatexCatalog(draft("dv = D", "dv = -\nfrac = -"));
	assert.ok(catalog.valid);
	assert.equal(catalog.quickEntry("dv"), undefined);
	assert.equal(catalog.quickEntry("frac"), undefined);
	assert.equal(catalog.search("command", "dv")[0]?.insert, "D");
	assert.equal(catalog.quickEntry("ff")?.id, "frac");
	assert.equal(initialCatalog(draft("dv = X\nbroken", "qq = dv")), null);
	assert.equal(initialCatalog(draft("dv = X", "qq = missing")), null);
});

test("separate body field preserves literal whitespace, bars and assignment lines", () => {
	for (const text of [" \\mathrm{d} ", "a | b", "|x|", "   a\nx = b\n  ", "\nA\n", '"""x"""']) {
		const line = literalRule("\\dv", text)!;
		const catalog = new LatexCatalog(line);
		assert.equal(catalog.quickEntry("dv")?.insert, text);
		assert.equal(catalog.quickEntry("dv", true)?.insert, text.includes("\n") ? undefined : text);
	}
	assert.equal(literalRule("a=b", "x"), null);
	assert.equal(literalRule("x", 'a\n"""\nb'), null);
});

test("replacing a built-in reports the exact definition while a personal variant stays separate", () => {
	const catalog = new LatexCatalog(draft("# commands\nfrac = F\nfrac{}{} = G\nalpha = A"));
	assert.deepEqual(catalog.overrides, [{ line: 3, target: "frac" }, { line: 4, target: "alpha" }]);
	assert.ok(catalog.valid);
});
