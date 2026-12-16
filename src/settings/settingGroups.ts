import type { Setting, SettingDefinitionControl, SettingDefinitionGroup } from "obsidian";
import type { SettingsMessages } from "../i18n/messages";
import { MATRIX_KEYS, type MatrixKey } from "./matrixShortcuts";
import type { PrismTexSettings } from "./settings";

type SettingKey = keyof PrismTexSettings;

type SettingsGroup = Omit<SettingDefinitionGroup<SettingKey>, "items"> & {
	items: (SettingDefinitionControl<SettingKey> | {
		name: string;
		visible: () => boolean;
		render: (setting: Setting) => void;
	})[];
};

export function buildSettingGroups(
	s: SettingsMessages,
	settings: PrismTexSettings,
	renderMatrixKey: (setting: Setting, key: MatrixKey) => void,
): SettingsGroup[] {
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
					name: s.enterToAcceptName,
					control: { type: "toggle", key: "enterToAccept" },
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
			id: "input",
			heading: s.headingInput,
			items: [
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
					name: s.showTabStopsName,
					desc: s.showTabStopsDesc,
					control: { type: "toggle", key: "showTabStops" },
					visible: () => settings.enableTabStops,
				},
			],
		},
		{
			type: "group",
			id: "matrix",
			heading: s.headingMatrix,
			items: [
				{
					name: s.enableMatrixShortcutsName,
					desc: s.enableMatrixShortcutsDesc,
					control: { type: "toggle", key: "enableMatrixShortcuts" },
				},
				...MATRIX_KEYS.map(key => ({
					name: s[key],
					visible: () => settings.enableMatrixShortcuts,
					render: (setting: Setting) => renderMatrixKey(setting, key),
				})),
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
