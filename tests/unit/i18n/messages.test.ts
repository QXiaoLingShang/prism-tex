import { afterEach, describe, test } from "vitest";
import assert from "node:assert/strict";
import { BUILTIN_LATEX_ENTRIES } from "../../../src/catalog/latexCatalog.ts";
import { detectObsidianLocale, getEntryDescription, getMessages, loadExternalLocaleOverrides, resolveLocale } from "../../../src/i18n/messages.ts";

describe("Locale resolution and overrides", () => {
	afterEach(async () => {
		await loadExternalLocaleOverrides("reset", { exists: async () => true, read: async () => "{}" });
	});

	test("detects Obsidian locales and respects explicit overrides", () => {
		assert.equal(detectObsidianLocale("zh-CN"), "zh-CN");
		assert.equal(detectObsidianLocale("zh-TW"), "zh-TW");
		assert.equal(detectObsidianLocale("ja"), "ja");
		assert.equal(detectObsidianLocale("en-US"), "en");
		assert.equal(resolveLocale("auto", "zh-HK"), "zh-TW");
		assert.equal(resolveLocale("en", "zh-CN"), "en");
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

		await loadExternalLocaleOverrides(".obsidian/plugins/prism-tex", fakeAdapter);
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
			await loadExternalLocaleOverrides("test", adapter);
			assert.deepEqual(getMessages("zh-TW"), original);
			assert.equal(getEntryDescription(entry, "zh-TW"), description);
		}
	});
});
