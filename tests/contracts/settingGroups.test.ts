import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { getMessages } from "../../src/i18n/messages.ts";
import { DEFAULT_SETTINGS } from "../../src/settings/settings.ts";
import { buildSettingGroups } from "../../src/settings/settingGroups.ts";
import { locales } from "../fixtures/locales.ts";

describe("Settings coverage", () => {
	test("settings include each control once and delegate hotkeys to Obsidian", () => {
		for (const locale of locales) {
			const labels = getMessages(locale).settings;
			const groups = buildSettingGroups(labels, DEFAULT_SETTINGS, () => {});
			const items = groups.flatMap(group => group.items);
			assert.equal(groups.find(group => group.id === "general")?.items[1]?.name, labels.headingCustom);
			const controls = items.flatMap(item => "control" in item ? [item.control.key] : []);
			assert.deepEqual([...controls, "customCommands", "customShortcuts"].sort(), Object.keys(DEFAULT_SETTINGS).sort());
			assert.ok(!groups.some(group => group.id === "matrix" || group.id === "shortcuts"));
		}
	});
});
