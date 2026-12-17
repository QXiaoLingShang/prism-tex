import assert from "node:assert/strict";
import test from "node:test";
import { getMessages } from "../src/i18n/messages.ts";
import { MATRIX_KEYS } from "../src/settings/matrixShortcuts.ts";
import { DEFAULT_SETTINGS } from "../src/settings/settings.ts";
import { buildSettingGroups } from "../src/settings/settingGroups.ts";

test("settings include each standard control once and localize matrix shortcuts", () => {
	for (const locale of ["en", "zh-CN", "zh-TW", "ja"] as const) {
		const labels = getMessages(locale).settings;
		const groups = buildSettingGroups(labels, DEFAULT_SETTINGS, () => {}, () => {});
		const items = groups.flatMap(group => group.items);
		assert.equal(groups.find(group => group.id === "custom")?.items[0]?.name, labels.customCommandsName);
		const controls = items.flatMap(item => "control" in item ? [item.control.key] : []);
		assert.deepEqual([...controls, ...MATRIX_KEYS, "customCommands", "customShortcuts", "inputFormat", "originalCommands"].sort(), Object.keys(DEFAULT_SETTINGS).sort());
		const shortcuts = groups.find(group => group.id === "matrix")!.items.filter(item => !("control" in item));
		assert.deepEqual(shortcuts.map(item => item.name), MATRIX_KEYS.map(key => labels[key]));
	}
});

test("changes to marker and matrix visibility are independent in an open settings tab", () => {
	const settings = { ...DEFAULT_SETTINGS };
	const groups = buildSettingGroups(getMessages("en").settings, settings, () => {}, () => {});
	const items = groups.flatMap(group => group.items);
	const marker = items.find(item => "control" in item && item.control.key === "showTabStops");
	const shortcuts = groups.find(group => group.id === "matrix")!.items.filter(item => !("control" in item));
	const visible = (item: typeof items[number]) => typeof item.visible === "function" && item.visible();
	assert.ok(marker && visible(marker));
	assert.ok(shortcuts.every(visible));
	settings.enableTabStops = false;
	assert.ok(!visible(marker));
	assert.ok(shortcuts.every(visible));
	settings.enableMatrixShortcuts = false;
	settings.enableTabStops = true;
	assert.ok(visible(marker));
	assert.ok(!shortcuts.some(visible));
});
