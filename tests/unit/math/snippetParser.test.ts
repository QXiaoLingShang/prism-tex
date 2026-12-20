import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { parseSnippetTemplate } from "../../../src/math/snippetParser.ts";

describe("Snippet parsing", () => {
	test("parses multi-placeholder fraction template in order", () => {
		const parsed = parseSnippetTemplate("\\frac{$1}{$2}$0");
		assert.equal(parsed.text, "\\frac{}{}");
		assert.deepEqual(parsed.stops, [
			{ tabIndex: 1, from: 6, to: 6 },
			{ tabIndex: 2, from: 8, to: 8 },
			{ tabIndex: 0, from: 9, to: 9 },
		]);
	});

	test("parses default placeholder values and preserves order", () => {
		const parsed = parseSnippetTemplate("\\begin{array}{${1:cc}}\n\t$2 & $3\n\\end{array}$0");
		assert.equal(parsed.text, "\\begin{array}{cc}\n\t & \n\\end{array}");
		assert.equal(parsed.stops[0]?.tabIndex, 1);
		assert.equal(parsed.text.slice(parsed.stops[0].from, parsed.stops[0].to), "cc");
		assert.equal(parsed.stops[parsed.stops.length - 1]?.tabIndex, 0);
	});

	test("suggestion labels show placeholder defaults and omit the final cursor stop", () => {
		assert.equal(parseSnippetTemplate("\\frac{${1:x}}{$2}$0").display, "\\frac{[x]}{□}");
	});
});
