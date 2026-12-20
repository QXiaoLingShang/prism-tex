import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { ensureMathJaxReady, isMathJaxReady } from "../../../src/ui/mathRenderer.ts";
import { loadMathJax } from "../../support/obsidian.mock.ts";

describe("MathJax loader", () => {
	test("a failed MathJax load is shared, retryable and cached after success", async () => {
		let attempts = 0;
		loadMathJax.mockImplementation(async () => {
			if (++attempts === 1) throw new Error("offline");
		});
		assert.deepEqual(await Promise.all([ensureMathJaxReady(), ensureMathJaxReady()]), [false, false]);
		assert.equal(attempts, 1);
		assert.equal(isMathJaxReady(), false);
		assert.equal(await ensureMathJaxReady(), true);
		assert.equal(await ensureMathJaxReady(), true);
		assert.equal(attempts, 2);
		assert.equal(isMathJaxReady(), true);
	});
});
