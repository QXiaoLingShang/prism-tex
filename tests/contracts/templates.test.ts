import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { BUILTIN_LATEX_ENTRIES, LatexCatalog } from "../../src/catalog/latexCatalog.ts";
import { prepareCompletion } from "../../src/catalog/completionPlan.ts";

describe("Built-in completion templates", () => {
	test("all built-in templates compile for both contexts, including a full size grid", () => {
		const catalog = new LatexCatalog();
		for (const entry of [...BUILTIN_LATEX_ENTRIES, catalog.quickEntry("mat32x32")!]) {
			for (const inline of [false, true]) {
				const parsed = prepareCompletion(entry, inline, "");
				assert.ok(parsed, entry.id);
				assert.equal(parsed.stops.at(-1)?.tabIndex, 0, entry.id);
				if (inline) assert.ok(!parsed.text.includes("\n"));
				for (const stop of parsed.stops) {
					assert.ok(stop.from >= 0 && stop.from <= stop.to && stop.to <= parsed.text.length);
				}
			}
		}
	});
});
