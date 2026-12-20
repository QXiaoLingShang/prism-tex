import { MathRenderer } from "../../../src/ui/mathRenderer.ts";
import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { loadMathJax } from "../../support/obsidian.mock.ts";

describe("MathJax loader", () => {
	test("a failed MathJax load is shared, retryable and cached after success", async () => {
		const renderer = new MathRenderer();
		let attempts = 0;
		loadMathJax.mockImplementation(async () => {
			if (++attempts === 1) throw new Error("offline");
		});
		assert.deepEqual(await Promise.all([renderer.ensureReady(), renderer.ensureReady()]), [false, false]);
		assert.equal(attempts, 1);
		assert.equal(renderer.isReady(), false);
		assert.equal(await renderer.ensureReady(), true);
		assert.equal(await renderer.ensureReady(), true);
		assert.equal(attempts, 2);
		assert.equal(renderer.isReady(), true);
	});
});
