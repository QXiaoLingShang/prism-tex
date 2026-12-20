import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { LatexCatalog } from "../../src/catalog/latexCatalog.ts";
import { DERIVATIVE, EXAMPLE_COMMANDS } from "../../src/settings/settings.ts";
import { getMessages } from "../../src/i18n/messages.ts";
import { convertZeroBased } from "../../src/math/zeroBasedTemplate.ts";
import { ruleGuide, ZERO_BASED_DERIVATIVE } from "../../src/settings/ruleGuide.ts";
import { ruleMessage } from "../../src/settings/ruleMessage.ts";
import { locales } from "../fixtures/locales.ts";
import { draft } from "../fixtures/catalog.ts";

describe("Localized examples and diagnostics", () => {
	test("the first invalid rule reports its line and one localized field error", () => {
		for (const [body, code] of [
			["${1|a,b|}", "choice-placeholder"], ["${name}", "unsupported-variable"],
			["${1:$2}", "nested-placeholder"], ["$0+$0", "multiple-exits"],
			["$1$2", "overlapping-stops"], ["${1:x", "invalid-placeholder"],
		] as const) {
			const catalog = new LatexCatalog(draft("# Example\n\\dv = " + body + "\ninvalid"));
			assert.deepEqual(catalog.issue, { field: "commands", line: 2, code });
			for (const locale of locales) {
				const s = getMessages(locale).settings;
				assert.match(ruleMessage(s, code), /^[^\n]+$/);
				if (code !== "invalid-placeholder") assert.notEqual(ruleMessage(s, code), s.inputPlaceholder);
				assert.notEqual(ruleMessage(s, "repeated-index"), s.inputPlaceholder);
			}
		}
		assert.ok(new LatexCatalog(draft("\\dv = \\${name} + $1 + $1")).valid);
	});

	test("help examples create a command, bind short codes and disable one without removing its target", () => {
		for (const locale of locales) {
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
});
