import { MarkdownView, Notice, type Plugin } from "obsidian";
import { getEditorView } from "./obsidianBindings";
import { gridCommand, resumeGridNavigation } from "../features/navigation/gridNavigation";
import { togglePopups } from "../editor/popups";
import { triggerSuggestOnView } from "../features/completion/completionActions";
import type { Messages } from "../i18n/messages";
import type { PrismTexSettings } from "../settings/schema";

type Toggle = "enableInlinePreview" | "enableAutocomplete";

interface CommandHost extends Plugin {
	settings: Pick<PrismTexSettings, Toggle>;
	getMessages(): Messages;
	updateSetting(key: Toggle, enabled: boolean): Promise<boolean>;
}

export function registerCommands(plugin: CommandHost): void {
	const msg = plugin.getMessages();
	plugin.addCommand({
		id: "toggle-inline-math-preview",
		name: msg.commandTogglePreview,
		callback: async () => {
			if (!await plugin.updateSetting("enableInlinePreview", !plugin.settings.enableInlinePreview)) return;
			const cur = plugin.getMessages();
			new Notice(
				plugin.settings.enableInlinePreview
					? cur.noticePreviewOn
					: cur.noticePreviewOff,
			);
		},
	});

	plugin.addCommand({
		id: "toggle-latex-autocomplete",
		name: msg.commandToggleAutocomplete,
		callback: async () => {
			if (!await plugin.updateSetting("enableAutocomplete", !plugin.settings.enableAutocomplete)) return;
			const cur = plugin.getMessages();
			new Notice(
				plugin.settings.enableAutocomplete
					? cur.noticeAutocompleteOn
					: cur.noticeAutocompleteOff,
			);
		},
	});

	for (const [id, name, action] of [
		["trigger-latex-intellisense", msg.commandTriggerSuggest, triggerSuggestOnView],
		["toggle-math-popups", msg.commandTogglePopups, togglePopups],
		["resume-matrix-navigation", msg.commandResumeGrid, resumeGridNavigation],
		["insert-matrix-row", msg.commandInsertRow, gridCommand("row")],
		["insert-matrix-column", msg.commandInsertColumn, gridCommand("column")],
		["exit-matrix", msg.commandExitGrid, gridCommand("exit")],
	] as const) {
		plugin.addCommand({
			id, name,
			editorCheckCallback: (checking, _editor, view) => {
				const cm = view instanceof MarkdownView && getEditorView(view);
				return !!cm && action(cm, checking);
			},
		});
	}

	plugin.registerEvent(plugin.app.workspace.on("editor-menu", (menu, _editor, view) => {
		const cm = view instanceof MarkdownView && getEditorView(view);
		if (!cm || !resumeGridNavigation(cm, true)) return;
		menu.addItem(item => item.setTitle(plugin.getMessages().commandResumeGrid)
			.setIcon("table").onClick(() => { resumeGridNavigation(cm); }));
	}));

}
