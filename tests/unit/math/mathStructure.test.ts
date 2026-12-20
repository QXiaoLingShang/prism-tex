import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { scanMathStructure } from "../../../src/math/mathStructure.ts";

function pairs(source: string) {
	return [...new Set(scanMathStructure(source).pairs.values())].map(({ open, close }) =>
		[source.slice(open.from, open.to), source.slice(close.from, close.to)]);
}

describe("Math structure", () => {
	test("nested TeX groups, scalable delimiters and environments keep source offsets", () => {
		const source = "🍎\\begin{align*}\n\\left.\\frac{(x)}{[y]}\\right|\\end{align*}";
		assert.deepEqual(pairs(source), [
			["(", ")"], ["{", "}"], ["[", "]"], ["{", "}"],
			["\\left.", "\\right|"], ["\\begin{align*}", "\\end{align*}"],
		]);
		const { pairs: index, environments } = scanMathStructure(source);
		assert.equal(index.get(2), index.get(source.length - 1));
		assert.equal(index.get(2)?.open.from, 2);
		assert.deepEqual(environments.map(tag => tag.name), ["align*", "align*"]);
	});

	test("comments, escaped percent signs, row breaks and command boundaries", () => {
		const source = "\\% \\{x\\} % [ \\end{fake}\n\\\\(x) \\langle y\\rangle \\leftarrow (z)";
		assert.deepEqual(pairs(source), [["\\{", "\\}"], ["(", ")"], ["\\langle", "\\rangle"], ["(", ")"]]);
		assert.deepEqual(scanMathStructure(source).environments, []);
		assert.deepEqual(pairs("\\left\\langle x \\right\\rangle"), [["\\left\\langle", "\\right\\rangle"]]);
	});

	test("literal punctuation cannot displace group, environment or scalable boundaries", () => {
		const source = "\\frac{(x}{y)}";
		const { pairs: index } = scanMathStructure(source);
		assert.equal(index.get(5)?.close.from, 8);
		assert.equal(index.get(9)?.close.from, 12);
		assert.equal(index.get(6), undefined);
		assert.deepEqual(pairs("\\text{a (b}"), [["{", "}"]]);
		assert.deepEqual(pairs("\\begin{matrix}x)&y\\end{matrix}"), [["\\begin{matrix}", "\\end{matrix}"]]);
		assert.deepEqual(pairs("\\left. x) \\right|"), [["\\left.", "\\right|"]]);
		assert.deepEqual(pairs("\\verb+\\begin{a}%}+ (x)"), [["(", ")"]]);
		assert.equal(scanMathStructure("\\verb+\\end{matrix}+ x}").issue?.kind, "extraBrace");
	});

	test("unfinished or mismatched tokens do not invent partners", () => {
		for (const source of ["\\begin{a}x\\end{b}", "\\left(", "([)]", "(a,b]", "\\langlex\\rangle", "x}"]) {
			assert.deepEqual(pairs(source), [], source);
		}
	});

	test("report only the first conflicting closer, independently of visual pairing", () => {
		for (const [marked, kind, close] of [
			["🍎\\text{a (b}¦}\\end{x}", "extraBrace", "}"],
			["\\begin{a}\\end{a}¦\\end {a}}", "extraEnd", "\\end {a}"],
			["\\begin{align*}\n(a,b]¦\\end{align}}", "mismatch", "\\end{align}"],
			["\\begin{a}\\begin{b}¦\\end{a}\\end{b}", "nesting", "\\end{a}"],
		] as const) {
			const source = marked.replace("¦", "");
			const { issue } = scanMathStructure(source);
			assert.ok(issue);
			assert.equal(issue.kind, kind);
			assert.equal(source.slice(issue.close.from, issue.close.to), close);
			assert.equal(issue.close.from, marked.indexOf("¦"));
			if ("open" in issue) assert.equal(issue.open.name, kind === "nesting" ? "b" : "align*");
		}
	});

	test("record the innermost unmatched group or environment separately from conflicting closers", () => {
		for (const [source, expected] of [
			["\\begin{aligned}\nx &= \\frac{a}{b", "{"],
			["{\\begin{align*}\nx &= y", "\\begin{align*}"],
			["\\begin{matrix} x & \\{ % \\end{matrix}\n y", "\\begin{matrix}"],
			["\\frac{{x}}{b} + \\text{\\begin{example}}", ""],
			["\\begin{matrix} \\end{cases} {", ""],
			["\\newcommand{\\z}{x} \\begin{matrix}", ""],
			["\\begin{matrix}\\verb|\\end{matrix}", ""],
			["\\begin{matrix} x \\end{", ""],
		] as const) {
			const { unclosed } = scanMathStructure(source);
			assert.equal(unclosed ? source.slice(unclosed.from, unclosed.to) : "", expected, source);
		}
	});

	test("unfinished, ambiguous and visually asymmetric structures have no conflicting closer", () => {
		for (const source of [
			"\\begin{matrix} x & y", "\\frac{a}{b", "\\frac{}{}", "\\left( x \\right]",
			"\\text{a (b}", "(a,b]", "\\{x\\}", "\\left\\{x\\right.", "\\langle x",
			"\\begin{matrix}a&b\\\\c\\end{matrix}", "\\begin{a}\\begin{a}\\end{a}\\end{a}",
			"\\begin{}x\\end{matrix}", "\\begin{a-1}\\end{a}", "\\verb|}|",
			"\\begin{align*}% } \\end{x}\n\\end{align*}", "\\begin{a}\\end{}\\end{b}",
		]) assert.equal(scanMathStructure(source).issue, null, source);
	});

	test("macro definitions defer ambiguous diagnostics and literal text supplies no environment", () => {
		for (const definition of ["\\def\\stopmat{\\end{matrix}}", "\\newcommand{\\stopmat}{\\end{matrix}}"]) {
			assert.equal(scanMathStructure(definition + "\\begin{matrix}x\\stopmat").issue, null);
		}
		const text = "\\text{example {a} \\begin{matrix}} \\begin{cases}x\\end{cases}";
		assert.deepEqual(scanMathStructure(text).environments.map(tag => tag.name), ["cases", "cases"]);
		assert.equal(scanMathStructure("\\text{\\end{matrix}} x}").issue?.kind, "extraBrace");
		assert.equal(scanMathStructure("% \\def\\x{a}\nx}").issue?.kind, "extraBrace");
	});
});
