import assert from "node:assert/strict";
import test from "node:test";
import { keymap } from "@codemirror/view";
import { LatexCatalog } from "../src/catalog/latexCatalog.ts";
import { commandAtLine, literalRule } from "../src/catalog/customRules.ts";
import { createEditorExtensions } from "../src/editor/extensions.ts";
import { DEFAULT_SETTINGS, DERIVATIVE, EXAMPLE_COMMANDS, readSettings } from "../src/settings/settings.ts";
import { initialCatalog, SettingsWriter } from "../src/settings/settingsWriter.ts";
import { getMessages } from "../src/i18n/messages.ts";
import { convertZeroBased } from "../src/math/zeroBasedTemplate.ts";
import { ruleGuide, ZERO_BASED_DERIVATIVE } from "../src/settings/ruleGuide.ts";
import { ruleMessage } from "../src/settings/ruleMessage.ts";
import { testView } from "./editor.ts";

function draft(commands = "", keys = "") {
	return { customCommands: commands, customShortcuts: keys };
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

test("the first invalid rule identifies its section and physical line", () => {
	const catalog = new LatexCatalog(draft("# note\nbad =\nother =", "xx = missing"));
	assert.deepEqual(catalog.issue, { field: "commands", line: 2, code: "invalid" });
	catalog.reload(draft("dv = D", "# comment\nqq = frac\n\nqq = sqrt\nff = missing"));
	assert.deepEqual(catalog.issue, { field: "shortcuts", line: 4, code: "conflict" });
	for (const [rule, code] of [
		["bmat2x3 = dv", "conflict"], ["ff = qq", "unknown"], ["dv = sqrt", "conflict"],
		["sin = sqrt", "conflict"], ["xx =", "invalid"],
	] as const) {
		catalog.reload(draft("dv = D", rule));
		assert.deepEqual(catalog.issue, { field: "shortcuts", line: 1, code });
	}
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

test("saved and newly entered rules use the same grammar without format metadata", () => {
	const raw = "# note\r\n\r\nabs = |x|$0 | norm\r\nsteps = \\begin{aligned}\r\nx = y\r\n\\end{aligned}$0";
	const saved = { customCommands: raw, inputFormat: "legacy", originalCommands: "ignored" };
	const settings = readSettings(saved);
	assert.deepEqual(settings, { ...DEFAULT_SETTINGS, customCommands: raw });
	for (const catalog of [new LatexCatalog(settings), new LatexCatalog(raw)]) {
		assert.ok(catalog.valid);
		assert.equal(catalog.quickEntry("abs")?.insert, "|x|$0");
		assert.equal(catalog.quickEntry("steps")?.insert, "\\begin{aligned}\nx = y\n\\end{aligned}$0");
		assert.equal(catalog.quickEntry("steps", true), undefined);
		assert.equal(catalog.search("command", "", 500).filter(e => e.category === "custom").length, 2);
	}
});

test("an empty list remains empty, examples are opt-in and quoted spaces survive", () => {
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
	const ordinary = writer.save({ enableInlinePreview: false });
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

test("intentional overrides and menu-only commands need no diagnostic", () => {
	const catalog = new LatexCatalog(draft("# commands\nfrac = F\nfrac{}{} = G\nalpha = A\n中文 = H"));
	assert.equal(catalog.issue, undefined);
	assert.equal(catalog.quickEntry("ff")?.insert, "G");
	assert.equal(catalog.quickEntry("frac")?.insert, "F");
	assert.equal(catalog.quickEntry("@a")?.insert, "A");
	assert.equal(catalog.search("command", "中文")[0]?.insert, "H");
});

test("ordinary controls publish only committed values and do not leak a failed change to later writes", async () => {
	const settings = readSettings(null);
	const catalog = new LatexCatalog(settings);
	const snapshots: typeof settings[] = [];
	const writer = new SettingsWriter(settings, catalog, async snapshot => {
		snapshots.push(snapshot);
		if (snapshots.length === 2) throw new Error("disk full");
	});
	const first = writer.save({ language: "ja" });
	const failed = assert.rejects(writer.save({ tabToAccept: false }), /disk full/);
	const last = writer.save({ enableInlinePreview: false });
	assert.deepEqual(settings, DEFAULT_SETTINGS);
	await Promise.all([first, failed, last]);
	assert.deepEqual(snapshots[2], { ...DEFAULT_SETTINGS, language: "ja", enableInlinePreview: false });
	assert.deepEqual(settings, snapshots[2]);
	assert.equal(catalog.revision, 0);
});

test("reverting a pending toggle is a real write even when it matches the last committed value", async () => {
	const settings = readSettings(null);
	const values: boolean[] = [];
	const writer = new SettingsWriter(settings, new LatexCatalog(settings), async snapshot => {
		values.push(snapshot.enableTabStops);
	});
	await Promise.all([writer.save({ enableTabStops: false }), writer.save({ enableTabStops: true })]);
	assert.deepEqual(values, [false, true]);
	assert.ok(settings.enableTabStops);
});

test("the first invalid rule reports its line and one localized field error", () => {
	for (const [body, code] of [
		["${1|a,b|}", "choice-placeholder"], ["${name}", "unsupported-variable"],
		["${1:$2}", "nested-placeholder"], ["$0+$0", "multiple-exits"],
		["$1$2", "overlapping-stops"], ["${1:x", "invalid-placeholder"],
	] as const) {
		const catalog = new LatexCatalog(draft("# Example\n\\dv = " + body + "\ninvalid"));
		assert.deepEqual(catalog.issue, { field: "commands", line: 2, code });
		for (const locale of ["en", "ja", "zh-CN", "zh-TW"] as const) {
			const s = getMessages(locale).settings;
			assert.match(ruleMessage(s, code), /^[^\n]+$/);
			if (code !== "invalid-placeholder") assert.notEqual(ruleMessage(s, code), s.inputPlaceholder);
			assert.notEqual(ruleMessage(s, "repeated-index"), s.inputPlaceholder);
		}
	}
	assert.ok(new LatexCatalog(draft("\\dv = \\${name} + $1 + $1")).valid);
});

test("rule previews distinguish exact labels, variants, short codes and missing commands", () => {
	const catalog = new LatexCatalog(draft("\\frac = F\n\\dv = ${name}", "qq = frac\nff = -"));
	assert.equal(catalog.previewEntry("\\dv"), undefined);
	assert.equal(catalog.previewEntry("\\"), undefined);
	assert.equal(catalog.previewEntry("ff"), undefined);
	assert.equal(catalog.previewEntry("\\frac")?.insert, "F");
	assert.equal(catalog.previewEntry("\\frac{}{}")?.id, "frac");
	assert.equal(catalog.previewEntry("qq")?.id, "frac");
	assert.equal(new LatexCatalog().previewEntry("\\frac")?.id, "frac");
});

test("preview follows the enclosing rule across multiline assignments", () => {
	const raw = [
		'\\pair = """', "a = b", "c = d", '"""', "# separator",
		"\\eq = \\begin{aligned}", "\\alpha = 2", "\\end{aligned}", "\\R = R",
	].join("\n");
	assert.deepEqual(Array.from({ length: 9 }, (_, i) => commandAtLine(raw, i + 1)),
		["pair", "pair", "pair", "pair", undefined, "eq", "eq", "eq", "R"]);
});

test("help examples create a command, bind short codes and disable one without removing its target", () => {
	for (const locale of ["en", "ja", "zh-CN", "zh-TW"] as const) {
		const s = getMessages(locale).settings;
		const commands = ruleGuide("commands", s).examples.map(([source]) => source).join("\n");
		const shortcuts = ruleGuide("shortcuts", s).examples.map(([source]) => source).join("\n");
		const catalog = new LatexCatalog(draft(commands, shortcuts));
		assert.ok(catalog.valid);
		assert.equal(catalog.previewEntry("qq")?.id, "frac");
		assert.equal(catalog.previewEntry("dd")?.insert, DERIVATIVE);
		assert.equal(catalog.previewEntry("\\dv")?.insert, DERIVATIVE);
		assert.equal(catalog.previewEntry("ff"), undefined);
		assert.ok(catalog.isShortcutDisabled("ff"));
		assert.ok(!catalog.isShortcutDisabled("missing"));
		assert.ok(catalog.previewEntry("\\frac"));
		catalog.reload(draft());
		assert.ok(!catalog.isShortcutDisabled("ff"));
		assert.equal(catalog.previewEntry("ff")?.id, "frac");
	}
	assert.equal(new LatexCatalog(EXAMPLE_COMMANDS).previewEntry("\\dv")?.insert, DERIVATIVE);
	const converted = convertZeroBased(ZERO_BASED_DERIVATIVE);
	assert.equal("template" in converted && converted.template, DERIVATIVE);
});
