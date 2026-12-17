import { isQuickName } from "../math/completionRules";
import { parseGridQuery, isGridPrefix } from "../math/environments";
import type { LatexEntry } from "./types";

export interface CommandIssue {
	line: number;
	code: "invalid" | "duplicate" | "reserved" | "menu-only";
	previousLine?: number;
}

/**
 * Compatibility reader for the original one-rule-per-line setting. Only this
 * reader needs to know that an exact signature used to replace a menu row.
 * Keep raw text (including comments) under the settings owner's control.
 */
export function readCustomCommands(raw: string, builtins: readonly LatexEntry[] = []) {
	const signatures = new Map(builtins.filter(e => e.mode === "command").map(e => [e.label, e]));
	const entries = new Map<string, LatexEntry>();
	const lines = new Map<string, number>();
	const issues: CommandIssue[] = [];

	for (const [index, rawLine] of raw.split(/\r?\n/).entries()) {
		const line = index + 1;
		const rule = rawLine.trim();
		if (!rule || rule.startsWith("#")) continue;
		const equals = rule.indexOf("=");
		const name = rule.slice(0, equals).trim().replace(/^\\/, "");
		const rest = rule.slice(equals + 1).trim();
		const pipe = rest.indexOf("|");
		const insert = (pipe === -1 ? rest : rest.slice(0, pipe)).trim();
		const description = pipe === -1 ? "" : rest.slice(pipe + 1).trim();
		if (equals < 1 || !name || !insert) {
			issues.push({ line, code: "invalid" });
			continue;
		}

		const label = "\\" + name;
		const original = signatures.get(label);
		const id = original?.id ?? "custom:" + name;
		const previousLine = lines.get(id);
		if (previousLine) issues.push({ line, code: "duplicate", previousLine });
		lines.set(id, line);

		let quickName: string | false = original ? original.quickName ?? original.id : name;
		if (parseGridQuery(name) || isGridPrefix(name)) {
			issues.push({ line, code: "reserved" });
			quickName = false;
		} else if (!original && !isQuickName(name)) {
			// A one-letter command like \R is valid but must never consume the variable R.
			if (!/^[a-zA-Z]$/.test(name)) issues.push({ line, code: "menu-only" });
			quickName = false;
		}

		const preview = insert
			.replace(/\$\{\d+:([^}]*)\}/g, "$1")
			.replace(/\$(\d+)/g, (_, n) => n === "0" ? "" : "x");
		entries.set(id, {
			id, label, insert, preview: preview || label, description,
			category: "自定义", mode: "command", priority: 105, quickName,
			grid: original?.grid, aliases: original?.aliases,
		});
	}
	return { entries: Array.from(entries.values()), issues };
}
