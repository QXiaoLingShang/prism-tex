import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { LatexCatalog } from "../../../src/catalog/latexCatalog.ts";
import { detectMathContext } from "../../../src/math/mathParser.ts";
import { matchBareToken } from "../../../src/math/completionRules.ts";

const catalog = new LatexCatalog();

function expand(input: string) {
	const cursor = input.indexOf("|");
	const doc = input.replace("|", "");
	const math = detectMathContext(doc, cursor);
	const token = math && matchBareToken(doc, cursor, math.contentFrom);
	return token && catalog.quickEntry(token.query)?.id;
}

describe("Bare token expansion", () => {
	test("shortcuts and full commands use the existing templates in math", () => {
		for (const [query, id] of Object.entries({
			ff: "frac", fr: "frac", sq: "sqrt", df: "dfrac", bb: "mathbb", oo: "infty",
			"@t": "theta", alpha: "alpha", sum: "sum", sin: "sin", Gamma: "Gamma",
			bmat2x3: "grid-bmat2x3", bmat: "begin-bmatrix", cases: "begin-cases",
		})) {
			assert.equal(expand("$x+" + query + "|$"), id, query);
			assert.equal(catalog.search("command", query)[0]?.id, id);
		}
		assert.equal(expand("$$\n\\frac{sq|}{}\n$$"), "sqrt");
		assert.equal(expand("$\\text{a}+ff|$"), "frac");
		assert.equal(expand("$x_{ff|}$"), "frac");
	});

	test("Tab never expands a partial name, literal text, escaped command or code", () => {
		for (const input of [
			"ff|", "indented ff|", "$xalpha|$", "$2ff|$", "$ff|t$", "$\\ff|$", "$\\alpha|$",
			"$\\text{test {ff|}}$", "$\\operatorname{sin|}$", "$\\begin{matrix|}$", "$% ff|$",
			"$\\end{cases|}$", "$a@a|$", "$begin|$", "$fra|$", "$sqrr|$", "$bmat0|$", "$bmat2x|$",
			"\u0060$ff|$\u0060", "~~~\n$ff|$\n~~~",
		]) {
			assert.ok(!expand(input), input);
		}
	});

	test("exact spelling beats shortcuts, prior usage and case-insensitive matches", () => {
		const custom = new LatexCatalog("\\ff = \\mathbb{F}$0 | Field");
		assert.equal(custom.quickEntry("ff")?.preview, "\\mathbb{F}");
		for (let i = 0; i < 8; i++) {
			custom.recordUsage("gamma", "command", "gamma");
		}
		const items = custom.searchWithMatches("command", "Gamma");
		assert.equal(items[custom.pickPreselectedIndex(items, "command", "Gamma")]?.entry.id, "Gamma");
		assert.equal(custom.quickEntry("gamma")?.id, "gamma");
	});

	test("short code scanning resets between edits and skips escaped delimiters and comments", () => {
		for (let pass = 0; pass < 2; pass++) {
			assert.equal(expand("$\\text{value \\} ff|}$"), null);
			assert.equal(expand("$\\text{value \\}}+ff|$"), "frac");
			assert.equal(expand("$x+\\%+sq|$"), "sqrt");
			assert.equal(expand("$$\nx % \\text{\n+ff|\n$$"), "frac");
		}
	});

	test("metadata arguments stay literal while their math siblings still accept short codes", () => {
		for (const name of ["href", "tag", "tag*", "eqref", "class", "cssId", "style", "color"]) {
			assert.equal(expand("$\\" + name + "{ff|}{x}$"), null);
			assert.equal(expand("$\\" + name + "{id}{ff|}$"), "frac");
		}
	});
});
