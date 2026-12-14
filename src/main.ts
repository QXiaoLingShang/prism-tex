import { type Modifier, MarkdownView, Notice, Plugin, getLanguage, moment, requireApiVersion } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { MATRIX_ACTIONS, MATRIX_KEYS } from "./matrixShortcuts";
import { LatexCatalog } from "./data/latexCatalog";
import {
	createInlineMathPreviewExtension,
	refreshPreviewEffect,
} from "./editor/inlineMathPreview";
import { createTabStopExtension, gridKey } from "./editor/tabStops";
import {
	createVscodeSuggestExtension,
	isVscodeSuggestOpen,
	refreshSuggestEffect,
	triggerSuggestOnView,
} from "./editor/vscodeSuggest";
import { getMessages, loadExternalLocaleOverrides, resolveLocale } from "./i18n";
import { clearPreviewCache, ensureMathJaxReady } from "./math/mathRenderer";
import {
	DEFAULT_SETTINGS,
	readSettings,
	type PrismTexSettings,
	type ResolvedLocale,
} from "./settings";
import { PrismTexSettingTab } from "./settingsTab";

function getEditorView(view: MarkdownView): EditorView | undefined {
	// @ts-expect-error -- Obsidian exposes CodeMirror 6 EditorView on `editor.cm`.
	const cm: unknown = view.editor.cm;
	if (cm && typeof cm === "object" && "dispatch" in cm && "state" in cm) {
		return cm as EditorView;
	}
	return undefined;
}

export default class PrismTexPlugin extends Plugin {
	settings: PrismTexSettings = { ...DEFAULT_SETTINGS };
	catalog!: LatexCatalog;
	bindMatrixKeys!: () => void;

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

		this.registerEditorExtension([
			createInlineMathPreviewExtension({
				getSettings: () => this.settings,
				getLocale: () => this.getResolvedLocale(),
			}),
			createVscodeSuggestExtension({
				getSettings: () => this.settings,
				getLocale: () => this.getResolvedLocale(),
				catalog: this.catalog,
			}),
			createTabStopExtension(
				() => this.settings,
				(view) => isVscodeSuggestOpen(view.state),
			),
		]);

		// Modified shortcuts such as Ctrl+Enter can reach Obsidian before CodeMirror.
		const unbind: (() => void)[] = [];
		const clearBindings = () => unbind.splice(0).forEach(remove => remove());
		this.bindMatrixKeys = () => {
			clearBindings();
			const view = this.app.workspace.getActiveViewOfType(MarkdownView);
			const scope = requireApiVersion("1.5.7") ? view?.scope : null;
			if (!view || !scope || !this.settings.enableMatrixShortcuts) return;
			for (const name of MATRIX_KEYS) {
				const chord = this.settings[name];
				const parts = chord.split("+");
				const key = parts.pop();
				if (!key || !parts.length) continue;
				const handler = scope.register(parts as Modifier[], key, (event) => {
					const cm = getEditorView(view);
					if (cm && !event.isComposing && !event.getModifierState("AltGraph") &&
						event.composedPath().includes(cm.contentDOM) && gridKey(cm, MATRIX_ACTIONS[name])) {
						return false;
					}
					return undefined;
				});
				unbind.push(() => scope.unregister(handler));
			}
		};
		this.registerEvent(this.app.workspace.on("active-leaf-change", this.bindMatrixKeys));
		this.register(clearBindings);
		this.app.workspace.onLayoutReady(this.bindMatrixKeys);

		this.addCommand({
			id: "toggle-inline-math-preview",
			name: msg.commandTogglePreview,
			callback: async () => {
				this.settings.enableInlinePreview = !this.settings.enableInlinePreview;
				await this.saveSettings();
				this.refreshActiveEditors();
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
				this.settings.enableAutocomplete = !this.settings.enableAutocomplete;
				await this.saveSettings();
				this.refreshActiveEditors();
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

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	refreshActiveEditors(): void {
		this.app.workspace.iterateAllLeaves((leaf) => {
			if (leaf.view instanceof MarkdownView) {
				const cm = getEditorView(leaf.view);
				if (cm) {
					cm.dispatch({
						effects: [
							refreshPreviewEffect.of(null),
							refreshSuggestEffect.of(null),
						],
					});
				}
			}
		});
	}
}
