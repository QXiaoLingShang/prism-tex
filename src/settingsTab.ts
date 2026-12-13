import { PluginSettingTab, Setting, type App } from "obsidian";
import type LatexEnhancerPlugin from "./main";
import type { PreviewPosition } from "./settings";

export class LatexEnhancerSettingTab extends PluginSettingTab {
	plugin: LatexEnhancerPlugin;

	constructor(app: App, plugin: LatexEnhancerPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl).setName("行内公式实时预览").setHeading();

		new Setting(containerEl)
			.setName("开启行内公式实时悬浮预览")
			.setDesc("光标进入行内公式 $...$ 时，在编辑器旁实时渲染公式预览卡片。")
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
			.setName("未闭合公式实时预览")
			.setDesc("刚输入开头的 $ 且尚未补全闭合 $ 时，也实时预览当前输入内容。")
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
			.setName("块级公式 $$...$$ 也显示悬浮预览")
			.setDesc("开启后，光标处于源码模式或 $$...$$ 块内时也会显示实时预览卡片。")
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
			.setName("预览卡片位置")
			.setDesc("默认显示在公式上方，可避免遮挡下方弹出的自动补全列表。")
			.addDropdown((dropdown) =>
				dropdown
					.addOption("above", "公式上方（推荐）")
					.addOption("below", "公式下方")
					.setValue(this.plugin.settings.previewPosition)
					.onChange(async (value) => {
						this.plugin.settings.previewPosition = value as PreviewPosition;
						await this.plugin.saveSettings();
						this.plugin.refreshActiveEditors();
					}),
			);

		new Setting(containerEl).setName("自动补全与 tab 导航").setHeading();

		new Setting(containerEl)
			.setName("开启 LaTeX 自动补全弹窗")
			.setDesc("在公式内输入 \\ 或 \\begin{ 时弹出候选项，右侧实时预览效果并支持鼠标点击选中。")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableAutocomplete)
					.onChange(async (value) => {
						this.plugin.settings.enableAutocomplete = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("仅在输入反斜杠 \\ 时触发")
			.setDesc("关闭后，在公式内连续输入 2 个以上英文字母也可触发命令联想。")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.triggerOnBackslashOnly)
					.onChange(async (value) => {
						this.plugin.settings.triggerOnBackslashOnly = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("支持 tab 键确认补全")
			.setDesc("补全弹窗打开时，按 tab（或 enter / 鼠标点击）插入当前高亮项。")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.tabToAccept)
					.onChange(async (value) => {
						this.plugin.settings.tabToAccept = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("支持占位符 tab 跳转")
			.setDesc("插入带参数模板（如 \\frac{}{}）后，按 tab / shift+tab 在参数间快速跳转。")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableTabStops)
					.onChange(async (value) => {
						this.plugin.settings.enableTabStops = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("最大候选数量")
			.setDesc("自动补全列表最多显示的条目数量（5 - 50）。")
			.addSlider((slider) =>
				slider
					.setLimits(5, 50, 5)
					.setValue(this.plugin.settings.maxSuggestions)
					.onChange(async (value) => {
						this.plugin.settings.maxSuggestions = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl).setName("自定义命令与片段").setHeading();

		const customSetting = new Setting(containerEl)
			.setName("自定义补全列表")
			.setDesc("每行一条，格式: \\命令 = 展开模板 | 说明。可用 $1, $2 作为跳转占位符，$0 为结束位置。");

		customSetting.addTextArea((textArea) => {
			textArea
				.setValue(this.plugin.settings.customCommands)
				.onChange(async (value) => {
					this.plugin.settings.customCommands = value;
					this.plugin.catalog.reload(value);
					await this.plugin.saveSettings();
				});
			textArea.inputEl.rows = 8;
			textArea.inputEl.addClass("latex-enhancer-custom-textarea");
		});
	}
}