import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { LatexCatalog } from "../../../../src/catalog/latexCatalog.ts";
import { vscodeSuggestField } from "../../../../src/editor/completion/suggestState.ts";
import { input } from "../../../support/editor.helper.ts";

describe("Multiline completion", () => {
	test("a pasted environment is one block-only rule even with assignments, comments and nested groups", () => {
		const body = "\\begin{aligned}\n  x &= $1 \\\\ % \\end{aligned}\n  y &= \\begin{matrix}$2\\end{matrix}\n\\end{aligned}$0";
		const raw = ("demo = " + body + " | rows\nnext = Y").replace(/\n/g, "\r\n");
		const catalog = new LatexCatalog(raw);
		assert.equal(catalog.quickEntry("demo")?.insert, body);
		assert.equal(catalog.quickEntry("demo")?.description, "rows");
		assert.equal(catalog.quickEntry("next")?.insert, "Y");
		assert.equal(catalog.issue, undefined);
		assert.equal(catalog.search("command", "", 500).filter(e => e.category === "custom").length, 2);
		const inline = input(raw);
		inline.type("demo");
		assert.equal(inline.tab(), false);
		assert.equal(inline.text(), "$demo¦$");
		const menu = input(raw);
		menu.type("\\demo");
		assert.ok(!menu.view.state.field(vscodeSuggestField).items.some(item => item.entry.label === "\\demo"));
		for (const trigger of ["demo", "\\demo"]) {
			const block = input(raw, "$$\n¦\n$$");
			block.type(trigger);
			assert.ok(block.tab());
			assert.equal(block.text(), "$$\n" + body.replace("$1", "¦").replace("$2", "").replace("$0", "") + "\n$$");
		}
	});

	test("multiline rules continue Markdown indentation without shifting reordered fields", () => {
		for (const prefix of ["  ", "> ", "> > ", "  > \t"]) {
			for (const key of ["demo", "\\demo"]) {
				const e = input('demo = """\n$2\n  $1\n$0\n"""', prefix + "$$\n" + prefix + "¦\n" + prefix + "$$");
				e.type(key);
				assert.ok(e.tab());
				e.type("a");
				assert.ok(e.tab());
				e.type("b");
				assert.ok(e.tab());
				assert.equal(e.text(), prefix + ["$$", "b", "  a", "¦", "$$"].join("\n" + prefix));
			}
		}
	});

	test("explicit blocks preserve literal pipes and whitespace without shadowing inline bindings", () => {
		const e = input('ff = """ | raw\n  $1 | $2  \n\n  x = y$0  \n"""', "$$\n¦\n$$");
		e.type("ff");
		assert.ok(e.tab());
		assert.equal(e.text(), "$$\n  ¦ |   \n\n  x = y  \n$$");
		assert.equal(e.catalog.quickEntry("ff", true)?.id, "frac");
		assert.deepEqual(e.catalog.shortcutsFor(e.catalog.quickEntry("fr")!, true), ["ff", "fr"]);
		assert.deepEqual(e.catalog.shortcutsFor(e.catalog.quickEntry("fr")!), ["fr"]);
	});
});
