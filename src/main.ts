import type { CatalogInput } from "./catalog/types";
import { MarkdownView, Notice, Plugin, getLanguage, moment, requireApiVersion } from "obsidian";
import { LatexCatalog } from "./catalog/latexCatalog";
import { createEditorExtensions, refreshEditorSettings } from "./plugin/editorExtensions";
import { bindDetailShortcut, getEditorView } from "./plugin/obsidianBindings";
import { registerCommands } from "./plugin/commands";
import { translations } from "./i18n/messages";
import { loadExternalLocaleOverrides } from "./i18n/overrides";
import { resolveLocale, type ResolvedLocale } from "./i18n/locales";
import { MathRenderer } from "./ui/mathRenderer";
import {
	DEFAULT_SETTINGS,
	readSettings,
	type ControlKey,
	type PrismTexSettings,
} from "./settings/schema";
import { initialCatalog, SettingsWriter } from "./settings/settingsWriter";
import { PrismTexSettingTab } from "./settings/settingsTab";

export default class PrismTexPlugin extends Plugin {
	settings: PrismTexSettings = { ...DEFAULT_SETTINGS };
	readonly renderer = new MathRenderer();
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
			renderer: this.renderer,
			bindDetailShortcut: view => bindDetailShortcut(this.app.workspace, view),
		}));

		registerCommands(this);
		this.addSettingTab(new PrismTexSettingTab(this.app, this));

		this.app.workspace.onLayoutReady(() => {
			void this.renderer.ensureReady();
		});
	}

	onunload(): void {
		this.renderer.clearPreviewCache();
	}

	async updateSetting<K extends ControlKey>(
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
