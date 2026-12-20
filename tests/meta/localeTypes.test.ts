import { execFileSync } from "node:child_process";
import { describe, expect, test } from "vitest";

describe("Translation declarations", () => {
	test("compatibility types follow the English UI", () => {
		expect(() => execFileSync(process.execPath, ["scripts/locale-types.mjs", "--check"])).not.toThrow();
	});
});
