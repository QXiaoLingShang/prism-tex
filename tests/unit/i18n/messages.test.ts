import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { BUILTIN_LATEX_ENTRIES } from "../../../src/catalog/latexCatalog.ts";
import { detectObsidianLocale, resolveLocale } from "../../../src/i18n/locales.ts";
import { loadExternalLocaleOverrides } from "../../../src/i18n/overrides.ts";
import { getMessages } from "../../fixtures/locales.ts";

describe("Locale resolution and overrides", () => {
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

		const { messages, failed } = await loadExternalLocaleOverrides(".obsidian/plugins/prism-tex", fakeAdapter);
		assert.deepEqual(failed, []);
		assert.equal(messages.getMessages("en").categories.structure, "Layout");
		assert.equal(messages.getMessages("en").categories.arrow, "Arrows");
		assert.equal(messages.getMessages("en").previewTitle, "Custom live math");
		assert.equal(messages.getMessages("en").previewTyping, "Typing");
		assert.equal(messages.getMessages("en").settings.tabToAcceptName, "Confirm with Tab");
		assert.equal(messages.getMessages("en").settings.enterToAcceptName, "Accept with Enter");
	});

	test("invalid translations cannot replace UI labels, categories or entry descriptions", async () => {
		const original = getMessages("zh-TW");
		const entry = BUILTIN_LATEX_ENTRIES[0]!;
		const description = original.description(entry);
		for (const invalid of [
			null, [], { ui: [] }, { entries: null }, { categories: "" }, { ui: { previewTitle: 1 } },
			{ ui: { settings: { maxSuggestionsName: false } } },
			{ categories: { [entry.category]: null } },
			{ entries: { [entry.id]: ["invalid"] } },
		]) {
			const adapter = {
				exists: async (path: string) => path.endsWith("/zh-TW.json"),
				read: async () => JSON.stringify(invalid),
			};
			const { messages, failed } = await loadExternalLocaleOverrides("test", adapter);
			assert.deepEqual(failed, ["test/locales/zh-TW.json"]);
			assert.equal(messages.getMessages("zh-TW").previewTitle, original.previewTitle);
			assert.equal(messages.getMessages("zh-TW").description(entry), description);
		}
	});

	test("separate loads never reuse previous custom labels or search descriptions", async () => {
		const entry = BUILTIN_LATEX_ENTRIES[0]!;
		const files = new Map([["test/locales/en.json", JSON.stringify({
			ui: { previewTitle: "Override" }, entries: { [entry.id]: "Last label" },
		})]]);
		const adapter = { exists: async (path: string) => files.has(path), read: async (path: string) => files.get(path)! };
		const first = await loadExternalLocaleOverrides("test", adapter);
		files.set("test/locales/en.json", "{");
		const broken = await loadExternalLocaleOverrides("test", adapter);
		files.clear();
		const removed = await loadExternalLocaleOverrides("test", adapter);
		assert.deepEqual(removed.failed, []);
		assert.deepEqual(broken.failed, ["test/locales/en.json"]);
		for (const { messages } of [removed, broken]) {
			assert.equal(messages.getMessages("en").previewTitle, "Live preview");
			assert.ok(!messages.searchDescriptions(entry).includes("Last label"));
		}
		assert.equal(first.messages.getMessages("en").previewTitle, "Override");
		assert.ok(first.messages.searchDescriptions(entry).includes("Last label"));
	});
});
