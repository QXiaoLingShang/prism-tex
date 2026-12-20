export const LOCALES = ["zh-CN", "zh-TW", "en", "ja"] as const;
export type ResolvedLocale = typeof LOCALES[number];
export type LanguageSetting = "auto" | ResolvedLocale;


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
