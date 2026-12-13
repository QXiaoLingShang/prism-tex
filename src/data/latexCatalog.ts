import type { CompletionMode } from "../math/mathContext";
import { BUILTIN_STRUCTURE_ENTRIES } from "./builtinStructures";
import { BUILTIN_SYMBOL_ENTRIES } from "./builtinSymbols";
import { getAllEntryDescriptions } from "./entryTranslations";
import type { LatexEntry, LatexSearchResult } from "./types";

export type { LatexCategory, LatexEntry, LatexSearchResult } from "./types";

export const BUILTIN_LATEX_ENTRIES: LatexEntry[] = [
	...BUILTIN_STRUCTURE_ENTRIES,
	...BUILTIN_SYMBOL_ENTRIES,
];

/**
 * Parses user-defined custom command lines:
 * `\R = \mathbb{R}$0 | 实数集`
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
			.replace(/\$\d+/g, "x");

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

function getMatchName(entry: LatexEntry): string {
	if (entry.mode === "env") {
		return entry.label;
	}
	return entry.label.replace(/^\\/, "").replace(/[{([]+.*$/, "");
}

function fuzzySubsequenceScore(query: string, target: string): number {
	if (!query) {
		return 1;
	}
	let qi = 0;
	let consecutive = 0;
	let bonus = 0;
	for (let ti = 0; ti < target.length && qi < query.length; ti++) {
		if (target[ti] === query[qi]) {
			qi++;
			consecutive++;
			bonus += consecutive * 3;
		} else {
			consecutive = 0;
		}
	}
	return qi === query.length ? 20 + bonus - (target.length - query.length) : 0;
}

export class LatexCatalog {
	private entries: LatexEntry[] = [];
	private usageCounts = new Map<string, number>();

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

	recordUsage(entryId: string): void {
		const prev = this.usageCounts.get(entryId) ?? 0;
		this.usageCounts.set(entryId, prev + 1);
	}

	search(mode: CompletionMode, rawQuery: string, limit = 25): LatexEntry[] {
		const targetMode = mode === "env" ? "env" : "command";
		const q = rawQuery.trim().toLowerCase();
		const results: LatexSearchResult[] = [];

		for (const entry of this.entries) {
			if (entry.mode !== targetMode) {
				continue;
			}

			const name = getMatchName(entry).toLowerCase();
			const basePriority = (entry.priority ?? 50) + Math.min((this.usageCounts.get(entry.id) ?? 0) * 15, 60);

			if (!q) {
				results.push({ entry, score: basePriority });
				continue;
			}

			let matchScore = 0;
			if (name === q) {
				matchScore = 400;
			} else if (name.startsWith(q)) {
				matchScore = 300 - (name.length - q.length);
			} else if (name.includes(q)) {
				matchScore = 180 - name.indexOf(q) * 2;
			} else if (entry.aliases?.some((a) => a.toLowerCase().startsWith(q))) {
				matchScore = 150;
			} else if (getAllEntryDescriptions(entry).some((d) => d.toLowerCase().includes(q))) {
				matchScore = 130;
			} else {
				const fuzzy = fuzzySubsequenceScore(q, name);
				if (fuzzy > 0) {
					matchScore = fuzzy;
				}
			}

			if (matchScore > 0) {
				results.push({
					entry,
					score: matchScore + basePriority * 0.25,
				});
			}
		}

		results.sort((a, b) => b.score - a.score || a.entry.label.localeCompare(b.entry.label));
		return results.slice(0, limit).map((r) => r.entry);
	}
}