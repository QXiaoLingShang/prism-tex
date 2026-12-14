import {
	PluginSettingTab,
	Setting,
	requireApiVersion,
	type App,
	type SettingDefinitionControl,
	type SettingDefinitionGroup,
	type SettingDefinitionItem,
} from "obsidian";
import { getMessages } from "./i18n";
import type PrismTexPlugin from "./main";
import type { LanguageSetting, PreviewPosition, PrismTexSettings } from "./settings";

type SettingKey = keyof PrismTexSettings;

type BooleanSettingKey =
	| "avoidMathBlocks"
	| "enableInlinePreview"
	| "previewUnclosedMath"
	| "previewBlockMath"
	| "suppressDuplicateBlockPreview"
	| "enableAutocomplete"
	| "triggerOnBackslashOnly"
	| "showDetailPanel"
	| "enableGhostText"
	| "enableQuickInput"
	| "tabToAccept"
	| "enableTabStops";

const BOOLEAN_KEYS = new Set<BooleanSettingKey>([
	"avoidMathBlocks",
	"enableInlinePreview",
	"previewUnclosedMath",
	"previewBlockMath",
	"suppressDuplicateBlockPreview",
	"enableAutocomplete",
	"triggerOnBackslashOnly",
	"showDetailPanel",
	"enableGhostText",
	"enableQuickInput",
	"tabToAccept",
	"enableTabStops",
]);

function isBooleanSettingKey(key: string): key is BooleanSettingKey {
	return BOOLEAN_KEYS.has(key as BooleanSettingKey);
}

function isLanguageSetting(value: unknown): value is LanguageSetting {
	return (
		value === "auto" ||
		value === "zh-CN" ||
		value === "zh-TW" ||
		value === "en" ||
		value === "ja"
	);
}

function isPreviewPosition(value: unknown): value is PreviewPosition {
	return value === "above" || value === "below";
}

function isSettingKey(key: string): key is SettingKey {
	return (
		key === "language" ||
		key === "previewPosition" ||
		key === "maxSuggestions" ||
		key === "customCommands" ||
		isBooleanSettingKey(key)
	);
}

export class PrismTexSettingTab extends PluginSettingTab {
	plugin: PrismTexPlugin;

