import assert from "node:assert/strict";
import test from "node:test";
import { getEntryDescription } from "../src/data/entryTranslations.ts";
import { LatexCatalog } from "../src/data/latexCatalog.ts";
import { detectObsidianLocale, getMessages, resolveLocale } from "../src/i18n.ts";

test("detects Obsidian locales and respects explicit overrides", () => {
	assert.equal(detectObsidianLocale("zh-CN"), "zh-CN");
	assert.equal(detectObsidianLocale("zh-TW"), "zh-TW");
	assert.equal(detectObsidianLocale("ja"), "ja");
	assert.equal(detectObsidianLocale("en-US"), "en");
	assert.equal(resolveLocale("auto", "zh-HK"), "zh-TW");
	assert.equal(resolveLocale("en", "zh-CN"), "en");
});

test("translates UI messages and built-in LaTeX descriptions across locales", () => {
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

test("catalog search matches English and Japanese descriptions", () => {
	const catalog = new LatexCatalog();
	const enMatch = catalog.search("command", "Binomial", 5);
	assert.ok(enMatch.some((e) => e.id === "binom"));

	const jaMatch = catalog.search("command", "平方根", 5);
	assert.ok(jaMatch.some((e) => e.id === "sqrt"));
});
