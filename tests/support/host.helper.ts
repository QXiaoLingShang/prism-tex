import type { App, PluginManifest } from "obsidian";
import { vi } from "vitest";
import PrismTexPlugin from "../../src/main.ts";
import { MarkdownView } from "./obsidian.mock.ts";

// Only bridge the host's nominal types at the test boundary.
export function host(cm?: unknown) {
	const active = new MarkdownView(cm);
	const workspace = {
		getActiveViewOfType: () => active,
		on: vi.fn(),
		onLayoutReady: vi.fn<(callback: () => void) => void>(),
		iterateAllLeaves: vi.fn((visit: (leaf: { view: MarkdownView }) => void) => visit({ view: active })),
	};
	const app = { workspace } as unknown as App;
	return { active, workspace, app, bindings: app.workspace };
}

export async function loadPlugin(data: unknown = null, files?: ReadonlyMap<string, string>) {
	const { app, workspace } = host();
	if (files) Object.assign(app, { vault: { adapter: {
		exists: async (path: string) => files.has(path), read: async (path: string) => files.get(path),
	} } });
	const plugin = new PrismTexPlugin(app, { id: "prism-tex", dir: files ? "test" : undefined } as PluginManifest);
	const save = vi.spyOn(plugin, "saveData").mockResolvedValue(undefined);
	vi.spyOn(plugin, "loadData").mockResolvedValue(data);
	const commands = vi.spyOn(plugin, "addCommand");
	const extensions = vi.spyOn(plugin, "registerEditorExtension");
	const tabs = vi.spyOn(plugin, "addSettingTab");
	await plugin.onload();
	return { plugin, workspace, save, commands, extensions, tabs };
}