	constructor(app: App, plugin: PrismTexPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem<SettingKey>[] {
		return this.buildSettingGroups();
	}

	getControlValue(key: string): unknown {
		if (isSettingKey(key)) {
			return this.plugin.settings[key];
		}
		return undefined;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		let languageChanged = false;
		let affectsEditors = true;

		if (key === "language" && isLanguageSetting(value)) {
			this.plugin.settings.language = value;
			languageChanged = true;
		} else if (key === "previewPosition" && isPreviewPosition(value)) {
			this.plugin.settings.previewPosition = value;
		} else if (key === "maxSuggestions" && typeof value === "number") {
			this.plugin.settings.maxSuggestions = value;
		} else if (key === "customCommands" && typeof value === "string") {
			this.plugin.settings.customCommands = value;
			this.plugin.catalog.reload(value);
		} else if (isBooleanSettingKey(key) && typeof value === "boolean") {
			this.plugin.settings[key] = value;
			affectsEditors = key !== "tabToAccept" && key !== "enableTabStops";
		} else {
			return;
		}

		if (affectsEditors) {
			this.plugin.refreshActiveEditors();
		}
		if (languageChanged) {
			if (requireApiVersion("1.13.0")) {
				// Obsidian preserves the focused row on update. Release the
				// locale picker so its own label and options get translated too.
				const focused = this.containerEl.ownerDocument.activeElement;
				if (focused?.tagName === "SELECT" && this.containerEl.contains(focused)) {
					(focused as HTMLSelectElement).blur();
				}
				this.update();
			} else {
				this.renderSettings();
			}
		}
		await this.plugin.saveSettings();
	}

	display(): void {
		this.renderSettings();
	}

	private buildSettingGroups(): SettingDefinitionGroup<SettingKey>[] {
		const s = getMessages(this.plugin.getResolvedLocale()).settings;

		return [
			{
				type: "group",
				id: "general",
				heading: s.headingGeneral,
				items: [
					{
						name: s.languageName,
						desc: s.languageDesc,
						control: {
							type: "dropdown",
							key: "language",
							options: {
								auto: s.languageAuto,
								"zh-CN": s.languageZhCn,
								"zh-TW": s.languageZhTw,
								en: s.languageEn,
								ja: s.languageJa,
							},
						},
					},
					{
						name: s.avoidMathBlocksName,
						desc: s.avoidMathBlocksDesc,
						control: { type: "toggle", key: "avoidMathBlocks" },
					},
				],
			},
			{
				type: "group",
				id: "preview",
				heading: s.headingPreview,
				items: [
					{
						name: s.enableInlinePreviewName,
						desc: s.enableInlinePreviewDesc,
						control: { type: "toggle", key: "enableInlinePreview" },
					},
					{
						name: s.previewUnclosedName,
						desc: s.previewUnclosedDesc,
						control: { type: "toggle", key: "previewUnclosedMath" },
					},
					{
						name: s.previewBlockName,
						desc: s.previewBlockDesc,
						control: { type: "toggle", key: "previewBlockMath" },
					},
					{
						name: s.suppressDuplicateBlockName,
						desc: s.suppressDuplicateBlockDesc,
						control: { type: "toggle", key: "suppressDuplicateBlockPreview" },
					},
					{
						name: s.previewPositionName,
						desc: s.previewPositionDesc,
						control: {
							type: "dropdown",
							key: "previewPosition",
							options: {
								above: s.previewPositionAbove,
								below: s.previewPositionBelow,
							},
						},
					},
				],
			},
			{
				type: "group",
				id: "autocomplete",
				heading: s.headingAutocomplete,
				items: [
					{
						name: s.enableAutocompleteName,
						desc: s.enableAutocompleteDesc,
						control: { type: "toggle", key: "enableAutocomplete" },
					},
					{
						name: s.triggerBackslashName,
						desc: s.triggerBackslashDesc,
						control: { type: "toggle", key: "triggerOnBackslashOnly" },
					},
					{
						name: s.showDetailPanelName,
						desc: s.showDetailPanelDesc,
						control: { type: "toggle", key: "showDetailPanel" },
					},
					{
						name: s.enableGhostTextName,
						desc: s.enableGhostTextDesc,
						control: { type: "toggle", key: "enableGhostText" },
					},
					{
						name: s.tabToAcceptName,
						desc: s.tabToAcceptDesc,
						control: { type: "toggle", key: "tabToAccept" },
					},
					{
						name: s.enableQuickInputName,
						desc: s.enableQuickInputDesc,
						control: { type: "toggle", key: "enableQuickInput" },
					},
					{
						name: s.enableTabStopsName,
						desc: s.enableTabStopsDesc,
						control: { type: "toggle", key: "enableTabStops" },
					},
					{
						name: s.maxSuggestionsName,
						desc: s.maxSuggestionsDesc,
						control: {
							type: "slider",
							key: "maxSuggestions",
							min: 5,
							max: 50,
							step: 5,
						},
					},
				],
			},
			{
				type: "group",
				id: "custom",
				heading: s.headingCustom,
				cls: "prismtex-custom-group",
				items: [
					{
						name: s.customCommandsName,
						desc: s.customCommandsDesc,
						control: {
							type: "textarea",
							key: "customCommands",
							rows: 8,
						},
					},
				],
			},
		];
	}

	private renderSettings(): void {
		const { containerEl } = this;
		containerEl.empty();

		for (const group of this.buildSettingGroups()) {
			if (group.heading) {
				new Setting(containerEl).setName(group.heading).setHeading();
			}
			for (const item of group.items ?? []) {
				if ("control" in item && item.control) {
					this.renderImperativeControl(containerEl, item);
				}
			}
		}
	}

	private renderImperativeControl(
		containerEl: HTMLElement,
		item: SettingDefinitionControl<SettingKey>,
	): void {
		const setting = new Setting(containerEl).setName(item.name);
		if (item.desc) {
			setting.setDesc(item.desc);
		}

		const { control } = item;
		switch (control.type) {
			case "dropdown":
				setting.addDropdown((dropdown) => {
					for (const [optKey, optLabel] of Object.entries(control.options)) {
						dropdown.addOption(optKey, optLabel);
					}
					const current = this.getControlValue(control.key);
					dropdown
						.setValue(typeof current === "string" ? current : "")
						.onChange(async (value) => {
							await this.setControlValue(control.key, value);
						});
				});
				break;
			case "toggle":
				setting.addToggle((toggle) =>
					toggle
						.setValue(Boolean(this.getControlValue(control.key)))
						.onChange(async (value) => {
							await this.setControlValue(control.key, value);
						}),
				);
				break;
			case "slider":
				setting.addSlider((slider) =>
					slider
						.setLimits(control.min, control.max, control.step)
						.setValue(Number(this.getControlValue(control.key)))
						.onChange(async (value) => {
							await this.setControlValue(control.key, value);
						}),
				);
				break;
			case "textarea":
				setting.addTextArea((textArea) => {
					const current = this.getControlValue(control.key);
					textArea
						.setValue(typeof current === "string" ? current : "")
						.onChange(async (value) => {
							await this.setControlValue(control.key, value);
						});
					textArea.inputEl.rows = control.rows ?? 8;
					textArea.inputEl.addClass("prismtex-custom-textarea");
				});
				break;
		}
	}
}
