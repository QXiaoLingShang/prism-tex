import enLocale from "../../locales/en.json";
import jaLocale from "../../locales/ja.json";
import zhCnLocale from "../../locales/zh-CN.json";
import zhTwLocale from "../../locales/zh-TW.json";
import type { LatexEntry } from "../catalog/types";
import type { ResolvedLocale } from "./locales";

import type { LocaleBundle } from "./localeShape";

export type SettingsMessages = LocaleBundle["ui"]["settings"];

// JSON imports are unknown in compatibility builds. Contracts check every bundled key and value.
function readBundle(value: unknown): LocaleBundle {
	if (!value || typeof value !== "object" || !("ui" in value) || !("categories" in value) || !("entries" in value)) {
		throw new Error("Invalid bundled translation");
	}
	return value as LocaleBundle;
}

export const bundled: Record<ResolvedLocale, LocaleBundle> = {
	en: readBundle(enLocale), ja: readBundle(jaLocale), "zh-CN": readBundle(zhCnLocale), "zh-TW": readBundle(zhTwLocale),
};

export type Messages = LocaleBundle["ui"] & {
	categories: LocaleBundle["categories"];
	description: (entry: LatexEntry) => string;
};

function messagesFor(bundle: LocaleBundle, english: LocaleBundle): Messages {
	return {
		...bundle.ui,
		categories: bundle.categories,
		description(entry) {
			if (entry.category === "custom") return entry.description || bundle.ui.customDefaultDesc;
			return bundle.entries[entry.id] ?? english.entries[entry.id] ?? entry.description ?? entry.label;
		},
	};
}

export function translations(bundles = bundled) {
	const messages = new Map<ResolvedLocale, Messages>();
	return {
		getMessages: (locale: ResolvedLocale): Messages => {
			let value = messages.get(locale);
			if (!value) {
				value = messagesFor(bundles[locale], bundles.en);
				messages.set(locale, value);
			}
			return value;
		},
		searchDescriptions: (entry: LatexEntry): string[] => {
			const out = new Set(entry.description ? [entry.description] : []);
			for (const bundle of Object.values(bundles)) {
				const desc = entry.category === "custom" ? (entry.description || bundle.ui.customDefaultDesc) : bundle.entries[entry.id];
				if (desc) out.add(desc);
			}
			return [...out];
		},
	};
}
