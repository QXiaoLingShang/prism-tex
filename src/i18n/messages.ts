import type { DataAdapter } from "obsidian";
import enLocale from "../../locales/en.json";
import jaLocale from "../../locales/ja.json";
import zhCnLocale from "../../locales/zh-CN.json";
import zhTwLocale from "../../locales/zh-TW.json";
import { LATEX_CATEGORIES, type LatexCategory, type LatexEntry } from "../catalog/types";
import type { LanguageSetting, ResolvedLocale } from "../settings/settings";

const SETTINGS_KEYS = [
	"structureDiagnosticsName", "structureDiagnosticsDesc",
	"headingGeneral", "languageName", "languageAuto", "languageZhCn", "languageZhTw",
	"languageEn", "languageJa", "headingPreview", "enableInlinePreviewName", "avoidMathBlocksName",
	"avoidMathBlocksDesc", "enableInlinePreviewDesc", "previewUnclosedName",
	"previewBlockName", "suppressDuplicateBlockName",
	"suppressDuplicateBlockDesc", "previewPositionName", "previewPositionDesc",
	"previewPositionAbove", "previewPositionBelow", "headingAutocomplete", "enableAutocompleteName",
	"enableAutocompleteDesc", "triggerBackslashName", "triggerBackslashDesc", "showDetailPanelName",
	"showDetailPanelDesc", "enableGhostTextName", "enableGhostTextDesc", "enableQuickInputName",
	"enableQuickInputDesc", "tabToAcceptName", "enableTabStopsName",
	"enableTabStopsDesc", "maxSuggestionsName", "headingCustom",
	"rulesDesc", "ruleTitle", "previewLabel", "noMatch", "cancel", "stopHint", "exitHint",
	"inputChoices", "inputNested", "inputRepeated", "inputVariable", "inputExit", "inputLimit", "inputOverlap",
	"ruleHelp", "templateGuide", "commandHelp", "fieldHelp", "descriptionHelp",
	"shortcutHelp", "bindBuiltin", "bindCustom", "disableBinding", "templateHelp",
	"defaultHelp", "zeroHelp", "disabledShortcut", "quickInputOff", "emptyTemplate",
	"editInput", "addExamples", "shortcutsName", "shortcutsDesc",
	"tryInput", "applyInput", "saveFailed", "loadFailed",
	"inputUnknown", "inputConflict", "inputInvalid", "inputPlaceholder",
	"invalidSaved", "addTemplate", "trigger", "templateBody",
	"numbering", "nativeNumbering", "zeroNumbering",
	"customCommandsName", "customCommandsDesc", "headingInput",
	"enterToAcceptName", "showTabStopsName", "showTabStopsDesc",
] as const;

const UI_KEYS = [
	"extraBrace", "extraEnd", "environmentMismatch", "unclosedInner",
	"pluginDisplayName", "commandTogglePreview", "commandToggleAutocomplete",
	"commandInsertRow", "commandInsertColumn", "commandExitGrid",
	"commandTriggerSuggest", "commandTogglePopups", "commandResumeGrid", "noticePreviewOn", "noticePreviewOff", "noticeAutocompleteOn",
	"noticeAutocompleteOff", "noticeCopied", "previewTitle", "previewTyping", "previewSyntaxPending",
	"previewRenderError", "previewCopyTitle", "suggestHeaderLabel", "suggestToggleDetail",
	"suggestInsertHint", "suggestAliasesLabel", "suggestTemplateLabel", "suggestFooterAccept",
	"suggestFooterNav", "suggestFooterClick", "customDefaultDesc",
] as const;

export type SettingsMessages = Record<typeof SETTINGS_KEYS[number], string>;

export interface UiMessages extends Record<typeof UI_KEYS[number], string> {
	settings: SettingsMessages;
}

export interface LocaleBundle {
	ui: UiMessages;
	categories: Record<LatexCategory, string>;
	entries: Record<string, string>;
}

