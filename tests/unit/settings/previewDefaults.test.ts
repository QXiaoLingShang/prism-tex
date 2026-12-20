import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS } from "../../../src/settings/settings.ts";

describe("Preview defaults", () => {
	test("active preview protection remains opt-in", () => {
		assert.equal(DEFAULT_SETTINGS.avoidMathBlocks, false);
	});
});
