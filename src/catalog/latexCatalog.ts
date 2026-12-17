import { compileBindings, DEFAULT_SHORTCUTS, type CatalogSource } from "./bindings";
import { gridCompletion, gridSuggestions } from "../math/environments";
import { getAllEntryDescriptions } from "../i18n/messages";
import type { CompletionMode } from "../math/completionRules";
import { BUILTIN_STRUCTURE_ENTRIES } from "./builtinStructures";
import { BUILTIN_SYMBOL_ENTRIES } from "./builtinSymbols";
import type { CatalogInput, LatexEntry, LatexSearchResult } from "./types";

export type { LatexCategory, LatexEntry, LatexSearchResult } from "./types";

export const BUILTIN_LATEX_ENTRIES: LatexEntry[] = [
	...BUILTIN_STRUCTURE_ENTRIES,
	...BUILTIN_SYMBOL_ENTRIES,
];

export interface RankedLatexEntry {
	entry: LatexEntry;
	score: number;
	/** Matched character indices within `entry.label` (VS Code `IMatch` style). */
	matchIndices: number[];
}

function getMatchName(entry: LatexEntry): string {
	if (entry.mode === "env") {
		return entry.label;
	}
	return entry.label.replace(/^\\/, "").replace(/[_^{([\]]+.*$/, "");
}

function computeFuzzyMatch(
	query: string,
	label: string,
	nameStartOffset: number,
	nameLen: number,
): { score: number; indices: number[] } | null {
	if (!query) {
		return { score: 1, indices: [] };
	}
	const lowerName = label.slice(nameStartOffset, nameStartOffset + nameLen).toLowerCase();
	const indices: number[] = [];
	let qi = 0;
	let consecutive = 0;
	let bonus = 0;

	for (let ti = 0; ti < lowerName.length && qi < query.length; ti++) {
		if (lowerName[ti] === query[qi]) {
			indices.push(nameStartOffset + ti);
			qi++;
			consecutive++;
			bonus += consecutive * 4 + (ti === 0 ? 6 : 0);
		} else {
			consecutive = 0;
		}
	}

	if (qi !== query.length) {
		return null;
	}
	const score = 20 + bonus - (lowerName.length - query.length);
	return { score: Math.max(1, score), indices };
}

function contiguousIndices(start: number, length: number): number[] {
	const out: number[] = [];
	for (let i = 0; i < length; i++) {
		out.push(start + i);
	}
	return out;
}

const builtinSource: CatalogSource = { entries: BUILTIN_LATEX_ENTRIES, shortcuts: DEFAULT_SHORTCUTS };

export class LatexCatalog {
	private bindings: ReturnType<typeof compileBindings>;

	private generation = 0;
	private usageCounts = new Map<string, number>();
	private prefixMemory = new Map<string, string>();

	constructor(customCommandsRaw: string | CatalogInput = "", private readonly source: CatalogSource = builtinSource) {
		this.bindings = compileBindings(source, customCommandsRaw);
	}

	reload(customCommandsRaw: string | CatalogInput): void {
		this.bindings = compileBindings(this.source, customCommandsRaw);
		this.generation++;
		for (const id of this.usageCounts.keys()) {
			if (!this.bindings.has(id)) this.usageCounts.delete(id);
		}
		for (const [prefix, id] of this.prefixMemory) {
			if (!this.bindings.has(id)) this.prefixMemory.delete(prefix);
		}
	}

	/** Menus opened before a reload cannot safely accept their old targets. */
	get revision(): number {
		return this.generation;
	}

	get issue() {
		return this.bindings.issue;
	}

	get valid() {
		return !this.issue;
	}

	acceptsName(inline: boolean) {
		return this.bindings.forMath(inline).acceptsName;
	}

	shortcutsFor(entry: LatexEntry, inline = false): readonly string[] {
		return this.bindings.forMath(inline).shortcutsFor(entry);
	}

	private remember(prefix: string, id: string): void {
		this.prefixMemory.delete(prefix);
		this.prefixMemory.set(prefix, id);
		if (this.prefixMemory.size > 256) {
			const oldest = this.prefixMemory.keys().next().value;
			if (oldest !== undefined) this.prefixMemory.delete(oldest);
		}
	}

	recordUsage(entryId: string, mode?: CompletionMode, query?: string): void {
		if (!this.bindings.has(entryId)) return;
		const prev = this.usageCounts.get(entryId) ?? 0;
		this.usageCounts.set(entryId, prev + 1);

		if (mode !== undefined && query !== undefined) {
			const normMode = mode === "env" ? "env" : "command";
			const q = query.trim().toLowerCase();
			// Memorize exact prefix plus first-char prefix (like VS Code LRUMemory).
			this.remember(`${normMode}:${q}`, entryId);
			if (q.length > 1) {
				this.remember(`${normMode}:${q.slice(0, 1)}`, entryId);
			}
		}
	}

	/**
	 * Returns the index of the item to preselect for `(mode, query)` using
	 * VS Code-style top-score-band LRU memory so repeated typing selects your favorite item.
	 */
	pickPreselectedIndex(ranked: RankedLatexEntry[], mode: CompletionMode, rawQuery: string): number {
		if (ranked.length <= 1) {
			return 0;
		}
		const normMode = mode === "env" ? "env" : "command";
		const q = rawQuery.trim().toLowerCase();
		const mem = this.prefixMemory.get(`${normMode}:${q}`);
		if (!mem) {
			return 0;
		}
		const topScore = ranked[0]?.score ?? 0;
		for (let i = 0; i < ranked.length; i++) {
			const item = ranked[i];
			if (!item) {
				continue;
			}
			// Only override within a competitive score band so an exact match is never displaced.
			if (topScore - item.score > 45) {
				break;
			}
			if (item.entry.id === mem) {
				return i;
			}
		}
		return 0;
	}

	quickEntry(query: string, inline = false, scope: "all" | "nested" = "all"): LatexEntry | undefined {
		return this.bindings.forMath(inline).resolve(query, scope);
	}

	isShortcutDisabled(key: string): boolean {
		return this.bindings.forMath(false).isDisabled(key);
	}

	/** A rule test should never substitute a fuzzy menu suggestion for an invalid command. */
	previewEntry(key: string): LatexEntry | undefined {
		if (!key) return undefined;
		if (!key.startsWith("\\")) return this.quickEntry(key);
		const name = key.slice(1);
		if (!name) return undefined;
		const entries = this.bindings.forMath(false).entries;
		return entries.find(entry => entry.mode === "command" && entry.label === key)
			?? entries.find(entry => entry.mode === "command" && getMatchName(entry) === name)
			?? gridCompletion(name, "command") ?? undefined;
	}

	search(mode: CompletionMode, rawQuery: string, limit = 25): LatexEntry[] {
		return this.searchWithMatches(mode, rawQuery, limit).map((r) => r.entry);
	}

	searchWithMatches(mode: CompletionMode, rawQuery: string, limit = 30, inline = false): RankedLatexEntry[] {
		const targetMode = mode === "env" ? "env" : "command";
		const grid = gridCompletion(rawQuery, targetMode);
		if (grid) {
			return [{ entry: grid, score: 500, matchIndices: [] }];
		}
		const q = rawQuery.trim().toLowerCase();
		const results: Array<LatexSearchResult & { matchIndices: number[] }> = [];

		const bindings = this.bindings.forMath(inline);
		const shortcut = bindings.shortcut(rawQuery);
		for (const entry of bindings.entries) {
			if (entry.mode !== targetMode) {
				continue;
			}

			const name = getMatchName(entry);
			const lowerName = name.toLowerCase();
			const nameStartOffset = entry.mode === "command" && entry.label.startsWith("\\") ? 1 : 0;
			const basePriority =
				(entry.priority ?? 50) + Math.min((this.usageCounts.get(entry.id) ?? 0) * 15, 60);

			if (!q) {
				results.push({ entry, score: basePriority, matchIndices: [] });
				continue;
			}

			let matchScore = 0;
			let matchIndices: number[] = [];

			if (entry === shortcut) {
				matchScore = 490;
			} else if (lowerName === q) {
				matchScore = name === rawQuery ? (entry.category === "custom" ? 670 : 580) : 400;
				matchIndices = contiguousIndices(nameStartOffset, q.length);
			} else if (lowerName.startsWith(q)) {
				matchScore = 300 - (lowerName.length - q.length);
				matchIndices = contiguousIndices(nameStartOffset, q.length);
			} else if (lowerName.includes(q)) {
				const subIdx = lowerName.indexOf(q);
				matchScore = 180 - subIdx * 2;
				matchIndices = contiguousIndices(nameStartOffset + subIdx, q.length);
			} else {
				const fuzzy = computeFuzzyMatch(q, entry.label, nameStartOffset, name.length);
				if (fuzzy) {
					matchScore = fuzzy.score;
					matchIndices = fuzzy.indices;
				} else if (entry.aliases?.some((a) => a.toLowerCase().startsWith(q))) {
					matchScore = 150;
				} else if (getAllEntryDescriptions(entry).some((d) => d.toLowerCase().includes(q))) {
					matchScore = 130;
				}
			}

			if (matchScore > 0) {
				results.push({
					entry,
					score: matchScore + basePriority * 0.25,
					matchIndices,
				});
			}
		}

		const examples = gridSuggestions(rawQuery, targetMode);
		if (examples.length) {
			// Keep the familiar default template ahead of alternate sizes.
			const target = bindings.gridDefault(rawQuery, targetMode);
			const base = results.find(({ entry }) => entry === target);
			if (base) {
				base.score = 490;
				if (rawQuery !== "array" && examples[0]?.label.endsWith("2x2")) {
					examples.shift();
				}
			}
			for (const [i, entry] of examples.entries()) {
				results.push({
					entry,
					score: 470 - i,
					matchIndices: contiguousIndices(targetMode === "env" ? 0 : 1, rawQuery.length),
				});
			}
		}

		results.sort((a, b) => b.score - a.score || a.entry.label.localeCompare(b.entry.label));
		return results.slice(0, limit).map((r) => ({
			entry: r.entry,
			score: r.score,
			matchIndices: r.matchIndices,
		}));
	}
}
