// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { PrismTexSettingTab } from "../../../src/settings/settingsTab.ts";
import { loadPlugin } from "../../support/host.helper.ts";
import { getMessages } from "../../../src/i18n/messages.ts";
import { requireApiVersion, Setting } from "../../support/obsidian.mock.ts";
import { find } from "../../support/dom.helper.ts";

describe("Obsidian settings controls", () => {
	afterEach(() => Setting.rows.clear());

	test("legacy controls use saved values and rerender dependent rows when a switch changes", async () => {
		const { plugin } = await loadPlugin({ maxSuggestions: 20 });
		const tab = new PrismTexSettingTab(plugin.app, plugin);
		const labels = getMessages("en").settings;
		requireApiVersion.mockReturnValue(false);
		tab.display();
		expect(Setting.rows.get(labels.languageName)?.options.get("ja")).toBe(labels.languageJa);
		const slider = Setting.rows.get(labels.maxSuggestionsName);
		expect(slider?.limits).toEqual([5, 50, 5]);
		expect(slider?.value).toBe(20);
		await slider?.change?.(35);
		expect(plugin.settings.maxSuggestions).toBe(35);
		expect(Setting.rows.has(labels.previewPositionName)).toBe(true);
		const toggle = Setting.rows.get(labels.enableInlinePreviewName);
		Setting.rows.clear();
		await toggle?.change?.(false);
		expect(Setting.rows.get(labels.enableInlinePreviewName)?.value).toBe(false);
		expect(Setting.rows.has(labels.previewPositionName)).toBe(false);
		find("button", tab.containerEl).click();
		expect(find(".prismtex-input-editor").isConnected).toBe(true);
	});

	test("rejects unknown keys and mismatched control values", async () => {
		const { plugin, save } = await loadPlugin();
		const tab = new PrismTexSettingTab(plugin.app, plugin);
		expect(tab.getSettingDefinitions().length).toBeGreaterThan(0);
		expect(tab.getControlValue("constructor")).toBeUndefined();
		await tab.setControlValue("constructor", true);
		await tab.setControlValue("language", "es");
		await tab.setControlValue("enableAutocomplete", "true");
		await tab.setControlValue("previewPosition", "left");
		await tab.setControlValue("maxSuggestions", "10");
		await tab.setControlValue("maxSuggestions", 0);
		await tab.setControlValue("maxSuggestions", NaN);
		await tab.setControlValue("customCommands", "broken");
		expect(save).not.toHaveBeenCalled();
	});

	test("refreshes dependent controls and releases a stale focused value when persistence fails", async () => {
		const { plugin, save } = await loadPlugin();
		const tab = new PrismTexSettingTab(plugin.app, plugin);
		const refresh = vi.spyOn(tab, "refreshDomState");
		const update = vi.spyOn(tab, "update");
		document.body.appendChild(tab.containerEl);
		const input = tab.containerEl.createEl("input");
		await tab.setControlValue("enableInlinePreview", false);
		expect(refresh).toHaveBeenCalledOnce();
		expect(tab.getControlValue("enableInlinePreview")).toBe(false);
		input.focus();
		save.mockRejectedValueOnce(new Error("no space"));
		await tab.setControlValue("enableInlinePreview", true);
		expect(tab.getControlValue("enableInlinePreview")).toBe(false);
		expect(document.activeElement).not.toBe(input);
		expect(update).toHaveBeenCalledOnce();
		await tab.setControlValue("language", "ja");
		expect(update).toHaveBeenCalledTimes(2);
		expect(plugin.getResolvedLocale()).toBe("ja");
	});
});
