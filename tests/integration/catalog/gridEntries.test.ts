import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { LatexCatalog } from "../../../src/catalog/latexCatalog.ts";
import { gridCompletion, insertionTemplate } from "../../../src/catalog/gridEntries.ts";
import { parseGridQuery } from "../../../src/math/environments.ts";
import { detectMathContext } from "../../../src/math/mathParser.ts";
import { matchCompletionTrigger } from "../../../src/math/completionRules.ts";
import { parseSnippetTemplate } from "../../../src/math/snippetParser.ts";

describe("Environment triggers", () => {
	test("dimension triggers survive digits and preserve the selected matrix delimiters", () => {
		const cat = new LatexCatalog();
		for (const [query, name, count] of [
			["bmat2x3", "bmatrix", 6], ["pmat3", "pmatrix", 9], ["mat4x1", "matrix", 4],
			["Bmat1*4", "Bmatrix", 4], ["Vmat3X2", "Vmatrix", 6], ["vmatrix3x4", "vmatrix", 12],
			["cases3", "cases", 6], ["align4", "aligned", 8], ["array2x3", "array", 6],
		] as const) {
			const doc = "$$\\" + query + "$$";
			const pos = doc.length - 2;
			const match = matchCompletionTrigger(doc, pos, detectMathContext(doc, pos)!)!;
			assert.equal(match.query, query);
			const item = cat.search(match.mode, match.query)[0]!;
			assert.ok(item.insert.startsWith("\\begin{" + name + "}"));
			assert.ok(item.preview.includes("\\square"));
			const parsed = parseSnippetTemplate(item.insert);
			assert.equal(parsed.stops.length, count + 1);
			assert.equal(parsed.stops.at(-1)?.tabIndex, 0);
			assert.equal(parsed.stops[count - 1]?.tabIndex, count);
			assert.ok(!insertionTemplate(item, true).includes("\n"));
		}
	});

	test("environment mode replaces the closing brace and supports column specs", () => {
		const doc = "$\\begin{array3x4}$";
		const pos = doc.indexOf("}");
		const trigger = matchCompletionTrigger(doc, pos, detectMathContext(doc, pos)!)!;
		assert.equal(trigger.mode, "env");
		assert.equal(trigger.replaceTo, pos + 1);
		const item = new LatexCatalog().search("env", trigger.query)[0]!;
		assert.ok(item.insert.startsWith("\\begin{array}{cccc}"));
	});

	test("identity matrices contain real coefficients, with only the final stop", () => {
		const item = gridCompletion("eye2", "command")!;
		assert.equal(item.insert, "\\begin{pmatrix}\n\t1 & 0 \\\\\n\t0 & 1\n\\end{pmatrix}$0");
		assert.equal(parseSnippetTemplate(item.insert).stops.length, 1);
	});

	test("invalid and oversized queries cannot expand or hijack normal commands", () => {
		for (const query of ["mat0", "mat01", "mat4x", "mat3x0", "pmat99", "cases2x4", "eye2x3", "frac2", "toString2"]) {
			assert.equal(parseGridQuery(query), null);
		}
		for (const input of ["\\frac2", "\\\\mat2", "\\bmat3x0"]) {
			const doc = "$" + input + "$";
			const head = doc.length - 1;
			assert.equal(matchCompletionTrigger(doc, head, detectMathContext(doc, head)!), null);
		}
		const large = gridCompletion("bmat12x10", "command")!;
		assert.equal(parseSnippetTemplate(large.insert).stops.length, 121);
		assert.ok(large.preview.includes("\\ddots"));
		assert.ok(!large.insert.includes("\\ddots"));
	});

	test("matrix suggestions include rectangular sizes without replacing the default", () => {
		const catalog = new LatexCatalog();
		for (const mode of ["command", "env"] as const) {
			const entries = catalog.search(mode, "bmat");
			assert.ok(entries[0]?.insert.startsWith("\\begin{bmatrix}"));
			assert.equal(entries[1]?.id, "grid-bmat2x3");
			assert.equal(entries[2]?.id, "grid-bmat3x3");
			assert.ok(entries.some(entry => entry.id === "grid-bmat3x4"));
		}
		assert.equal(catalog.search("command", "mat")[0]?.id, "grid-mat2x2");
		assert.equal(catalog.search("command", "Bmat")[0]?.id, "grid-Bmat2x2");
		assert.equal(catalog.search("command", "cases")[1]?.id, "grid-cases3");
		assert.equal(catalog.search("command", "bmat3x7").length, 1);
		assert.equal(catalog.search("command", "eye", 2).length, 2);
	});

	test("a pending column count offers valid sizes and preserves the closing brace", () => {
		for (const query of ["bmat3x", "pmat4X", "array2*", "mat1024x"]) {
			const doc = "$\\begin{" + query + "}$";
			const head = doc.indexOf("}");
			const match = matchCompletionTrigger(doc, head, detectMathContext(doc, head)!)!;
			assert.equal(match.query, query);
			assert.equal(match.replaceTo, head + 1);
			const entries = new LatexCatalog().search(match.mode, match.query);
			assert.equal(entries.length, query === "mat1024x" ? 1 : 5);
			assert.equal(entries[0]?.label, query + "1");
		}
		for (const input of ["\\cases3x", "\\eye3x", "\\mat0x", "\\mat1025x", "\\\\mat3x"]) {
			const doc = "$" + input + "$";
			const head = doc.length - 1;
			assert.equal(matchCompletionTrigger(doc, head, detectMathContext(doc, head)!), null);
		}
	});
});
