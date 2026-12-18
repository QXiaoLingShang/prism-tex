import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BUILTIN_LATEX_ENTRIES, LatexCatalog } from "../src/catalog/latexCatalog.ts";
import {
	detectObsidianLocale,
	getEntryDescription,
	getMessages,
	loadExternalLocaleOverrides,
	resolveLocale,
} from "../src/i18n/messages.ts";

function flattenKeys(obj: Record<string, unknown>, prefix = ""): string[] {
	const keys: string[] = [];
	for (const [k, v] of Object.entries(obj)) {
		const path = prefix ? `${prefix}.${k}` : k;
		if (v && typeof v === "object" && !Array.isArray(v)) {
			keys.push(...flattenKeys(v as Record<string, unknown>, path));
		} else {
			keys.push(path);
		}
	}
	return keys.sort();
}

test("detects Obsidian locales and respects explicit overrides", () => {
	assert.equal(detectObsidianLocale("zh-CN"), "zh-CN");
	assert.equal(detectObsidianLocale("zh-TW"), "zh-TW");
	assert.equal(detectObsidianLocale("ja"), "ja");
	assert.equal(detectObsidianLocale("en-US"), "en");
	assert.equal(resolveLocale("auto", "zh-HK"), "zh-TW");
	assert.equal(resolveLocale("en", "zh-CN"), "en");
});

test("all externalized locale JSON files match en.json schema and cover all built-in entries", () => {
	const enJson = JSON.parse(readFileSync("locales/en.json", "utf8")) as Record<string, unknown>;
	const enUiKeys = flattenKeys(enJson.ui as Record<string, unknown>);
	const enCatKeys = flattenKeys(enJson.categories as Record<string, unknown>);
	const enEntryKeys = flattenKeys(enJson.entries as Record<string, unknown>);

	for (const builtin of BUILTIN_LATEX_ENTRIES) {
		assert.ok(
			enEntryKeys.includes(builtin.id),
			`locales/en.json is missing entry translation for "${builtin.id}"`,
		);
	}

	for (const locale of ["zh-CN", "zh-TW", "ja"]) {
		const data = JSON.parse(readFileSync(`locales/${locale}.json`, "utf8")) as Record<string, unknown>;
		assert.deepEqual(flattenKeys(data.ui as Record<string, unknown>), enUiKeys);
		assert.deepEqual(flattenKeys(data.categories as Record<string, unknown>), enCatKeys);
		assert.deepEqual(flattenKeys(data.entries as Record<string, unknown>), enEntryKeys);
	}
});

test("translates UI messages and built-in LaTeX descriptions from locale files", () => {
	const catalog = new LatexCatalog();
	const frac = catalog.search("command", "frac", 1)[0]!;
	assert.equal(getEntryDescription(frac, "zh-CN"), "分式");
	assert.equal(getEntryDescription(frac, "en"), "Fraction");
	assert.equal(getEntryDescription(frac, "ja"), "分数");

	assert.equal(getMessages("en").previewTitle, "Live preview");
	assert.equal(getMessages("zh-CN").previewTitle, "实时预览");
	assert.equal(getMessages("zh-TW").previewTitle, "即時預覽");
	assert.equal(getMessages("ja").previewTitle, "ライブプレビュー");
});

test("supports runtime external locale JSON overrides via DataAdapter", async () => {
	const fakeFiles = new Map<string, string>([
		[
			".obsidian/plugins/prism-tex/locales/en.json",
			JSON.stringify({ categories: { "结构": "Layout", "箭头": "Old", arrow: "Arrows" }, ui: { previewTitle: "Custom live math", settings: { tabToAcceptName: "Confirm with Tab" } } }),
		],
	]);
	const fakeAdapter = {
		exists: async (p: string) => fakeFiles.has(p),
		read: async (p: string) => fakeFiles.get(p) ?? "",
	};

	await loadExternalLocaleOverrides(".obsidian/plugins/prism-tex", fakeAdapter as never);
	assert.equal(getMessages("en").categories.structure, "Layout");
	assert.equal(getMessages("en").categories.arrow, "Arrows");
	assert.equal(getMessages("en").previewTitle, "Custom live math");
	assert.equal(getMessages("en").previewTyping, "Typing");
	assert.equal(getMessages("en").settings.tabToAcceptName, "Confirm with Tab");
	assert.equal(getMessages("en").settings.enterToAcceptName, "Accept with Enter");
});

test("invalid translations cannot replace UI labels, categories or entry descriptions", async () => {
	const original = getMessages("zh-TW");
	const entry = BUILTIN_LATEX_ENTRIES[0]!;
	const description = getEntryDescription(entry, "zh-TW");
	for (const invalid of [
		{ ui: { previewTitle: 1 } },
		{ ui: { settings: { maxSuggestionsName: false } } },
		{ categories: { [entry.category]: null } },
		{ entries: { [entry.id]: ["invalid"] } },
	]) {
		const adapter = {
			exists: async (path: string) => path.endsWith("/zh-TW.json"),
			read: async () => JSON.stringify(invalid),
		};
		await loadExternalLocaleOverrides("test", adapter as never);
		assert.deepEqual(getMessages("zh-TW"), original);
		assert.equal(getEntryDescription(entry, "zh-TW"), description);
	}
});

test("catalog search matches English and Japanese descriptions", () => {
	const catalog = new LatexCatalog();
	const enMatch = catalog.search("command", "Binomial", 5);
	assert.ok(enMatch.some((e) => e.id === "binom"));

	const jaMatch = catalog.search("command", "平方根", 5);
	assert.ok(jaMatch.some((e) => e.id === "sqrt"));
});