export interface Messages extends UiMessages {
	categories: Record<LatexCategory, string>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringTable<K extends string>(value: unknown, keys: readonly K[]): value is Record<K, string> {
	return isRecord(value) && keys.every(key => typeof value[key] === "string");
}

function isUiMessages(value: unknown): value is UiMessages {
	return isRecord(value) && isStringTable(value.settings, SETTINGS_KEYS) && isStringTable(value, UI_KEYS);
}

function isBundle(value: unknown): value is LocaleBundle {
	return isRecord(value) && isUiMessages(value.ui) &&
		isStringTable(value.categories, LATEX_CATEGORIES) && isRecord(value.entries) &&
		Object.values(value.entries).every(entry => typeof entry === "string");
}

// Validate imported JSON and merged user translations at the same boundary.
function readBundle(value: unknown, locale: ResolvedLocale): LocaleBundle {
	if (!isBundle(value)) {
		throw new Error(`Invalid locale bundle: ${locale}`);
	}
	return value;
}

const DEFAULT_BUNDLES: Record<ResolvedLocale, LocaleBundle> = {
	en: readBundle(enLocale, "en"),
	"zh-CN": readBundle(zhCnLocale, "zh-CN"),
	"zh-TW": readBundle(zhTwLocale, "zh-TW"),
	ja: readBundle(jaLocale, "ja"),
};

function cloneBundle(bundle: LocaleBundle): LocaleBundle {
	return {
		ui: {
			...bundle.ui,
			settings: { ...bundle.ui.settings },
		},
		categories: { ...bundle.categories },
		entries: { ...bundle.entries },
	};
}

const activeBundles: Record<ResolvedLocale, LocaleBundle> = {
	en: cloneBundle(DEFAULT_BUNDLES.en),
	"zh-CN": cloneBundle(DEFAULT_BUNDLES["zh-CN"]),
	"zh-TW": cloneBundle(DEFAULT_BUNDLES["zh-TW"]),
	ja: cloneBundle(DEFAULT_BUNDLES.ja),
};

function withOverrides(locale: ResolvedLocale, value: unknown): LocaleBundle {
	const base = DEFAULT_BUNDLES[locale];
	const overrides = isRecord(value) ? value : {};
	const ui = isRecord(overrides.ui) ? overrides.ui : {};
	// Older translation files keyed categories by their Simplified Chinese labels.
	const categories: Record<string, unknown> = { ...base.categories };
	if (isRecord(overrides.categories)) {
		for (const key of LATEX_CATEGORIES) {
			const legacy = DEFAULT_BUNDLES["zh-CN"].categories[key];
			const source: string = key in overrides.categories ? key : legacy;
			if (source in overrides.categories) categories[key] = overrides.categories[source];
		}
	}
	return readBundle({
		ui: {
			...base.ui,
			...ui,
			settings: { ...base.ui.settings, ...(isRecord(ui.settings) ? ui.settings : {}) },
		},
		categories,
		entries: { ...base.entries, ...(isRecord(overrides.entries) ? overrides.entries : {}) },
	}, locale);
}

/**
 * Loads optional external JSON overrides from `<pluginDir>/locales/<locale>.json`
 * so users or translators can customize wording without rebuilding the plugin.
 */
export async function loadExternalLocaleOverrides(
	pluginDir: string,
	adapter: Pick<DataAdapter, "exists" | "read">,
): Promise<void> {
	const locales: ResolvedLocale[] = ["en", "zh-CN", "zh-TW", "ja"];
	for (const locale of locales) {
		const path = `${pluginDir}/locales/${locale}.json`;
		try {
			if (!(await adapter.exists(path))) {
				continue;
			}
			const raw = await adapter.read(path);
			activeBundles[locale] = withOverrides(locale, JSON.parse(raw));
		} catch {
			// Ignore malformed external override files and keep bundled defaults.
		}
	}
}

export function detectObsidianLocale(rawLang?: string): ResolvedLocale {
	const candidate = (
		rawLang ??
		(typeof navigator !== "undefined" ? navigator.language : "en")
	)
		.trim()
		.toLowerCase();

	if (candidate.startsWith("zh-tw") || candidate.startsWith("zh-hk") || candidate.startsWith("zh-hant")) {
		return "zh-TW";
	}
	if (candidate.startsWith("zh")) {
		return "zh-CN";
	}
	if (candidate.startsWith("ja")) {
		return "ja";
	}
	return "en";
}

export function resolveLocale(setting: LanguageSetting, rawObsidianLang?: string): ResolvedLocale {
	if (setting === "auto") {
		return detectObsidianLocale(rawObsidianLang);
	}
	return setting;
}

export function getMessages(locale: ResolvedLocale): Messages {
	const bundle = activeBundles[locale] ?? activeBundles.en;
	return {
		...bundle.ui,
		categories: bundle.categories,
	};
}

export function translateCategory(category: LatexCategory, locale: ResolvedLocale): string {
	const bundle = activeBundles[locale] ?? activeBundles.en;
	return bundle.categories[category] ?? activeBundles.en.categories[category] ?? category;
}

export function getEntryDescription(entry: LatexEntry, locale: ResolvedLocale): string {
	if (entry.category === "custom") {
		return entry.description || getMessages(locale).customDefaultDesc;
	}
	const bundle = activeBundles[locale] ?? activeBundles.en;
	return bundle.entries[entry.id] ?? activeBundles.en.entries[entry.id] ?? entry.description ?? entry.label;
}

export function getAllEntryDescriptions(entry: LatexEntry): string[] {
	const out = new Set(entry.description ? [entry.description] : []);
	for (const bundle of Object.values(activeBundles)) {
		const desc = entry.category === "custom" ? (entry.description || bundle.ui.customDefaultDesc) : bundle.entries[entry.id];
		if (desc) {
			out.add(desc);
		}
	}
	return Array.from(out);
}
