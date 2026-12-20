import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { LatexCatalog } from "../../../src/catalog/latexCatalog.ts";
import { literalRule } from "../../../src/catalog/custom/rules.ts";
import { draft } from "../../fixtures/catalog.ts";

describe("Command and shortcut drafts", () => {
	test("personal short codes rebind, disable and restore individual targets and hints", () => {
		const catalog = new LatexCatalog(draft("dv = D\nfrac = F", "qq = frac\nff = \\dfrac\nzz = dv\nsq = -\nqqq = custom:frac"));
		assert.ok(catalog.valid);
		for (const [key, id] of Object.entries({ qq: "frac", fr: "frac", ff: "dfrac", zz: "custom:dv", qqq: "custom:frac" })) {
			const entry = catalog.quickEntry(key)!;
			assert.equal(entry.id, id);
			assert.ok(catalog.shortcutsFor(entry).includes(key));
			assert.equal(catalog.search("command", key)[0]?.id, id);
		}
		assert.equal(catalog.quickEntry("sq"), undefined);
		assert.equal(catalog.quickEntry("frac")?.insert, "F");
		assert.deepEqual(catalog.shortcutsFor(catalog.quickEntry("fr")!), ["fr", "qq"]);
		catalog.reload(draft());
		assert.equal(catalog.quickEntry("ff")?.id, "frac");
		assert.equal(catalog.quickEntry("sq")?.id, "sqrt");
		assert.equal(catalog.quickEntry("qq"), undefined);
	});

	test("block-only bindings never insert a different definition inline", () => {
		const catalog = new LatexCatalog(draft('steps = """\nx\ny\n"""', "ff = steps"));
		assert.ok(catalog.valid);
		assert.equal(catalog.quickEntry("ff", true), undefined);
		assert.equal(catalog.quickEntry("ff")?.insert, "x\ny");
		assert.deepEqual(catalog.shortcutsFor(catalog.quickEntry("fr")!, true), ["fr"]);
	});

	test("the first invalid rule identifies its section and physical line", () => {
		const catalog = new LatexCatalog(draft("# note\nbad =\nother =", "xx = missing"));
		assert.deepEqual(catalog.issue, { field: "commands", line: 2, code: "invalid" });
		catalog.reload(draft("dv = D", "# comment\nqq = frac\n\nqq = sqrt\nff = missing"));
		assert.deepEqual(catalog.issue, { field: "shortcuts", line: 4, code: "conflict" });
		for (const [rule, code] of [
			["bmat2x3 = dv", "conflict"], ["ff = qq", "unknown"], ["dv = sqrt", "conflict"],
			["sin = sqrt", "conflict"], ["xx =", "invalid"],
		] as const) {
			catalog.reload(draft("dv = D", rule));
			assert.deepEqual(catalog.issue, { field: "shortcuts", line: 1, code });
		}
		for (const raw of ["x =", "x = $0$0", "bmat2x3 = X", "foo = a\nfoo = b"]) {
			assert.equal(new LatexCatalog(draft(raw)).valid, false);
		}
	});

	test("separate body field preserves literal whitespace, bars and assignment lines", () => {
		for (const text of [" \\mathrm{d} ", "a | b", "|x|", "   a\nx = b\n  ", "\nA\n", '"""x"""']) {
			const line = literalRule("\\dv", text)!;
			const catalog = new LatexCatalog(line);
			assert.equal(catalog.quickEntry("dv")?.insert, text);
			assert.equal(catalog.quickEntry("dv", true)?.insert, text.includes("\n") ? undefined : text);
		}
		assert.equal(literalRule("a=b", "x"), null);
		assert.equal(literalRule("x", 'a\n"""\nb'), null);
	});

	test("intentional overrides and menu-only commands need no diagnostic", () => {
		const catalog = new LatexCatalog(draft("# commands\nfrac = F\nfrac{}{} = G\nalpha = A\n中文 = H"));
		assert.equal(catalog.issue, undefined);
		assert.equal(catalog.quickEntry("ff")?.insert, "G");
		assert.equal(catalog.quickEntry("frac")?.insert, "F");
		assert.equal(catalog.quickEntry("@a")?.insert, "A");
		assert.equal(catalog.search("command", "中文")[0]?.insert, "H");
	});

	test("rule previews distinguish exact labels, variants, short codes and missing commands", () => {
		const catalog = new LatexCatalog(draft("\\frac = F\n\\dv = ${name}", "qq = frac\nff = -"));
		assert.equal(catalog.previewEntry("\\dv"), undefined);
		assert.equal(catalog.previewEntry("\\"), undefined);
		assert.equal(catalog.previewEntry("ff"), undefined);
		assert.equal(catalog.previewEntry("\\frac")?.insert, "F");
		assert.equal(catalog.previewEntry("\\frac{}{}")?.id, "frac");
		assert.equal(catalog.previewEntry("qq")?.id, "frac");
		assert.equal(new LatexCatalog().previewEntry("\\frac")?.id, "frac");
	});
});
