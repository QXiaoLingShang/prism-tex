export const LOCALES = ["zh-CN", "zh-TW", "en", "ja"] as const;
export type ResolvedLocale = typeof LOCALES[number];
export type LanguageSetting = "auto" | ResolvedLocale;
