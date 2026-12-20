import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { BUILTIN_LATEX_ENTRIES, LatexCatalog } from "../../../../src/catalog/latexCatalog.ts";
import { prepareCompletion } from "../../../../src/catalog/completionPlan.ts";
import { input } from "../../../support/editor.helper.ts";

describe("Built-in expansions", () => {
	test("every direct built-in resolves to its own menu entry and supports both entry points", () => {
		const catalog = new LatexCatalog();
		const spellings = new Set<string>();
		for (const entry of BUILTIN_LATEX_ENTRIES) {
			const key = entry.quickName ?? entry.id;
			if (entry.mode !== "command" || !key) continue;
			assert.ok(!spellings.has(key), key);
			spellings.add(key);
			assert.equal(catalog.quickEntry(key)?.id, entry.id);
			assert.equal(catalog.search("command", key, 1)[0]?.id, entry.id, key);
			const expected = prepareCompletion(entry, true, "")!;
			for (const trigger of [key, "\\" + key]) {
				const e = input("");
				e.type(trigger);
				assert.ok(e.tab() || expected.text === trigger, trigger);
				assert.equal(e.view.state.sliceDoc(), "$" + expected.text + "$", trigger);
				assert.equal(e.view.state.selection.main.from, 1 + expected.stops[0]!.from, trigger);
			}
		}
	});

	test("spacing separates following letters and new functions reuse existing arguments", () => {
		for (const key of ["quad", "qquad"]) {
			const e = input("");
			e.type(key);
			assert.ok(e.tab());
			e.type("x");
			assert.equal(e.text(), "$\\" + key + " x¦$");
		}
		for (const [key, args] of [["boxed", "{x}"], ["mathfrak", "{g}"], ["operatorname", "{rank}"], ["sinh", "(a)"], ["limsup", "_{n}"]] as const) {
			const e = input("", "$¦" + args + "$");
			e.type(key);
			assert.ok(e.tab());
			assert.equal(e.text(), "$\\" + key + "¦" + args + "$");
		}
	});
});
