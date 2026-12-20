import type { LatexEntry } from "./types";
import type { compileBindings } from "./bindings";
import { gridSuggestions } from "./gridEntries";

export interface RankedLatexEntry {
	entry: LatexEntry;
	score: number;
	/** Matched character indices within `entry.label` (VS Code `IMatch` style). */
	matchIndices: number[];
}

export function getMatchName(entry: LatexEntry): string {
	if (entry.mode === "env") {
		return entry.label;
	}
	return entry.label.replace(/^\\/, "").replace(/[_^{([\]]+.*$/, "");
}

function computeFuzzyMatch(
	query: string,
	lowerName: string,
	nameStartOffset: number,
): { score: number; indices: number[] } | null {
	if (!query) {
		return { score: 1, indices: [] };
	}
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

export type SearchDescriptions = (entry: LatexEntry) => readonly string[];

function indexEntry(entry: LatexEntry, descriptions: SearchDescriptions) {
	const name = getMatchName(entry);
	return {
		name, lowerName: name.toLowerCase(),
		nameStartOffset: entry.mode === "command" && entry.label.startsWith("\\") ? 1 : 0,
		aliases: entry.aliases?.map(alias => alias.toLowerCase()),
		descriptions: descriptions(entry).map(text => text.toLowerCase()),
	};
}

type Bindings = ReturnType<ReturnType<typeof compileBindings>["forMath"]>;

/** Rule drafts only resolve exact targets. Index on first search, never cache a score or selection. */
export class Ranking {
	private readonly index = new WeakMap<LatexEntry, ReturnType<typeof indexEntry>>();

	constructor(private readonly descriptions: SearchDescriptions = entry => entry.description ? [entry.description] : []) {}

	private indexed(entry: LatexEntry) {
		let row = this.index.get(entry);
		if (!row) {
			row = indexEntry(entry, this.descriptions);
			this.index.set(entry, row);
		}
		return row;
	}

	search(bindings: Bindings, usageCounts: ReadonlyMap<string, number>, targetMode: LatexEntry["mode"],
		rawQuery: string, limit: number): RankedLatexEntry[] {
		const q = rawQuery.trim().toLowerCase();
		const results: RankedLatexEntry[] = [];

		const shortcut = bindings.shortcut(rawQuery);
		for (const entry of bindings.entries) {
			if (entry.mode !== targetMode) {
				continue;
			}

			const basePriority =
				(entry.priority ?? 50) + Math.min((usageCounts.get(entry.id) ?? 0) * 15, 60);

			if (!q) {
				results.push({ entry, score: basePriority, matchIndices: [] });
				continue;
			}

			const { name, lowerName, nameStartOffset, aliases, descriptions } = this.indexed(entry);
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
				const fuzzy = computeFuzzyMatch(q, lowerName, nameStartOffset);
				if (fuzzy) {
					matchScore = fuzzy.score;
					matchIndices = fuzzy.indices;
				} else if (aliases?.some(a => a.startsWith(q))) {
					matchScore = 150;
				} else if (descriptions.some(d => d.includes(q))) {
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
		return results.slice(0, limit);
	}
}
