import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { commandAtLine } from "../../../../src/catalog/custom/rules.ts";

describe("Multiline rule lookup", () => {
	test("preview follows the enclosing rule across multiline assignments", () => {
		const raw = [
			'\\pair = """', "a = b", "c = d", '"""', "# separator",
			"\\eq = \\begin{aligned}", "\\alpha = 2", "\\end{aligned}", "\\R = R",
		].join("\n");
		assert.deepEqual(Array.from({ length: 9 }, (_, i) => commandAtLine(raw, i + 1)),
			["pair", "pair", "pair", "pair", undefined, "eq", "eq", "eq", "R"]);
	});
});
