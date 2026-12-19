import assert from "node:assert/strict";
import test from "node:test";
import { getMessages } from "../src/i18n/messages.ts";
import { DEFAULT_SETTINGS, readSettings } from "../src/settings/settings.ts";
import { buildSettingGroups } from "../src/settings/settingGroups.ts";

test("settings include each control once and delegate hotkeys to Obsidian", () => {
	for (const locale of ["en", "zh-CN", "zh-TW", "ja"] as const) {
		const labels = getMessages(locale).settings;
		const groups = buildSettingGroups(labels, DEFAULT_SETTINGS, () => {});
		const items = groups.flatMap(group => group.items);
		assert.equal(groups.find(group => group.id === "general")?.items[1]?.name, labels.headingCustom);
		const controls = items.flatMap(item => "control" in item ? [item.control.key] : []);
		assert.deepEqual([...controls, "customCommands", "customShortcuts"].sort(), Object.keys(DEFAULT_SETTINGS).sort());
		assert.ok(!groups.some(group => group.id === "matrix" || group.id === "shortcuts"));
	}
});

test("legacy key bindings cannot capture input or disable native commands", () => {
	const old = {
		showTabStops: false, enableMatrixShortcuts: false, matrixRowKey: "Enter", matrixColumnKey: "Alt+ArrowRight",
		matrixExitKey: "Ctrl+Enter", suggestKey: "Ctrl+Space", detailKey: "F8", popupsKey: "F7", resumeGridKey: "F6",
	};
	assert.deepEqual(readSettings(old), { ...DEFAULT_SETTINGS, showTabStops: false });
});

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
