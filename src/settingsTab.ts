import { PluginSettingTab, Setting, type App } from "obsidian";
import { getMessages } from "./i18n";
import type PrismTexPlugin from "./main";
import type { LanguageSetting, PreviewPosition } from "./settings";

export class LatexEnhancerSettingTab extends PluginSettingTab {
	plugin: PrismTexPlugin;

	constructor(app: App, plugin: PrismTexPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		this.renderSettings();
	}

	private renderSettings(): void {
		const { containerEl } = this;
		containerEl.empty();

		const msg = getMessages(this.plugin.getResolvedLocale());
		const s = msg.settings;

		new Setting(containerEl).setName(s.headingGeneral).setHeading();

		new Setting(containerEl)
			.setName(s.languageName)
			.setDesc(s.languageDesc)
			.addDropdown((dropdown) =>
				dropdown
					.addOption("auto", s.languageAuto)
					.addOption("zh-CN", s.languageZhCn)
					.addOption("zh-TW", s.languageZhTw)
					.addOption("en", s.languageEn)
					.addOption("ja", s.languageJa)
					.setValue(this.plugin.settings.language)
					.onChange(async (value) => {
						this.plugin.settings.language = value as LanguageSetting;
						await this.plugin.saveSettings();
						this.plugin.refreshActiveEditors();
						this.renderSettings();
					}),
			);

		new Setting(containerEl).setName(s.headingPreview).setHeading();

		new Setting(containerEl)
			.setName(s.enableInlinePreviewName)
			.setDesc(s.enableInlinePreviewDesc)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableInlinePreview)
					.onChange(async (value) => {
						this.plugin.settings.enableInlinePreview = value;
						await this.plugin.saveSettings();
						this.plugin.refreshActiveEditors();
					}),
			);

		new Setting(containerEl)
			.setName(s.previewUnclosedName)
			.setDesc(s.previewUnclosedDesc)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.previewUnclosedMath)
					.onChange(async (value) => {
						this.plugin.settings.previewUnclosedMath = value;
						await this.plugin.saveSettings();
						this.plugin.refreshActiveEditors();
					}),
			);

		new Setting(containerEl)
			.setName(s.previewBlockName)
			.setDesc(s.previewBlockDesc)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.previewBlockMath)
					.onChange(async (value) => {
						this.plugin.settings.previewBlockMath = value;
						await this.plugin.saveSettings();
						this.plugin.refreshActiveEditors();
					}),
			);

		new Setting(containerEl)
			.setName(s.suppressDuplicateBlockName)
			.setDesc(s.suppressDuplicateBlockDesc)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.suppressDuplicateBlockPreview)
					.onChange(async (value) => {
						this.plugin.settings.suppressDuplicateBlockPreview = value;
						await this.plugin.saveSettings();
						this.plugin.refreshActiveEditors();
					}),
			);

		new Setting(containerEl)
			.setName(s.previewPositionName)
			.setDesc(s.previewPositionDesc)
			.addDropdown((dropdown) =>
				dropdown
					.addOption("above", s.previewPositionAbove)
					.addOption("below", s.previewPositionBelow)
					.setValue(this.plugin.settings.previewPosition)
					.onChange(async (value) => {
						this.plugin.settings.previewPosition = value as PreviewPosition;
						await this.plugin.saveSettings();
						this.plugin.refreshActiveEditors();
					}),
			);

		new Setting(containerEl).setName(s.headingAutocomplete).setHeading();

		new Setting(containerEl)
			.setName(s.enableAutocompleteName)
			.setDesc(s.enableAutocompleteDesc)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableAutocomplete)
					.onChange(async (value) => {
						this.plugin.settings.enableAutocomplete = value;
						await this.plugin.saveSettings();
						this.plugin.refreshActiveEditors();
					}),
			);

		new Setting(containerEl)
			.setName(s.triggerBackslashName)
			.setDesc(s.triggerBackslashDesc)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.triggerOnBackslashOnly)
					.onChange(async (value) => {
						this.plugin.settings.triggerOnBackslashOnly = value;
						await this.plugin.saveSettings();
						this.plugin.refreshActiveEditors();
					}),
			);

		new Setting(containerEl)
			.setName(s.showDetailPanelName)
			.setDesc(s.showDetailPanelDesc)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showDetailPanel)
					.onChange(async (value) => {
						this.plugin.settings.showDetailPanel = value;
						await this.plugin.saveSettings();
						this.plugin.refreshActiveEditors();
					}),
			);

		new Setting(containerEl)
			.setName(s.enableGhostTextName)
			.setDesc(s.enableGhostTextDesc)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableGhostText)
					.onChange(async (value) => {
						this.plugin.settings.enableGhostText = value;
						await this.plugin.saveSettings();
						this.plugin.refreshActiveEditors();
					}),
			);

		new Setting(containerEl)
			.setName(s.tabToAcceptName)
			.setDesc(s.tabToAcceptDesc)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.tabToAccept)
					.onChange(async (value) => {
						this.plugin.settings.tabToAccept = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(s.enableTabStopsName)
			.setDesc(s.enableTabStopsDesc)
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableTabStops)
					.onChange(async (value) => {
						this.plugin.settings.enableTabStops = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(s.maxSuggestionsName)
			.setDesc(s.maxSuggestionsDesc)
			.addSlider((slider) =>
				slider
					.setLimits(5, 50, 5)
					.setValue(this.plugin.settings.maxSuggestions)
					.onChange(async (value) => {
						this.plugin.settings.maxSuggestions = value;
						await this.plugin.saveSettings();
						this.plugin.refreshActiveEditors();
					}),
			);

		new Setting(containerEl).setName(s.headingCustom).setHeading();

		const customSetting = new Setting(containerEl)
			.setName(s.customCommandsName)
			.setDesc(s.customCommandsDesc);

		customSetting.addTextArea((textArea) => {
			textArea
				.setValue(this.plugin.settings.customCommands)
				.onChange(async (value) => {
					this.plugin.settings.customCommands = value;
					this.plugin.catalog.reload(value);
					await this.plugin.saveSettings();
					this.plugin.refreshActiveEditors();
				});
			textArea.inputEl.rows = 8;
			textArea.inputEl.addClass("prismtex-custom-textarea");
		});
	}
}
