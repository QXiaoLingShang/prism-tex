import { isQuickName } from "../math/completionRules";
import { defaultGridQuery, gridCompletion, gridName, isGridPrefix, parseGridQuery } from "../math/environments";
import { readCustomCommands } from "./customCommands";
import type { LatexEntry } from "./types";

export interface CatalogSource {
	entries: readonly LatexEntry[];
	shortcuts: ReadonlyArray<readonly [key: string, targetId: string]>;
}

export const DEFAULT_SHORTCUTS: CatalogSource["shortcuts"] = [
	["ff", "frac"], ["fr", "frac"], ["df", "dfrac"], ["tf", "tfrac"], ["sq", "sqrt"],
	["bin", "binom"], ["bb", "mathbb"], ["bf", "mathbf"], ["cal", "mathcal"], ["rm", "mathrm"],
	["oo", "infty"], ["@a", "alpha"], ["@b", "beta"], ["@g", "gamma"], ["@t", "theta"], ["@p", "pi"],
];

/** Resolve by stable identity once. Menu order and usage never participate in expansion. */
export function compileBindings(source: CatalogSource, customCommands = "") {
	const custom = readCustomCommands(customCommands, source.entries);
	const display = buildIndex(source, custom.entries);
	const inline = custom.entries.some(entry => entry.blockOnly)
		? buildIndex(source, custom.entries.filter(entry => !entry.blockOnly))
		: display;
	return {
		issues: custom.issues,
		has: (id: string) => display.has(id) || inline.has(id),
		forMath: (isInline: boolean) => isInline ? inline : display,
	};
}

function buildIndex(source: CatalogSource, customEntries: readonly LatexEntry[]) {
	const definitions = new Map<string, LatexEntry>();
	const direct = new Map<string, LatexEntry>();
	const shortcuts = new Map<string, LatexEntry>();
	const customKeys = new Set<string>();
	const reverse = new Map<string, string[]>();

	function register(entry: LatexEntry, override: boolean) {
		if (!override && definitions.has(entry.id)) throw new Error("Duplicate definition: " + entry.id);
		definitions.set(entry.id, entry);
		const key = entry.quickName ?? entry.id;
		if (entry.mode !== "command" || key === false) return;
		if (!isQuickName(key)) throw new Error("Invalid command binding: " + key);
		if (!override && direct.has(key)) throw new Error("Duplicate command: " + key);
		direct.set(key, entry);
		if (override) customKeys.add(key);
	}

	for (const entry of source.entries) register(entry, false);
	// A legacy name-only variant wins over the default signature, regardless of line order.
	for (const entry of customEntries) if (definitions.has(entry.id)) register(entry, true);
	for (const entry of customEntries) if (!definitions.has(entry.id)) register(entry, true);

	const grids = new Map<string, LatexEntry>();
	for (const entry of definitions.values()) {
		if (!entry.grid) continue;
		const key = entry.mode + ":" + entry.grid;
		if (grids.has(key)) throw new Error("Duplicate grid default: " + key);
		grids.set(key, entry);
	}

	const seen = new Set<string>();
	for (const [key, id] of source.shortcuts) {
		const target = definitions.get(id);
		if (!target || target.mode !== "command") throw new Error("Unknown shortcut target: " + id);
		if (seen.has(key)) throw new Error("Duplicate shortcut: " + key);
		seen.add(key);
		if (parseGridQuery(key) || isGridPrefix(key) || gridName(key)) throw new Error("Reserved grid shortcut: " + key);
		if (!isQuickName(key)) throw new Error("Invalid shortcut: " + key);
		const exact = direct.get(key);
		if (exact) {
			// A user's exact spelling takes precedence over a built-in short code.
			if (!customEntries.includes(exact)) throw new Error("Duplicate command: " + key);
			continue;
		}
		shortcuts.set(key, target);
		const keys = reverse.get(id) ?? [];
		keys.push(key);
		reverse.set(id, keys);
	}

	function gridDefault(query: string, mode: LatexEntry["mode"]) {
		const name = gridName(query);
		if (!name || query === "eye") return undefined;
		return grids.get(mode + ":" + name);
	}

	return {
		entries: Array.from(definitions.values()),
		has: (id: string) => definitions.has(id),
		shortcut: (key: string) => shortcuts.get(key),
		shortcutsFor: (entry: LatexEntry): readonly string[] => reverse.get(entry.id) ?? [],
		gridDefault,
		resolve(query: string, scope: "all" | "nested"): LatexEntry | undefined {
			// Only explicit shortcuts, personal bindings and sized grids interrupt navigation.
			if (scope === "nested" && !customKeys.has(query)) {
				return shortcuts.get(query) ?? gridCompletion(query, "command") ?? undefined;
			}
			const exact = direct.get(query) ?? shortcuts.get(query) ?? gridDefault(query, "command");
			if (exact) return exact;
			return gridCompletion(defaultGridQuery(query) ?? query, "command") ?? undefined;
		},
	};
}
