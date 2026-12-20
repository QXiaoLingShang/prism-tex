import { describe, expect, test } from "vitest";
import { BUILTIN_SYMBOL_ENTRIES } from "../../src/catalog/builtin/symbols.ts";
import { BUILTIN_LATEX_ENTRIES } from "../../src/catalog/latexCatalog.ts";
import { LATEX_CATEGORIES } from "../../src/catalog/types.ts";

describe("Symbol catalog", () => {
	test("every symbol has a unique catalog ID, a supported category and a usable preview", () => {
		const ids = BUILTIN_LATEX_ENTRIES.map(entry => entry.id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(BUILTIN_SYMBOL_ENTRIES.length).toBeGreaterThan(0);
		for (const symbol of BUILTIN_SYMBOL_ENTRIES) {
			expect(ids, symbol.label).toContain(symbol.id);
			expect(LATEX_CATEGORIES, symbol.id).toContain(symbol.category);
			expect(symbol.preview.trim(), symbol.id).not.toBe("");
			expect(symbol.label, symbol.id).toMatch(/^\\/);
		}
	});

	test("case-sensitive arrows keep distinct TeX spellings", () => {
		for (const id of ["Rightarrow", "rightarrow", "Leftarrow", "leftarrow"]) {
			expect(BUILTIN_SYMBOL_ENTRIES.find(symbol => symbol.id === id)?.insert).toBe("\\" + id + "$0");
		}
	});
});
