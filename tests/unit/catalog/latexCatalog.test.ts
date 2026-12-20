import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { LatexCatalog } from "../../../src/catalog/latexCatalog.ts";

describe("Catalog search", () => {
	test("ranks exact and prefix command matches first", () => {
		const catalog = new LatexCatalog();
		const results = catalog.search("command", "fr", 10);
		assert.ok(results.length > 0);
		assert.equal(results[0]?.id, "frac");
	});

	test("matches Chinese/English aliases and descriptions", () => {
		const catalog = new LatexCatalog();
		const results = catalog.search("command", "qiuhe", 10);
		assert.ok(results.some((r) => r.id === "sum"));
	});

	test("returns environment completions for env mode", () => {
		const catalog = new LatexCatalog();
		const results = catalog.search("env", "pmat", 5);
		assert.equal(results[0]?.label, "pmatrix");
	});

	test("parses and prioritizes custom commands", () => {
		const custom = "# comment\n\\R = \\mathbb{R}$0 | 实数集\n\\myop = \\operatorname{$1}$0 | 自定义算子";
		const catalog = new LatexCatalog(custom);
		assert.equal(catalog.search("command", "", 500).filter(e => e.category === "custom").length, 2);
		assert.equal(catalog.search("command", "R")[0]?.label, "\\R");
		const results = catalog.search("command", "myop", 5);
		assert.equal(results[0]?.label, "\\myop");
		assert.equal(results[0]?.category, "custom");
	});

	test("boosts frequently used commands on shared prefix", () => {
		const catalog = new LatexCatalog();
		const before = catalog.search("command", "v", 5);
		assert.equal(before[0]?.id, "vec");

		for (let i = 0; i < 6; i++) {
			catalog.recordUsage("varphi");
		}
		const after = catalog.search("command", "v", 5);
		assert.equal(after[0]?.id, "varphi");
	});

	test("returns character-level fuzzy match indices and remembers prefix selection", () => {
		const catalog = new LatexCatalog();
		const fuzzy = catalog.searchWithMatches("command", "ve", 10);
		const vecItem = fuzzy.find((r) => r.entry.id === "vec");
		assert.ok(vecItem);
		assert.deepEqual(vecItem.matchIndices, [1, 2]);

		// '\varphi' -> 'v' at 1, 'p' at 4 -> indices [1, 4]
		const vp = catalog.searchWithMatches("command", "vp", 10).find((r) => r.entry.id === "varphi");
		assert.ok(vp);
		assert.deepEqual(vp.matchIndices, [1, 4]);

		const list = catalog.searchWithMatches("command", "s", 15);
		const sqrtIdx = list.findIndex((r) => r.entry.id === "sqrt");
		assert.ok(sqrtIdx > 0);
		catalog.recordUsage("sqrt", "command", "s");
		const listAfter = catalog.searchWithMatches("command", "s", 15);
		const preselected = catalog.pickPreselectedIndex(listAfter, "command", "s");
		assert.equal(listAfter[preselected]?.entry.id, "sqrt");
	});

	test("indexes each entry once and searches replacement definitions after reload", () => {
		let indexed = 0;
		const catalog = new LatexCatalog("sample = X | OldName", undefined, entry => {
			indexed++;
			return entry.description ? [entry.description] : [];
		});
		assert.equal(indexed, 0);
		assert.equal(catalog.searchWithMatches("command", "oldname")[0]?.entry.insert, "X");
		const before = indexed;
		assert.ok(before > 0);
		assert.deepEqual(catalog.searchWithMatches("command", "OldName")[0]?.matchIndices, []);
		assert.equal(indexed, before);
		catalog.reload("sample = Y | NewName");
		assert.equal(catalog.search("command", "oldname").length, 0);
		assert.equal(catalog.search("command", "newname")[0]?.insert, "Y");
	});
});
