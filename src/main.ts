import type { CatalogInput } from "./catalog/types";
import { MarkdownView, Notice, Plugin, getLanguage, moment, requireApiVersion } from "obsidian";
import { LatexCatalog } from "./catalog/latexCatalog";
import { createEditorExtensions, refreshEditorSettings } from "./editor/extensions";
import { bindDetailShortcut, getEditorView } from "./editor/obsidianBindings";
import { gridCommand, resumeGridNavigation } from "./editor/navigation/gridNavigation";
import { togglePopups } from "./editor/popups";
import { triggerSuggestOnView } from "./editor/completion/completionActions";
import { translations } from "./i18n/messages";
import { loadExternalLocaleOverrides } from "./i18n/overrides";
import { resolveLocale, type ResolvedLocale } from "./i18n/locales";
import { clearPreviewCache, ensureMathJaxReady } from "./ui/mathRenderer";
import {
	DEFAULT_SETTINGS,
	readSettings,
	type PrismTexSettings,
} from "./settings/schema";
import { initialCatalog, SettingsWriter } from "./settings/settingsWriter";
import { PrismTexSettingTab } from "./settings/settingsTab";

export default class PrismTexPlugin extends Plugin {
	settings: PrismTexSettings = { ...DEFAULT_SETTINGS };
	private language = translations();
	private writer?: SettingsWriter;

	getMessages() {
		return this.language.getMessages(this.getResolvedLocale());
	}

	getResolvedLocale(): ResolvedLocale {
		const obsidianLang = requireApiVersion("1.8.7")
			? getLanguage()
			: moment.locale();
		return resolveLocale(this.settings.language, obsidianLang);
	}

	async onload(): Promise<void> {
		this.writer = undefined;
		let saved: object = {};
		let readable = true;
		try {
			const loaded: unknown = await this.loadData();
			this.settings = readSettings(loaded);
			if (loaded && typeof loaded === "object") saved = loaded;
		} catch {
			this.settings = { ...DEFAULT_SETTINGS };
			readable = false;
		}
		if (this.manifest.dir) {
			const { messages, failed } = await loadExternalLocaleOverrides(this.manifest.dir, this.app.vault.adapter);
			this.language = messages;
			if (failed.length) new Notice([this.getMessages().localeLoadFailed, ...failed].join("\n"));
		}

		const catalog = initialCatalog(this.settings, this.language.searchDescriptions);
		const activeCatalog = catalog ?? new LatexCatalog("", undefined, this.language.searchDescriptions);
		if (readable) this.writer = new SettingsWriter(this.settings, activeCatalog, snapshot => this.saveData({ ...saved, ...snapshot }));
		const msg = this.getMessages();

		if (!readable) new Notice(msg.settings.loadFailed);
		else if (!catalog) new Notice(msg.settings.invalidSaved);

		this.registerEditorExtension(createEditorExtensions({
			getSettings: () => this.settings,
			getMessages: () => this.getMessages(),
			catalog: activeCatalog,
			bindDetailShortcut: view => bindDetailShortcut(this.app.workspace, view),
		}));

		this.addCommand({
			id: "toggle-inline-math-preview",
			name: msg.commandTogglePreview,
			callback: async () => {
				if (!await this.updateSetting("enableInlinePreview", !this.settings.enableInlinePreview)) return;
				const cur = this.getMessages();
				new Notice(
					this.settings.enableInlinePreview
						? cur.noticePreviewOn
						: cur.noticePreviewOff,
				);
			},
		});

		this.addCommand({
			id: "toggle-latex-autocomplete",
			name: msg.commandToggleAutocomplete,
			callback: async () => {
				if (!await this.updateSetting("enableAutocomplete", !this.settings.enableAutocomplete)) return;
				const cur = this.getMessages();
				new Notice(
					this.settings.enableAutocomplete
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
			this.addCommand({
				id, name,
				editorCheckCallback: (checking, _editor, view) => {
					const cm = view instanceof MarkdownView && getEditorView(view);
					return !!cm && action(cm, checking);
				},
			});
		}

		this.registerEvent(this.app.workspace.on("editor-menu", (menu, _editor, view) => {
			const cm = view instanceof MarkdownView && getEditorView(view);
			if (!cm || !resumeGridNavigation(cm, true)) return;
			menu.addItem(item => item.setTitle(this.getMessages().commandResumeGrid)
				.setIcon("table").onClick(() => { resumeGridNavigation(cm); }));
		}));

		this.addSettingTab(new PrismTexSettingTab(this.app, this));

		this.app.workspace.onLayoutReady(() => {
			void ensureMathJaxReady();
		});
	}

	onunload(): void {
		clearPreviewCache();
	}

	async updateSetting<K extends Exclude<keyof PrismTexSettings, keyof CatalogInput>>(
		key: K, value: PrismTexSettings[K],
	): Promise<boolean> {
		const messages = this.getMessages().settings;
		if (!this.writer) {
			new Notice(messages.loadFailed);
			return false;
		}
		try {
			await this.writer.save({ [key]: value });
		} catch {
			new Notice(messages.saveFailed);
			return false;
		}
		this.refreshActiveEditors();
		return true;
	}

	async updateInput(input: CatalogInput): Promise<void> {
		if (!this.writer) throw new Error("Settings are read-only");
		await this.writer.save(input);
		this.refreshActiveEditors();
	}

	private refreshActiveEditors(): void {
		this.app.workspace.iterateAllLeaves((leaf) => {
			if (leaf.view instanceof MarkdownView) {
				const cm = getEditorView(leaf.view);
				cm?.dispatch(refreshEditorSettings());
			}
		});
	}
}
