import { gridCompletion, gridName, gridSuggestions } from "../math/environments";
import { getAllEntryDescriptions } from "../i18n/messages";
import type { CompletionMode } from "../math/completionRules";
import { BUILTIN_STRUCTURE_ENTRIES } from "./builtinStructures";
import { BUILTIN_SYMBOL_ENTRIES } from "./builtinSymbols";
import type { LatexEntry, LatexSearchResult } from "./types";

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

/**
 * Parses user-defined custom command lines:
 * `\R = \mathbb{R}$0 | Real numbers`
 */
export function parseCustomCommands(raw: string): LatexEntry[] {
	const entries: LatexEntry[] = [];
	const lines = raw.split(/\r?\n/);

	for (let idx = 0; idx < lines.length; idx++) {
		const line = lines[idx]?.trim();
		if (!line || line.startsWith("#")) {
			continue;
		}
		const eqIdx = line.indexOf("=");
		if (eqIdx === -1) {
			continue;
		}
		const trigger = line.slice(0, eqIdx).trim();
		const rest = line.slice(eqIdx + 1).trim();
		if (!trigger || !rest) {
			continue;
		}

		const pipeIdx = rest.indexOf("|");
		const insert = (pipeIdx === -1 ? rest : rest.slice(0, pipeIdx)).trim();
		const description = pipeIdx === -1 ? "自定义片段" : rest.slice(pipeIdx + 1).trim() || "自定义片段";
		if (!insert) {
			continue;
		}

		const label = trigger.startsWith("\\") ? trigger : `\\${trigger}`;
		const preview = insert
			.replace(/\$\{\d+:([^}]*)\}/g, "$1")
			.replace(/\$(\d+)/g, (_, n) => n === "0" ? "" : "x");

		entries.push({
			id: `custom-${idx}-${label}`,
			label,
			insert,
			preview: preview || label,
			description,
			category: "自定义",
			mode: "command",
			priority: 105,
		});
	}

	return entries;
}

// Only explicit shortcuts and exact command names can expand without a menu.
const shortcuts = new Map(Object.entries({
	ff: "frac", fr: "frac", df: "dfrac", tf: "tfrac", sq: "sqrt",
	bin: "binom", bb: "mathbb", bf: "mathbf", cal: "mathcal", rm: "mathrm",
	oo: "infty", "@a": "alpha", "@b": "beta", "@g": "gamma", "@t": "theta", "@p": "pi",
}));

export function shortcutFor(entry: LatexEntry): string | undefined {
	if (entry.category === "环境") {
		const name = entry.id.replace(/^(?:begin|env)-/, "");
		if (gridName(name)) {
			if (name === "aligned") return "align3";
			if (name === "cases") return "cases3";
			return name.replace(/matrix$/, "mat") + "2x3";
		}
	}
	for (const [key, id] of shortcuts) {
		if (id === entry.id) return key;
	}
	return undefined;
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

interface PrefixMemoryEntry {
	entryId: string;
	seq: number;
}

export class LatexCatalog {
	private entries: LatexEntry[] = [];
	private usageCounts = new Map<string, number>();
	private prefixMemory = new Map<string, PrefixMemoryEntry>();
	private memorySeq = 0;

	constructor(customCommandsRaw = "") {
		this.reload(customCommandsRaw);
	}

	reload(customCommandsRaw: string): void {
		const custom = parseCustomCommands(customCommandsRaw);
		const byLabel = new Map<string, LatexEntry>();
		for (const entry of BUILTIN_LATEX_ENTRIES) {
			byLabel.set(`${entry.mode}:${entry.label}`, entry);
		}
		for (const entry of custom) {
			byLabel.set(`${entry.mode}:${entry.label}`, entry);
		}
		this.entries = Array.from(byLabel.values());
	}

	recordUsage(entryId: string, mode?: CompletionMode, query?: string): void {
		const prev = this.usageCounts.get(entryId) ?? 0;
		this.usageCounts.set(entryId, prev + 1);

		if (mode !== undefined && query !== undefined) {
			const normMode = mode === "env" ? "env" : "command";
			const q = query.trim().toLowerCase();
			// Memorize exact prefix plus first-char prefix (like VS Code LRUMemory).
			this.prefixMemory.set(`${normMode}:${q}`, { entryId, seq: ++this.memorySeq });
			if (q.length > 1) {
				this.prefixMemory.set(`${normMode}:${q.slice(0, 1)}`, { entryId, seq: this.memorySeq });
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
			if (item.entry.id === mem.entryId) {
				return i;
			}
		}
		return 0;
	}

	quickEntry(query: string): LatexEntry | undefined {
		const entry = this.search("bare", query, 1)[0];
		if (entry?.category === "环境") {
			// Never expand an arbitrary partial environment such as "begin".
			return gridName(query) || entry.label === "\\" + query ? entry : undefined;
		}
		return entry && (getMatchName(entry) === query || shortcuts.get(query) === entry.id)
			? entry : undefined;
	}

	search(mode: CompletionMode, rawQuery: string, limit = 25): LatexEntry[] {
		return this.searchWithMatches(mode, rawQuery, limit).map((r) => r.entry);
	}

	searchWithMatches(mode: CompletionMode, rawQuery: string, limit = 30): RankedLatexEntry[] {
		const targetMode = mode === "env" ? "env" : "command";
		const grid = gridCompletion(rawQuery, targetMode);
		if (grid) {
			return [{ entry: grid, score: 500, matchIndices: [] }];
		}
		const q = rawQuery.trim().toLowerCase();
		const results: Array<LatexSearchResult & { matchIndices: number[] }> = [];

		for (const entry of this.entries) {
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

			if (entry.id === shortcuts.get(rawQuery)) {
				matchScore = 490;
			} else if (lowerName === q) {
				matchScore = name === rawQuery ? (entry.category === "自定义" ? 670 : 580) : 400;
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
			const name = gridName(rawQuery);
			const base = results.find(({ entry }) => entry.id ===
				(targetMode === "env" ? "env-" : "begin-") + name);
			if (base && name && rawQuery !== "eye") {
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
