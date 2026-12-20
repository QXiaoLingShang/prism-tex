// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { getMessages } from "../fixtures/locales.ts";
import { loadPlugin } from "../support/host.helper.ts";
import { Notice, renderMath } from "../support/obsidian.mock.ts";
import "../support/dom.helper.ts";

describe("PrismTeX lifecycle", () => {
	test("registers stable command IDs and refreshes editors after committed toggles", async () => {
		const { plugin, workspace, commands, tabs, extensions, save } = await loadPlugin();
		expect(extensions).toHaveBeenCalledOnce();
		expect(tabs).toHaveBeenCalledOnce();
		expect(workspace.on).toHaveBeenCalledWith("editor-menu", expect.any(Function));
		expect(commands.mock.calls.map(([command]) => command.id).sort()).toEqual([
			"exit-matrix", "insert-matrix-column", "insert-matrix-row", "resume-matrix-navigation",
			"toggle-inline-math-preview", "toggle-latex-autocomplete", "toggle-math-popups",
			"trigger-latex-intellisense",
		]);
		for (const [command] of commands.mock.calls) {
			if (command.callback) await command.callback();
		}
		expect(plugin.settings.enableInlinePreview).toBe(false);
		expect(plugin.settings.enableAutocomplete).toBe(false);
		expect(save).toHaveBeenCalledTimes(2);
		expect(workspace.iterateAllLeaves).toHaveBeenCalledTimes(2);
	});

	test("unreadable settings stay read-only and never overwrite data", async () => {
		const { plugin, save } = await loadPlugin([]);
		expect(Notice).toHaveBeenCalledWith(getMessages("en").settings.loadFailed);
		expect(await plugin.updateSetting("language", "ja")).toBe(false);
		await expect(plugin.updateInput({ customCommands: "", customShortcuts: "" })).rejects.toThrow("read-only");
		expect(save).not.toHaveBeenCalled();
	});

	test("invalid rules remain editable and failed writes do not refresh editors", async () => {
		const { plugin, workspace, save } = await loadPlugin({ customCommands: "broken =" });
		expect(Notice).toHaveBeenCalledWith(getMessages("en").settings.invalidSaved);
		expect(plugin.settings.customCommands).toBe("broken =");
		save.mockRejectedValueOnce(new Error("disk full"));
		expect(await plugin.updateSetting("language", "ja")).toBe(false);
		expect(Notice).toHaveBeenCalledWith(getMessages("en").settings.saveFailed);
		expect(workspace.iterateAllLeaves).not.toHaveBeenCalled();
		await plugin.updateInput({ customCommands: "ok = X", customShortcuts: "" });
		expect(plugin.settings.customCommands).toBe("ok = X");
		expect(workspace.iterateAllLeaves).toHaveBeenCalledOnce();
	});

	test("unload clears cached renderings while repeated reads return independent nodes", async () => {
		const { plugin } = await loadPlugin();
		const first = plugin.renderer.renderCachedPreview("x");
		first.textContent = "changed";
		expect(plugin.renderer.renderCachedPreview("x").textContent).toBe("x");
		expect(renderMath).toHaveBeenCalledOnce();
		const other = await loadPlugin();
		other.plugin.renderer.renderCachedPreview("x");
		expect(renderMath).toHaveBeenCalledTimes(2);
		plugin.onunload();
		other.plugin.renderer.renderCachedPreview("x");
		expect(plugin.renderer.renderCachedPreview("x").textContent).toBe("x");
		expect(renderMath).toHaveBeenCalledTimes(3);
	});

	test("opening settings never rewrites data and later edits preserve unknown fields", async () => {
		const { plugin, save } = await loadPlugin({ future: { value: 1 }, enableAutocomplete: "false" });
		expect(plugin.settings.enableAutocomplete).toBe(false);
		expect(save).not.toHaveBeenCalled();
		await plugin.updateSetting("language", "ja");
		expect(save).toHaveBeenCalledWith({ ...plugin.settings, future: { value: 1 } });
	});

	test("reports broken locale files together and keeps valid overrides local to the plugin", async () => {
		const { plugin } = await loadPlugin(null, new Map([
			["test/locales/en.json", JSON.stringify({ ui: { previewTitle: "Custom" } })],
			["test/locales/ja.json", "{"], ["test/locales/zh-TW.json", "null"],
		]));
		expect(plugin.getMessages().previewTitle).toBe("Custom");
		expect((await loadPlugin()).plugin.getMessages().previewTitle).toBe("Live preview");
		expect(Notice).toHaveBeenCalledOnce();
		expect(Notice).toHaveBeenCalledWith(expect.stringContaining("test/locales/ja.json"));
		expect(Notice).toHaveBeenCalledWith(expect.stringContaining("test/locales/zh-TW.json"));
	});
});
