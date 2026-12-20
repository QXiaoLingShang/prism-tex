import {
	PluginSettingTab,
	Setting,
	requireApiVersion,
	type App,
	type Plugin,
	type SettingDefinitionControl,
	type SettingDefinitionItem,
} from "obsidian";
import type { MathRenderer } from "../ui/mathRenderer";
import type { Messages } from "../i18n/messages";
import type { CatalogInput } from "../catalog/types";
import { InputModal } from "./rules/inputModal";
import { buildSettingGroups } from "./settingGroups";
import { isSettingKey, isControlKey, isControlValue, type ControlKey, type PrismTexSettings } from "./schema";

type SettingKey = keyof PrismTexSettings;

interface SettingsHost extends Plugin {
	readonly renderer: MathRenderer;
	settings: PrismTexSettings;
	getMessages(): Messages;
	updateSetting<K extends ControlKey>(key: K, value: PrismTexSettings[K]): Promise<boolean>;
	updateInput(input: CatalogInput): Promise<void>;
}

export class PrismTexSettingTab extends PluginSettingTab {
	plugin: SettingsHost;

	constructor(app: App, plugin: SettingsHost) {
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
		if (!isControlKey(key) || !isControlValue(key, value)) return;
		const saved = await this.plugin.updateSetting(key, value);
		if (!saved || key === "language") {
			if (requireApiVersion("1.13.0")) {
				// Obsidian preserves the focused row on update, including stale control values.
				const focused = this.containerEl.ownerDocument.activeElement;
				if (focused && this.containerEl.contains(focused)) {
					(focused as HTMLElement).blur();
				}
				this.update();
			} else {
				this.renderSettings();
			}
		} else if (key === "enableTabStops" || key === "enableInlinePreview"
			|| key === "previewBlockMath" || key === "enableAutocomplete") {
			if (requireApiVersion("1.13.0")) this.refreshDomState();
			else this.renderSettings();
		}
	}

	display(): void {
		this.renderSettings();
	}

	private buildSettingGroups(): ReturnType<typeof buildSettingGroups> {
		const messages = this.plugin.getMessages().settings;
		const settings = this.plugin.settings;
		return buildSettingGroups(messages, settings, setting => {
			setting.setDesc(messages.rulesDesc).addButton(button => button
				.setButtonText(messages.editInput)
				.onClick(() => new InputModal(this.app, settings, messages, input => this.plugin.updateInput(input), this.plugin.renderer).open()));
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
		}
	}
}
