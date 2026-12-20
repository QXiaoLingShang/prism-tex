import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { testView } from "../../support/editor.helper.ts";
import { previewPlacement, suggestPlacement } from "../../../src/ui/floatingRegistry.ts";

describe("Editor placements", () => {
	test("preview placement changes refresh only their own editor and clear when hidden", () => {
		const first = testView("", 0, []);
		const second = testView("", 0, []);
		const rect = { left: 10, top: 10, right: 210, bottom: 80 };
		let changes = 0;
		previewPlacement.listen(first, () => changes++);
		previewPlacement.set(first, rect);
		previewPlacement.set(first, { ...rect });
		assert.equal(changes, 1);
		assert.equal(previewPlacement.get(second), null);
		assert.equal(suggestPlacement.get(first), null);
		previewPlacement.set(first, null);
		assert.equal(changes, 2);
		assert.equal(previewPlacement.get(first), null);
		previewPlacement.listen(first, null);
		previewPlacement.set(first, rect);
		assert.equal(changes, 2);
	});
});
