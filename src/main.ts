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
import { PrismTexSettingTab } from "./settings/settingsTab";

export default class PrismTexPlugin extends Plugin {
	settings: PrismTexSettings = { ...DEFAULT_SETTINGS };
	private catalog!: LatexCatalog;
	private bindMatrixKeys!: () => void;

	getResolvedLocale(): ResolvedLocale {
		const obsidianLang = requireApiVersion("1.8.7")
			? getLanguage()
			: moment.locale();
		return resolveLocale(this.settings.language, obsidianLang);
	}

	async onload(): Promise<void> {
		await this.loadSettings();
		if (this.manifest.dir) {
			await loadExternalLocaleOverrides(this.manifest.dir, this.app.vault.adapter);
		}

		this.catalog = new LatexCatalog(this.settings.customCommands);
		const msg = getMessages(this.getResolvedLocale());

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

	async loadSettings(): Promise<void> {
		const loaded = (await this.loadData()) as Partial<PrismTexSettings> | null;
		this.settings = readSettings(loaded);
	}

	async updateSetting<K extends keyof PrismTexSettings>(key: K, value: PrismTexSettings[K]): Promise<void> {
		if (this.settings[key] === value) return;
		this.settings[key] = value;
		if (key === "customCommands") this.catalog.reload(this.settings.customCommands);
		if (key === "enableMatrixShortcuts" || MATRIX_KEYS.some(name => name === key)) {
			this.bindMatrixKeys();
		} else {
			this.refreshActiveEditors();
		}
		await this.saveData(this.settings);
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
