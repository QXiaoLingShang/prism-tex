import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { LatexCatalog } from "../../../src/catalog/latexCatalog.ts";

describe("Custom template parsing", () => {
	test("description separators leave absolute values, norms and conditional probability intact", () => {
		for (const body of ["|$1|", "\\left|$1\\right|", "\\|$1\\|", "P(A|B)", "P(A | B)", "\\{a|b\\}", "a=b", "${1:|x|}"]) {
			const catalog = new LatexCatalog("demo = " + body + "$0 | note | details");
			assert.equal(catalog.quickEntry("demo")?.insert, body + "$0");
			assert.equal(catalog.quickEntry("demo")?.description, "note | details");
		}
		assert.equal(new LatexCatalog("demo=x|y").quickEntry("demo")?.insert, "x|y");
		assert.equal(new LatexCatalog("demo=x | note").quickEntry("demo")?.description, "note");
	});

	test("invalid templates do not install broken targets or partially strip placeholder syntax", () => {
		for (const body of ["${1:\\frac{a}{b}", "${1:foo ${2:x}}", "${1|x,y|}", "$0a$0", "$1$2$0", "($1)".repeat(1025), '"""\na\nb']) {
			const catalog = new LatexCatalog("demo = OK\ndemo = " + body);
			assert.equal(catalog.quickEntry("demo")?.insert, "OK");
			assert.equal(catalog.issue?.line, 2);
		}
		const bad = new LatexCatalog("demo = \\begin{aligned}\nx &= $1\n\\safe = OK");
		assert.equal(bad.quickEntry("demo"), undefined);
		assert.equal(bad.quickEntry("safe")?.insert, "OK");
	});

	test("a TeX assignment inside a complete environment is never parsed as a separate rule", () => {
		const catalog = new LatexCatalog("demo = \\begin{aligned}\n\\alpha = P(A | B) \\\\\n\\beta = $1\n\\end{aligned}$0 | example");
		assert.equal(catalog.quickEntry("alpha")?.insert, "\\alpha$0");
		assert.ok(catalog.quickEntry("demo")?.insert.includes("\\alpha = P(A | B)"));
		assert.equal(catalog.quickEntry("demo")?.description, "example");
		const compact = new LatexCatalog("foo = \\begin{matrix} x | y \\end{matrix}$0 | test  ");
		assert.equal(compact.quickEntry("foo")?.insert, "\\begin{matrix} x | y \\end{matrix}$0");
	});

	test("incomplete blocks cannot swallow the following explicit rule", () => {
		for (const start of ['"""', "\\begin{aligned}", "\\begin{aligned}\n\\end{cases}"]) {
			const catalog = new LatexCatalog("broken = " + start + "\nx &= $1\n\\safe = OK");
			assert.equal(catalog.quickEntry("safe")?.insert, "OK");
			assert.equal(catalog.quickEntry("broken"), undefined);
			assert.equal(catalog.issue?.line, 1);
		}
	});
});
