import type { DataAdapter } from "obsidian";
import { LOCALES, type ResolvedLocale } from "./locales";
import type { LocaleBundle } from "./localeShape";
import { bundled, translations } from "./messages";

function section(value: unknown): Record<string, unknown> {
	if (value === undefined) return {};
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected an object");
	return value as Record<string, unknown>;
}

function strings(value: unknown): Record<string, string> {
	const result: Record<string, string> = Object.create(null) as Record<string, string>;
	for (const [key, text] of Object.entries(section(value))) {
		if (typeof text !== "string" || !text.trim()) throw new Error("Expected a non-empty translation");
		result[key] = text;
	}
	return result;
}

function withOverrides(locale: ResolvedLocale, value: unknown): LocaleBundle {
	const base = bundled[locale];
	const data = section(value);
	const { settings, ...ui } = section(data.ui);
	const labels = strings(data.categories);
	const categories = { ...base.categories };
	for (const key of Object.keys(categories) as (keyof typeof categories)[]) {
		// Older overrides used Simplified Chinese labels instead of stable IDs.
		const legacy = bundled["zh-CN"].categories[key];
		categories[key] = labels[key] ?? labels[legacy] ?? categories[key];
	}
	return {
		ui: { ...base.ui, ...strings(ui), settings: { ...base.ui.settings, ...strings(settings) } },
		categories,
		entries: { ...base.entries, ...strings(data.entries) },
	};
}

/** Each load starts from the shipped translations, even after a deleted or broken override. */
export async function loadExternalLocaleOverrides(
	pluginDir: string,
	adapter: Pick<DataAdapter, "exists" | "read">,
) {
	const bundles = { ...bundled };
	const failed: string[] = [];
	for (const locale of LOCALES) {
		const path = pluginDir + "/locales/" + locale + ".json";
		try {
			if (await adapter.exists(path)) bundles[locale] = withOverrides(locale, JSON.parse(await adapter.read(path)));
		} catch {
			failed.push(path);
		}
	}
	return { messages: translations(bundles), failed };
}
