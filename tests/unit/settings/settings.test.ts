import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, readSettings } from "../../../src/settings/settings.ts";

describe("Legacy settings", () => {
	test("legacy key bindings cannot capture input or disable native commands", () => {
		const old = {
			showTabStops: false, enableMatrixShortcuts: false, matrixRowKey: "Enter", matrixColumnKey: "Alt+ArrowRight",
			matrixExitKey: "Ctrl+Enter", suggestKey: "Ctrl+Space", detailKey: "F8", popupsKey: "F7", resumeGridKey: "F6",
		};
		assert.deepEqual(readSettings(old), { ...DEFAULT_SETTINGS, showTabStops: false });
	});
});
