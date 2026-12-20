import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { detectMathContext } from "../../../src/math/mathParser.ts";

describe("Math context", () => {
	test("detects closed inline math when cursor is inside", () => {
		const doc = "Before $a + \\alpha$ after";
		const cursor = doc.indexOf("\\alpha") + 3;
		const ctx = detectMathContext(doc, cursor);
		assert.ok(ctx);
		assert.equal(ctx.type, "inline");
		assert.equal(ctx.closed, true);
		assert.equal(ctx.content, "a + \\alpha");
	});

	test("detects unclosed inline math while typing", () => {
		const doc = "Let $x + \\fr";
		const ctx = detectMathContext(doc, doc.length);
		assert.ok(ctx);
		assert.equal(ctx.type, "inline");
		assert.equal(ctx.closed, false);
		assert.equal(ctx.content, "x + \\fr");
	});

	test("ignores currency values like $50 or $12.50", () => {
		const doc = "This costs $50 today";
		const ctx = detectMathContext(doc, doc.length);
		assert.equal(ctx, null);
	});

	test("detects unclosed math starting with number followed by variable or backslash", () => {
		const doc = "Let $2x + \\al";
		const ctx = detectMathContext(doc, doc.length);
		assert.ok(ctx);
		assert.equal(ctx.type, "inline");
		assert.equal(ctx.content, "2x + \\al");
	});

	test("ignores escaped dollar signs", () => {
		const doc = "Price \\$10 and \\$20";
		const ctx = detectMathContext(doc, doc.indexOf("20"));
		assert.equal(ctx, null);
	});

	test("ignores inline code and fenced code blocks", () => {
		const inlineCode = "Code `$a + b$` here";
		assert.equal(detectMathContext(inlineCode, inlineCode.indexOf("a + b") + 2), null);

		const fenced = "```tex\n$\\alpha + \\beta$\n```";
		assert.equal(detectMathContext(fenced, fenced.indexOf("\\alpha") + 2), null);
	});

	test("detects multi-line display math blocks", () => {
		const doc = "$$\na + \\sum_{i=1}^n x_i\n$$";
		const cursor = doc.indexOf("\\sum") + 2;
		const ctx = detectMathContext(doc, cursor);
		assert.ok(ctx);
		assert.equal(ctx.type, "display");
		assert.equal(ctx.closed, true);
	});
});
