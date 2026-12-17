import type { CatalogInput } from "./catalog/types";
import { MarkdownView, Notice, Plugin, getLanguage, moment, requireApiVersion } from "obsidian";
import { MATRIX_KEYS } from "./settings/matrixShortcuts";
import { LatexCatalog } from "./catalog/latexCatalog";
import { createEditorExtensions, refreshEditorSettings } from "./editor/extensions";
import { bindDetailShortcut, getEditorView, registerMatrixBindings } from "./editor/obsidianBindings";
import { triggerSuggestOnView } from "./editor/completion/completionActions";
import { getMessages, loadExternalLocaleOverrides, resolveLocale } from "./i18n/messages";
import { clearPreviewCache, ensureMathJaxReady } from "./ui/mathRenderer";
import {
	DEFAULT_SETTINGS,
	readSettings,
	type PrismTexSettings,
	type ResolvedLocale,
} from "./settings/settings";
import { initialCatalog, SettingsWriter } from "./settings/settingsWriter";
import { PrismTexSettingTab } from "./settings/settingsTab";

export default class PrismTexPlugin extends Plugin {
	settings: PrismTexSettings = { ...DEFAULT_SETTINGS };
	private catalog!: LatexCatalog;
	private writer?: SettingsWriter;
	private bindMatrixKeys!: () => void;

	getResolvedLocale(): ResolvedLocale {
		const obsidianLang = requireApiVersion("1.8.7")
			? getLanguage()
			: moment.locale();
		return resolveLocale(this.settings.language, obsidianLang);
	}

	async onload(): Promise<void> {
		let readable = true;
		try {
			const loaded: unknown = await this.loadData();
			if (loaded !== null && (typeof loaded !== "object" || Array.isArray(loaded))) {
				throw new Error("Invalid plugin settings");
			}
			this.settings = readSettings(loaded);
		} catch {
			readable = false;
		}
		if (this.manifest.dir) {
			await loadExternalLocaleOverrides(this.manifest.dir, this.app.vault.adapter);
		}

		const catalog = initialCatalog(this.settings);
		this.catalog = catalog ?? new LatexCatalog();
		if (readable) this.writer = new SettingsWriter(this.settings, this.catalog, snapshot => this.saveData(snapshot));
		const msg = getMessages(this.getResolvedLocale());

		if (!readable) new Notice(msg.settings.loadFailed);
		else if (!catalog) new Notice(msg.settings.invalidSaved);

		this.registerEditorExtension(createEditorExtensions({
			getSettings: () => this.settings,
			getLocale: () => this.getResolvedLocale(),
			catalog: this.catalog,
			bindDetailShortcut: view => bindDetailShortcut(this.app.workspace, view),
		}));

		this.bindMatrixKeys = registerMatrixBindings(this, this.settings);

		this.addCommand({
			id: "toggle-inline-math-preview",
			name: msg.commandTogglePreview,
			callback: async () => {
				await this.updateSetting("enableInlinePreview", !this.settings.enableInlinePreview);
				const cur = getMessages(this.getResolvedLocale());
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
				await this.updateSetting("enableAutocomplete", !this.settings.enableAutocomplete);
				const cur = getMessages(this.getResolvedLocale());
				new Notice(
					this.settings.enableAutocomplete
						? cur.noticeAutocompleteOn
						: cur.noticeAutocompleteOff,
				);
			},
		});

		this.addCommand({
			id: "trigger-latex-intellisense",
			name: msg.commandTriggerSuggest,
			editorCallback: (_editor, view) => {
				if (view instanceof MarkdownView) {
					const cm = getEditorView(view);
					if (cm) {
						triggerSuggestOnView(cm);
					}
				}
			},
		});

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
	): Promise<void>;
	async updateSetting(key: "input", value: CatalogInput): Promise<void>;
	async updateSetting(key: keyof PrismTexSettings | "input", value: PrismTexSettings[keyof PrismTexSettings] | CatalogInput): Promise<void> {
		if (key === "input" && value && typeof value === "object") {
			if (!this.writer) throw new Error("Settings are read-only");
			await this.writer.save(value);
			this.refreshActiveEditors();
			return;
		}
		if (key === "input" || this.settings[key] === value) return;
		Object.assign(this.settings, { [key]: value });
		if (key === "enableMatrixShortcuts" || MATRIX_KEYS.some(name => name === key)) {
			this.bindMatrixKeys();
		} else {
			this.refreshActiveEditors();
		}
		const messages = getMessages(this.getResolvedLocale()).settings;
		if (!this.writer) {
			new Notice(messages.loadFailed);
			return;
		}
		try {
			await this.writer.save();
		} catch {
			new Notice(messages.saveFailed);
		}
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
