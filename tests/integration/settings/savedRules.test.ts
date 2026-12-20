import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { LatexCatalog } from "../../../src/catalog/latexCatalog.ts";
import { DEFAULT_SETTINGS, EXAMPLE_COMMANDS, readSettings } from "../../../src/settings/settings.ts";
import { initialCatalog } from "../../../src/settings/settingsWriter.ts";
import { draft } from "../../fixtures/catalog.ts";

describe("Saved command definitions", () => {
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
		// @ts-expect-error Corrupt persisted data can violate the settings schema.
		assert.throws(() => readSettings({ customCommands: null }));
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
});
