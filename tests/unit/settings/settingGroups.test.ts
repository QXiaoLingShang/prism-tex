import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { getMessages } from "../../../src/i18n/messages.ts";
import { DEFAULT_SETTINGS } from "../../../src/settings/settings.ts";
import { buildSettingGroups } from "../../../src/settings/settingGroups.ts";

describe("Dependent controls", () => {
	test("dependent settings follow the current preview and suggestion switches", () => {
		const settings = { ...DEFAULT_SETTINGS };
		const groups = buildSettingGroups(getMessages("en").settings, settings, () => {});
		const visible = (key: string) => {
			const item = groups.flatMap(group => group.items).find(item => "control" in item && item.control.key === key);
			assert.ok(item);
			return typeof item.visible !== "function" || item.visible();
		};
		assert.ok(!visible("suppressDuplicateBlockPreview"));
		settings.enableTabStops = false;
		assert.ok(!visible("showTabStops"));
		settings.enableTabStops = true;
		assert.ok(visible("showTabStops"));
		settings.previewBlockMath = true;
		assert.ok(visible("suppressDuplicateBlockPreview"));
		settings.enableInlinePreview = settings.enableAutocomplete = false;
		assert.ok(visible("enableStructureDiagnostics"));
		for (const key of ["previewBlockMath", "previewPosition", "previewUnclosedMath", "suppressDuplicateBlockPreview", "triggerOnBackslashOnly"]) {
			assert.ok(!visible(key));
		}
		assert.ok(visible("showDetailPanel"));
		assert.ok(visible("avoidMathBlocks"));
	});
});
