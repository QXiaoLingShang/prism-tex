import assert from "node:assert/strict";
import test from "node:test";
import { convertZeroBased } from "../src/math/zeroBasedTemplate.ts";
import { parseSnippetTemplate } from "../src/math/snippetParser.ts";
import { LatexCatalog } from "../src/catalog/latexCatalog.ts";
import { literalRule } from "../src/catalog/customRules.ts";
import { jumpToNextTabStop } from "../src/editor/navigation/tabStops.ts";
import { editor } from "./editor.ts";

function convert(body: string) {
	const result = convertZeroBased(body);
	if ("error" in result) assert.fail(result.error);
	return result;
}

test("conversion is explicit and produces native fields with a single exit", () => {
	const source = "\\frac{$0}{$1}$2";
	const { template, parsed } = convert(source);
	assert.equal(template, "\\frac{$1}{$2}$0");
	assert.equal(parsed.display, "\\frac{□}{□}");
	const original = new LatexCatalog("demo = " + source);
	assert.equal(original.quickEntry("demo")?.insert, source);
	assert.equal(parseSnippetTemplate(source).stops[0]?.from, 8);
	const e = editor("$$", 1);
	e.insert(template);
	for (const text of ["x", "y"]) {
		e.type(text);
		assert.ok(jumpToNextTabStop(e.view));
	}
	assert.equal(e.text(), "$\\frac{x}{y}|$");
});

test("convert only unescaped markers, preserving groups, whitespace, emoji and physical lines", () => {
	const { template, parsed } = convert("  𝛼 ${0:\\frac{a}{b}} + \\$5\r\n${1} + $10,${11}  ");
	assert.equal(template, "  𝛼 ${1:\\frac{a}{b}} + \\$5\n${2} + $11,${12}  ");
	assert.equal(parsed.text, "  𝛼 \\frac{a}{b} + \\$5\n + ,  ");
	assert.equal(new LatexCatalog(literalRule("test", template)!).quickEntry("test")?.insert, template);
	assert.equal(convert("\\\\$0 + $1").template, "\\\\$1 + $0");
});

test("only a terminal, empty highest index becomes the exit", () => {
	for (const [source, expected] of [
		["$0", "$0"], ["$0 + ${1}", "$1 + ${0}"], ["$0 + ${1:x}", "$1 + ${2:x}"],
		["$3 + $0", "$4 + $1"], ["$0 + {$1}", "$1 + {$2}"], ["x", "x"],
		["$0$1", "$1$0"], ["$0 x $10", "$1 x $0"],
	] as const) assert.equal(convert(source).template, expected);
});

test("reject ambiguous conversion without changing native independent repeated fields", () => {
	for (const [body, error] of [
		["$0+$0", "repeated-index"], ["${0:${1:x}}", "nested-placeholder"],
		["${0|x,y|}", "choice-placeholder"], ["${name}", "unsupported-variable"],
		["$9007199254740991", "invalid-placeholder"], ["$0$1$2", "overlapping-stops"],
	] as const) assert.deepEqual(convertZeroBased(body), { error });
	assert.deepEqual(parseSnippetTemplate("$1+$1$0").stops.map(s => s.tabIndex), [1, 1, 0]);
});

test("oversized conversions stop before collecting an unbounded number of fields", () => {
	const fields = Array.from({ length: 1026 }, (_, index) => "$" + index);
	assert.deepEqual(convertZeroBased(fields.join("+")), { error: "too-many-stops" });
});
