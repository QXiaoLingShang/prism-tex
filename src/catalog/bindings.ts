import { isQuickName, isShortcutKey } from "../math/completionRules";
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

export interface CatalogInput {
	customCommands: string;
	customShortcuts: string;
	inputFormat: "legacy" | "v2";
}

export interface ShortcutIssue {
	line: number;
	code: "invalid" | "duplicate" | "reserved" | "unknown" | "conflict";
	previousLine?: number;
}

/** Resolve targets by ID, never by alias, translated label or current menu rank. */
function readShortcuts(raw: string, entries: readonly LatexEntry[]) {
	const targets = new Map<string, string | null>();
	const commands = new Map<string, LatexEntry>();
	const direct = new Set<string>();
	for (const entry of entries) {
		if (entry.mode !== "command") continue;
		commands.set(entry.id, entry);
		const key = entry.quickName ?? entry.id;
		if (key) direct.add(key);
	}
	const issues: ShortcutIssue[] = [];
	const seen = new Map<string, number>();
	for (const [index, source] of raw.split(/\r\n?|\n/).entries()) {
		const rule = source.trim();
		if (!rule || rule.startsWith("#")) continue;
		const line = index + 1;
		const match = /^([^\s=]+)\s*=\s*\\?([^\s=]+)$/.exec(rule);
		const key = match?.[1];
		const name = match?.[2];
		if (!key || !name) {
			issues.push({ line, code: "invalid" });
			continue;
		}
		const previousLine = seen.get(key);
		seen.set(key, line);
		const target = commands.get(name) ?? commands.get("custom:" + name);
		if (previousLine) issues.push({ line, code: "duplicate", previousLine });
		else if (gridName(key) || parseGridQuery(key) || isGridPrefix(key)) issues.push({ line, code: "reserved" });
		else if (!isShortcutKey(key)) issues.push({ line, code: "invalid" });
		else if (name === "-") targets.set(key, null);
		else if (direct.has(key) || (commands.has("custom:" + key) && commands.get("custom:" + key) !== target)) {
			issues.push({ line, code: "conflict" });
		} else if (!target) issues.push({ line, code: "unknown" });
		else targets.set(key, target.id);
	}
	return { targets, issues };
}

export function compileBindings(source: CatalogSource, input: string | CatalogInput = "") {
	const config = typeof input === "string" ? { customCommands: input, customShortcuts: "", inputFormat: "v2" } : input;
	const custom = readCustomCommands(config.customCommands, source.entries, config.inputFormat === "legacy");
	const shortcuts = readShortcuts(config.customShortcuts, [...source.entries, ...custom.entries]);
	const display = buildIndex(source, custom.entries, shortcuts.targets);
	const inline = custom.entries.some(entry => entry.blockOnly)
		? buildIndex(source, custom.entries.filter(entry => !entry.blockOnly), shortcuts.targets)
		: display;
	return {
		issues: custom.issues,
		overrides: custom.overrides,
		shortcutIssues: shortcuts.issues,
		has: (id: string) => display.has(id) || inline.has(id),
		forMath: (isInline: boolean) => isInline ? inline : display,
	};
}

function buildIndex(source: CatalogSource, customEntries: readonly LatexEntry[], targets: Map<string, string | null>) {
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
		if (!targets.has(key)) shortcuts.set(key, target);
	}
	for (const [key, id] of targets) {
		const target = id && definitions.get(id);
		if (target) shortcuts.set(key, target);
	}
	for (const [key, target] of shortcuts) {
		const keys = reverse.get(target.id) ?? [];
		keys.push(key);
		reverse.set(target.id, keys);
	}

	function gridDefault(query: string, mode: LatexEntry["mode"]) {
		const name = gridName(query);
		if (!name || query === "eye") return undefined;
		return grids.get(mode + ":" + name);
	}

	return {
		entries: Array.from(definitions.values()),
		has: (id: string) => definitions.has(id),
		acceptsName: (key: string, bare: boolean) =>
			shortcuts.has(key) || (!bare && definitions.has("custom:" + key)),
		shortcut: (key: string) => shortcuts.get(key),
		shortcutsFor: (entry: LatexEntry): readonly string[] => reverse.get(entry.id) ?? [],
		gridDefault,
		resolve(query: string, scope: "all" | "nested"): LatexEntry | undefined {
			// Only explicit shortcuts, personal bindings and sized grids interrupt navigation.
			if (scope === "nested" && !customKeys.has(query)) {
				return shortcuts.get(query) ?? gridCompletion(query, "command") ?? undefined;
			}
			if (targets.get(query) === null) return undefined;
			const exact = direct.get(query) ?? shortcuts.get(query) ?? gridDefault(query, "command");
			if (exact) return exact;
			return gridCompletion(defaultGridQuery(query) ?? query, "command") ?? undefined;
		},
	};
}
