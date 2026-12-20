import type { Setting, SettingDefinitionControl, SettingDefinitionGroup } from "obsidian";
import type { SettingsMessages } from "../i18n/messages";
import { schema, type PrismTexSettings } from "./schema";

type SettingKey = keyof PrismTexSettings;

type SettingsGroup = Omit<SettingDefinitionGroup<SettingKey>, "items"> & {
	items: (SettingDefinitionControl<SettingKey> | {
		name: string;
		visible: () => boolean;
		render: (setting: Setting) => void;
	})[];
};

type ToggleKey = { [K in SettingKey]: PrismTexSettings[K] extends boolean ? K : never }[SettingKey];

function toggle(key: ToggleKey, name: string, desc?: string, visible?: () => boolean): SettingDefinitionControl<SettingKey> {
	return { name, desc, visible, control: { type: "toggle", key } };
}

export function buildSettingGroups(
	s: SettingsMessages,
	settings: PrismTexSettings,
	renderInput: (setting: Setting) => void,
): SettingsGroup[] {
	return [
		{
			type: "group",
			id: "general",
			heading: s.headingGeneral,
			items: [
				{
					name: s.languageName,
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
					name: s.headingCustom,
					visible: () => true,
					render: renderInput,
				},
				toggle("enableStructureDiagnostics", s.structureDiagnosticsName, s.structureDiagnosticsDesc),
			],
		},
		{
			type: "group",
			id: "preview",
			heading: s.headingPreview,
			items: [
				toggle("enableInlinePreview", s.enableInlinePreviewName, s.enableInlinePreviewDesc),
				toggle("previewUnclosedMath", s.previewUnclosedName, undefined, () => settings.enableInlinePreview),
				toggle("previewBlockMath", s.previewBlockName, undefined, () => settings.enableInlinePreview),
				toggle("suppressDuplicateBlockPreview", s.suppressDuplicateBlockName, s.suppressDuplicateBlockDesc, () => settings.enableInlinePreview && settings.previewBlockMath),
				{
					name: s.previewPositionName,
					visible: () => settings.enableInlinePreview,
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
				toggle("enableAutocomplete", s.enableAutocompleteName, s.enableAutocompleteDesc),
				toggle("triggerOnBackslashOnly", s.triggerBackslashName, s.triggerBackslashDesc, () => settings.enableAutocomplete),
				toggle("avoidMathBlocks", s.avoidMathBlocksName, s.avoidMathBlocksDesc),
				toggle("showDetailPanel", s.showDetailPanelName, s.showDetailPanelDesc),
				toggle("enableGhostText", s.enableGhostTextName, s.enableGhostTextDesc),
				toggle("tabToAccept", s.tabToAcceptName),
				toggle("enterToAccept", s.enterToAcceptName),
				{
					name: s.maxSuggestionsName,
					control: {
						type: "slider",
						key: "maxSuggestions",
						min: schema.maxSuggestions.min,
						max: schema.maxSuggestions.max,
						step: schema.maxSuggestions.step,
					},
				},
			],
		},
		{
			type: "group",
			id: "input",
			heading: s.headingInput,
			items: [
				toggle("enableQuickInput", s.enableQuickInputName, s.enableQuickInputDesc),
				toggle("enableTabStops", s.enableTabStopsName, s.enableTabStopsDesc),
				toggle("showTabStops", s.showTabStopsName, s.showTabStopsDesc, () => settings.enableTabStops),
			],
		},
	];
}
