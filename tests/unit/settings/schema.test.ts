import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, readSettings } from "../../../src/settings/schema.ts";

describe("Legacy settings", () => {
	test("legacy key bindings cannot capture input or disable native commands", () => {
		const old = {
			showTabStops: false, enableMatrixShortcuts: false, matrixRowKey: "Enter", matrixColumnKey: "Alt+ArrowRight",
			matrixExitKey: "Ctrl+Enter", suggestKey: "Ctrl+Space", detailKey: "F8", popupsKey: "F7", resumeGridKey: "F6",
		};
		assert.deepEqual(readSettings(old), { ...DEFAULT_SETTINGS, showTabStops: false });
	});

	test("restores each field independently and only accepts whole numeric strings", () => {
		const settings = readSettings({ enableAutocomplete: "false", previewBlockMath: "true",
			language: "fr", previewPosition: "right", maxSuggestions: "20", customCommands: "raw\r\n" });
		assert.deepEqual(settings, { ...DEFAULT_SETTINGS, enableAutocomplete: false,
			previewBlockMath: true, maxSuggestions: 20, customCommands: "raw\r\n" });
		for (const value of ["30abc", "", null, Infinity, NaN, {}, "0xff"]) {
			assert.equal(readSettings({ maxSuggestions: value }).maxSuggestions, 30);
		}
		assert.equal(readSettings({ maxSuggestions: 0 }).maxSuggestions, 5);
		assert.equal(readSettings({ maxSuggestions: "999" }).maxSuggestions, 50);
		assert.equal(readSettings({ maxSuggestions: 12.5 }).maxSuggestions, 12);
		assert.equal(readSettings({ showTabStops: 0 }).showTabStops, true);
		assert.throws(() => readSettings({ customShortcuts: [] }));
		assert.throws(() => readSettings(false));
	});
});
