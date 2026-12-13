import { MarkdownView, Notice, Plugin } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { LatexCatalog } from "./data/latexCatalog";
import {
	createInlineMathPreviewExtension,
	refreshPreviewEffect,
} from "./editor/inlineMathPreview";
import { LatexSuggest } from "./editor/latexSuggest";
import { createTabStopExtension } from "./editor/tabStops";
import { clearPreviewCache, ensureMathJaxReady } from "./math/mathRenderer";
import { DEFAULT_SETTINGS, type LatexEnhancerSettings } from "./settings";
import { LatexEnhancerSettingTab } from "./settingsTab";

export default class LatexEnhancerPlugin extends Plugin {
	settings: LatexEnhancerSettings = { ...DEFAULT_SETTINGS };
	catalog!: LatexCatalog;
	private suggest!: LatexSuggest;

	async onload(): Promise<void> {
		await this.loadSettings();

		this.catalog = new LatexCatalog(this.settings.customCommands);
		this.suggest = new LatexSuggest(this.app, () => this.settings, this.catalog);

		this.registerEditorSuggest(this.suggest);
		this.registerEditorExtension([
			createInlineMathPreviewExtension(() => this.settings),
			createTabStopExtension(
				() => this.settings,
				() => this.suggest.isOpen(),
			),
		]);

		this.addCommand({
			id: "toggle-inline-math-preview",
			name: "切换行内公式实时预览",
			callback: async () => {
				this.settings.enableInlinePreview = !this.settings.enableInlinePreview;
				await this.saveSettings();
				this.refreshActiveEditors();
				new Notice(
					this.settings.enableInlinePreview
						? "已开启行内公式实时预览"
						: "已关闭行内公式实时预览",
				);
			},
		});

		this.addCommand({
			id: "toggle-latex-autocomplete",
			name: "切换 LaTeX 自动补全",
			callback: async () => {
				this.settings.enableAutocomplete = !this.settings.enableAutocomplete;
				await this.saveSettings();
				new Notice(
					this.settings.enableAutocomplete
						? "已开启 LaTeX 自动补全"
						: "已关闭 LaTeX 自动补全",
				);
			},
		});

		this.addSettingTab(new LatexEnhancerSettingTab(this.app, this));

		// Preload MathJax lazily once workspace layout is ready so first popup renders instantly.
		this.app.workspace.onLayoutReady(() => {
			void ensureMathJaxReady();
		});
	}

	onunload(): void {
		clearPreviewCache();
	}

	async loadSettings(): Promise<void> {
		const loaded = (await this.loadData()) as Partial<LatexEnhancerSettings> | null;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded ?? {});
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	refreshActiveEditors(): void {
		this.app.workspace.iterateAllLeaves((leaf) => {
			if (leaf.view instanceof MarkdownView) {
				// @ts-expect-error -- Obsidian exposes CodeMirror 6 EditorView on `editor.cm`.
				const cm = leaf.view.editor.cm as EditorView | undefined;
				if (cm && typeof cm.dispatch === "function") {
					cm.dispatch({ effects: [refreshPreviewEffect.of(null)] });
				}
			}
		});
	}
}