import assert from "node:assert/strict";
import test from "node:test";
import { LatexCatalog, parseCustomCommands } from "../src/data/latexCatalog.ts";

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
	const parsed = parseCustomCommands(custom);
	assert.equal(parsed.length, 2);

	const catalog = new LatexCatalog(custom);
	const results = catalog.search("command", "myop", 5);
	assert.equal(results[0]?.label, "\\myop");
	assert.equal(results[0]?.category, "自定义");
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