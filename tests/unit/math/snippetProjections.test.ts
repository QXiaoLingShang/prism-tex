import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { parseSnippetTemplate } from "../../../src/math/snippetParser.ts";

describe("Snippet projections", () => {
	test("braced stops, TeX defaults, escapes and emoji agree across every projection", () => {
		const source = "𝛼 ${2} ${1:\\frac{a}{b}} + \\$10 + \\\\$3${0}";
		const parsed = parseSnippetTemplate(source);
		assert.equal(parsed.text, "𝛼  \\frac{a}{b} + \\$10 + \\\\");
		assert.equal(parsed.display, "𝛼 □ [\\frac{a}{b}] + \\$10 + \\\\□");
		assert.equal(parsed.preview, "𝛼 x \\frac{a}{b} + \\$10 + \\\\x");
		assert.deepEqual(parsed.stops.map(s => s.tabIndex), [1, 2, 3, 0]);
		assert.equal(parsed.stops[1]?.from, 3);
		assert.equal(parseSnippetTemplate("${1:\\{a\\}}$0").text, "\\{a\\}");
		assert.equal(parseSnippetTemplate("a\r\n$1$0").stops[0]?.from, 2);
	});
});
