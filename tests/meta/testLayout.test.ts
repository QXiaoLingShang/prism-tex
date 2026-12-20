import { readdirSync } from "node:fs";
import { describe, expect, test } from "vitest";

describe("Test discovery", () => {
	test("suites, helpers, mocks and fixtures stay in their own directories", () => {
		const files = readdirSync("tests", { recursive: true, encoding: "utf8" })
			.map(file => file.replace(/\\/g, "/"))
			.filter(file => file.endsWith(".ts"));
		for (const file of files) {
			if (file.endsWith(".test.ts")) {
				expect(file).toMatch(/^(unit|integration|contracts|meta)\//);
			} else if (!file.startsWith("fixtures/")) {
				expect(file).toMatch(/^support\/.+\.(helper|mock)\.ts$/);
			}
		}
		for (const layer of ["unit", "integration", "contracts", "meta"]) {
			expect(files.some(file => file.startsWith(layer + "/") && file.endsWith(".test.ts")), layer).toBe(true);
		}
	});
});
