import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { convertZeroBased } from "../../../src/math/zeroBasedTemplate.ts";
import { parseSnippetTemplate } from "../../../src/math/snippetParser.ts";

function convert(body: string) {
	const result = convertZeroBased(body);
	if ("error" in result) assert.fail(result.error);
	return result;
}

describe("Zero-based conversion", () => {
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
});
