import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LATEX_CATEGORIES } from "../../src/catalog/types.ts";
import { BUILTIN_LATEX_ENTRIES } from "../../src/catalog/latexCatalog.ts";
import { locales } from "../fixtures/locales.ts";

function flattenKeys(obj: Record<string, unknown>, prefix = ""): string[] {
	const keys: string[] = [];
	for (const [k, v] of Object.entries(obj)) {
		const path = prefix ? `${prefix}.${k}` : k;
		if (v && typeof v === "object" && !Array.isArray(v)) {
			keys.push(...flattenKeys(v as Record<string, unknown>, path));
		} else {
			assert.equal(typeof v, "string", path);
			assert.ok(String(v).trim(), path);
			keys.push(path);
		}
	}
	return keys.sort();
}

describe("Translation keys", () => {
	test("all externalized locale JSON files match en.json schema and cover all built-in entries", () => {
		const enJson = JSON.parse(readFileSync("locales/en.json", "utf8")) as Record<string, unknown>;
		const enUiKeys = flattenKeys(enJson.ui as Record<string, unknown>);
		const enCatKeys = flattenKeys(enJson.categories as Record<string, unknown>);
		assert.deepEqual(enCatKeys, [...LATEX_CATEGORIES].sort());
		const enEntryKeys = flattenKeys(enJson.entries as Record<string, unknown>);

		for (const builtin of BUILTIN_LATEX_ENTRIES) {
			assert.ok(
				enEntryKeys.includes(builtin.id),
				`locales/en.json is missing entry translation for "${builtin.id}"`,
			);
		}

		for (const locale of locales.filter(key => key !== "en")) {
			const data = JSON.parse(readFileSync(`locales/${locale}.json`, "utf8")) as Record<string, unknown>;
			assert.deepEqual(flattenKeys(data.ui as Record<string, unknown>), enUiKeys);
			assert.deepEqual(flattenKeys(data.categories as Record<string, unknown>), enCatKeys);
			assert.deepEqual(flattenKeys(data.entries as Record<string, unknown>), enEntryKeys);
		}
	});
});
