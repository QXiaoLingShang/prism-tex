import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { LatexCatalog } from "../../../../src/catalog/latexCatalog.ts";
import { editing, tab } from "../../../support/editor.helper.ts";
import { draft } from "../../../fixtures/catalog.ts";

describe("Custom key bindings", () => {
	test("explicit spellings work in the production keymap without capturing ordinary variables", () => {
		const catalog = new LatexCatalog(draft("R = Real\nabc2 = C\n中文 = H", "q = R\n分式 = frac\n@ab = abc2\nx2 = 中文"));
		assert.ok(catalog.valid);
		for (const [word, expected] of Object.entries({
			R: "R", q: "Real", "\\R": "Real", "\\abc2": "C", "\\中文": "H",
			"分式": "\\frac{}{}", "\\分式": "\\frac{}{}", "@ab": "C", x2: "H", "abc2": "abc2", x: "x",
		})) {
			const session = editing("$$", 1, catalog);
			for (const ch of word) session.type(ch);
			tab(session.view);
			assert.equal(session.view.state.sliceDoc(), "$" + expected + "$", word);
		}
	});
});
