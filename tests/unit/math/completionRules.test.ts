import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { detectMathContext } from "../../../src/math/mathParser.ts";
import { matchCompletionTrigger } from "../../../src/math/completionRules.ts";

describe("Completion triggers", () => {
	test("matches command and environment completion triggers", () => {
		const docCmd = "Value $\\fr";
		const ctxCmd = detectMathContext(docCmd, docCmd.length)!;
		const trigCmd = matchCompletionTrigger(docCmd, docCmd.length, ctxCmd);
		assert.deepEqual(trigCmd, {
			mode: "command",
			query: "fr",
			replaceFrom: 7,
			replaceTo: 10,
		});

		const docEnv = "$$\\begin{cas}$$";
		const cursorEnv = docEnv.indexOf("cas") + 3;
		const ctxEnv = detectMathContext(docEnv, cursorEnv)!;
		const trigEnv = matchCompletionTrigger(docEnv, cursorEnv, ctxEnv);
		assert.deepEqual(trigEnv, {
			mode: "env",
			query: "cas",
			replaceFrom: 2,
			replaceTo: 13,
		});
	});

	test("ignores escaped LaTeX line breaks `\\\\` but triggers on `\\\\\\al`", () => {
		const docBreak = "$$a \\\\$$";
		const cursorBreak = docBreak.indexOf("\\\\") + 2;
		const ctxBreak = detectMathContext(docBreak, cursorBreak)!;
		assert.equal(matchCompletionTrigger(docBreak, cursorBreak, ctxBreak), null);

		const docNext = "$$a \\\\\\al$$";
		const cursorNext = docNext.indexOf("al") + 2;
		const ctxNext = detectMathContext(docNext, cursorNext)!;
		assert.deepEqual(matchCompletionTrigger(docNext, cursorNext, ctxNext), {
			mode: "command",
			query: "al",
			replaceFrom: docNext.indexOf("\\al"),
			replaceTo: cursorNext,
		});
	});
});
