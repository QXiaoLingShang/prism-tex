import { compileBindings, DEFAULT_SHORTCUTS, type CatalogSource } from "./bindings";
import { gridCompletion } from "./gridEntries";
import { Ranking, getMatchName, type RankedLatexEntry, type SearchDescriptions } from "./ranking";
export type { RankedLatexEntry } from "./ranking";
import type { CompletionMode } from "../math/completionRules";
import { BUILTIN_STRUCTURE_ENTRIES } from "./builtin/structures";
import { BUILTIN_SYMBOL_ENTRIES } from "./builtin/symbols";
import type { CatalogInput, LatexEntry } from "./types";

export type { LatexCategory, LatexEntry } from "./types";

export const BUILTIN_LATEX_ENTRIES: LatexEntry[] = [
	...BUILTIN_STRUCTURE_ENTRIES,
	...BUILTIN_SYMBOL_ENTRIES,
];

const builtinSource: CatalogSource = { entries: BUILTIN_LATEX_ENTRIES, shortcuts: DEFAULT_SHORTCUTS };

export class LatexCatalog {
	private bindings: ReturnType<typeof compileBindings>;

	private readonly ranking: Ranking;
	private generation = 0;
	private usageCounts = new Map<string, number>();
	private prefixMemory = new Map<string, string>();

	constructor(
		customCommandsRaw: string | CatalogInput = "",
		private readonly source: CatalogSource = builtinSource,
		descriptions?: SearchDescriptions,
	) {
		this.ranking = new Ranking(descriptions);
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
		return this.ranking.search(this.bindings.forMath(inline), this.usageCounts, targetMode, rawQuery, limit);
	}
}
