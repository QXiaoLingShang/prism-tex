import type { DataAdapter } from "obsidian";
import enLocale from "../locales/en.json";
import jaLocale from "../locales/ja.json";
import zhCnLocale from "../locales/zh-CN.json";
import zhTwLocale from "../locales/zh-TW.json";
import type { LatexCategory, LatexEntry } from "./data/types";
import type { LanguageSetting, ResolvedLocale } from "./settings";

export interface SettingsMessages {
	headingGeneral: string;
	languageName: string;
	languageDesc: string;
	languageAuto: string;
	languageZhCn: string;
	languageZhTw: string;
	languageEn: string;
	languageJa: string;
	headingPreview: string;
	enableInlinePreviewName: string;
	avoidMathBlocksName: string;
	avoidMathBlocksDesc: string;
	enableInlinePreviewDesc: string;
	previewUnclosedName: string;
	previewUnclosedDesc: string;
	previewBlockName: string;
	previewBlockDesc: string;
	suppressDuplicateBlockName: string;
	suppressDuplicateBlockDesc: string;
	previewPositionName: string;
	previewPositionDesc: string;
	previewPositionAbove: string;
	previewPositionBelow: string;
	headingAutocomplete: string;
	enableAutocompleteName: string;
	enableAutocompleteDesc: string;
	triggerBackslashName: string;
	triggerBackslashDesc: string;
	showDetailPanelName: string;
	showDetailPanelDesc: string;
	enableGhostTextName: string;
	enableGhostTextDesc: string;
	enableQuickInputName: string;
	enableQuickInputDesc: string;
	tabToAcceptName: string;
	tabToAcceptDesc: string;
	enableTabStopsName: string;
	enableTabStopsDesc: string;
	maxSuggestionsName: string;
	maxSuggestionsDesc: string;
	headingCustom: string;
	customCommandsName: string;
	customCommandsDesc: string;
	headingInput: string;
	headingMatrix: string;
	enableMatrixShortcutsName: string;
	enableMatrixShortcutsDesc: string;
	matrixRowKey: string;
	matrixColumnKey: string;
	matrixExitKey: string;
	keyUnset: string;
	keyRecord: string;
	keyReset: string;
	keyClear: string;
	keyInvalid: string;
	keyConflict: string;
	enterToAcceptName: string;
	showTabStopsName: string;
	showTabStopsDesc: string;
}

export interface UiMessages {
	pluginDisplayName: string;
	commandTogglePreview: string;
	commandToggleAutocomplete: string;
	commandTriggerSuggest: string;
	noticePreviewOn: string;
	noticePreviewOff: string;
	noticeAutocompleteOn: string;
	noticeAutocompleteOff: string;
	noticeCopied: string;
	previewTitle: string;
	previewTyping: string;
	previewSyntaxPending: string;
	previewRenderError: string;
	previewCopyTitle: string;
	suggestHeaderLabel: string;
	suggestToggleDetail: string;
	suggestInsertHint: string;
	suggestAliasesLabel: string;
	suggestTemplateLabel: string;
	suggestFooterAccept: string;
	suggestFooterNav: string;
	suggestFooterClick: string;
	suggestFooterDetail: string;
	customDefaultDesc: string;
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

const DEFAULT_BUNDLES: Record<ResolvedLocale, LocaleBundle> = {
	en: enLocale,
	"zh-CN": zhCnLocale,
	"zh-TW": zhTwLocale,
	ja: jaLocale,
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

function mergeBundle(base: LocaleBundle, override: Partial<LocaleBundle>): LocaleBundle {
	return {
		ui: {
			...base.ui,
			...(override.ui ?? {}),
			settings: {
				...base.ui.settings,
				...(override.ui?.settings ?? {}),
			},
		},
		categories: {
			...base.categories,
			...(override.categories ?? {}),
		},
		entries: {
			...base.entries,
			...(override.entries ?? {}),
		},
	};
}

/**
 * Loads optional external JSON overrides from `<pluginDir>/locales/<locale>.json`
 * so users or translators can customize wording without rebuilding the plugin.
 */
export async function loadExternalLocaleOverrides(
	pluginDir: string,
	adapter: DataAdapter,
): Promise<void> {
	const locales: ResolvedLocale[] = ["en", "zh-CN", "zh-TW", "ja"];
	for (const locale of locales) {
		const path = `${pluginDir}/locales/${locale}.json`;
		try {
			if (!(await adapter.exists(path))) {
				continue;
			}
			const raw = await adapter.read(path);
			const parsed = JSON.parse(raw) as Partial<LocaleBundle>;
			if (parsed && typeof parsed === "object") {
				activeBundles[locale] = mergeBundle(DEFAULT_BUNDLES[locale], parsed);
			}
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
	if (entry.category === "自定义") {
		return entry.description;
	}
	const bundle = activeBundles[locale] ?? activeBundles.en;
	return bundle.entries[entry.id] ?? activeBundles.en.entries[entry.id] ?? entry.description;
}

export function getAllEntryDescriptions(entry: LatexEntry): string[] {
	const out = new Set<string>([entry.description]);
	for (const bundle of Object.values(activeBundles)) {
		const desc = bundle.entries[entry.id];
		if (desc) {
			out.add(desc);
		}
	}
	return Array.from(out);
}
