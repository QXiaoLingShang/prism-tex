import {
	PluginSettingTab,
	Setting,
	requireApiVersion,
	type App,
	type SettingDefinitionControl,
	type SettingDefinitionItem,
} from "obsidian";
import { getMessages } from "../i18n/messages";
import type PrismTexPlugin from "../main";
import { renderMatrixKey } from "./matrixKeyControl";
import { buildSettingGroups } from "./settingGroups";
import { DEFAULT_SETTINGS, type LanguageSetting, type PreviewPosition, type PrismTexSettings } from "./settings";

type SettingKey = keyof PrismTexSettings;

type BooleanSettingKey = {
	[K in SettingKey]: PrismTexSettings[K] extends boolean ? K : never
}[SettingKey];

function isBooleanSettingKey(key: string): key is BooleanSettingKey {
	return isSettingKey(key) && typeof DEFAULT_SETTINGS[key] === "boolean";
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
	return Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key);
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
		let save: Promise<void>;
		if (key === "language" && isLanguageSetting(value)) {
			save = this.plugin.updateSetting(key, value);
		} else if (key === "previewPosition" && isPreviewPosition(value)) {
			save = this.plugin.updateSetting(key, value);
		} else if (key === "maxSuggestions" && typeof value === "number") {
			save = this.plugin.updateSetting(key, value);
		} else if (key === "customCommands" && typeof value === "string") {
			save = this.plugin.updateSetting(key, value);
		} else if (isBooleanSettingKey(key) && typeof value === "boolean") {
			save = this.plugin.updateSetting(key, value);
		} else {
			return;
		}

		if (key === "language") {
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
		if (key === "enableMatrixShortcuts" || key === "enableTabStops") {
			if (requireApiVersion("1.13.0")) this.refreshDomState();
			else this.renderSettings();
		}
		await save;
	}

	display(): void {
		this.renderSettings();
	}

	private buildSettingGroups(): ReturnType<typeof buildSettingGroups> {
		const messages = getMessages(this.plugin.getResolvedLocale()).settings;
		const settings = this.plugin.settings;
		return buildSettingGroups(messages, settings, (setting, key) => {
			renderMatrixKey(setting, key, settings, messages, value => {
				void this.plugin.updateSetting(key, value);
			});
		});
	}

	private renderSettings(): void {
		const { containerEl } = this;
		containerEl.empty();

		for (const group of this.buildSettingGroups()) {
			if (group.heading) {
				new Setting(containerEl).setName(group.heading).setHeading();
			}
			for (const item of group.items ?? []) {
				if (typeof item.visible === "function" && !item.visible()) continue;
				if ("control" in item && item.control) {
					this.renderImperativeControl(containerEl, item);
				} else if (item.render) {
					item.render(new Setting(containerEl).setName(item.name));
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
