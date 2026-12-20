import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { LatexCatalog } from "../../../src/catalog/latexCatalog.ts";
import { getMessages, searchDescriptions } from "../../fixtures/locales.ts";

describe("Localized catalog entries", () => {
	test("translates UI messages and built-in LaTeX descriptions from locale files", () => {
		const catalog = new LatexCatalog("", undefined, searchDescriptions);
		const frac = catalog.search("command", "frac", 1)[0]!;
		assert.equal(getMessages("zh-CN").description(frac), "分式");
		assert.equal(getMessages("en").description(frac), "Fraction");
		assert.equal(getMessages("ja").description(frac), "分数");

		assert.equal(getMessages("en").previewTitle, "Live preview");
		assert.equal(getMessages("zh-CN").previewTitle, "实时预览");
		assert.equal(getMessages("zh-TW").previewTitle, "即時預覽");
		assert.equal(getMessages("ja").previewTitle, "ライブプレビュー");
	});

	test("catalog search matches English and Japanese descriptions", () => {
		const catalog = new LatexCatalog("", undefined, searchDescriptions);
		const enMatch = catalog.search("command", "Binomial", 5);
		assert.ok(enMatch.some((e) => e.id === "binom"));

		const jaMatch = catalog.search("command", "平方根", 5);
		assert.ok(jaMatch.some((e) => e.id === "sqrt"));
	});
});
