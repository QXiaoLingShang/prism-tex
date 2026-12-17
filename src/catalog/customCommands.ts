import { compiledSnippet, isCommandSignature } from "../math/completionPlan";
import type { SnippetError } from "../math/snippetParser";
import { customRules, legacyRules } from "./customRules";
import { isQuickName } from "../math/completionRules";
import { parseGridQuery, isGridPrefix } from "../math/environments";
import type { LatexEntry } from "./types";

export interface CommandIssue {
	line: number;
	code: SnippetError | "invalid" | "duplicate" | "reserved" | "menu-only";
	previousLine?: number;
}

/**
 * Compatibility reader for the original single-line setting. Only this
 * reader needs to know that an exact signature used to replace a menu row.
 * Keep raw text (including comments) under the settings owner's control.
 */
export function readCustomCommands(raw: string, builtins: readonly LatexEntry[] = [], legacy = false) {
	const signatures = new Map(builtins.filter(e => e.mode === "command").map(e => [e.label, e]));
	const entries = new Map<string, LatexEntry>();
	const lines = new Map<string, number>();
	const issues: CommandIssue[] = [];
	const overrides: { line: number; target: string }[] = [];

	for (const { line, name, insert, description, blockOnly } of (legacy ? legacyRules : customRules)(raw)) {
		if (!name || !insert.trim()) {
			issues.push({ line, code: "invalid" });
			continue;
		}

		const label = "\\" + name;
		const original = signatures.get(label);
		const id = original?.id ?? "custom:" + name;
		let quickName: string | false = original ? original.quickName ?? original.id : name;
		if (parseGridQuery(name) || isGridPrefix(name)) {
			issues.push({ line, code: "reserved" });
			quickName = false;
		} else if (!original && !isQuickName(name)) {
			// A one-letter command like \R is valid but must never consume the variable R.
			if (!/^[a-zA-Z]$/.test(name)) issues.push({ line, code: "menu-only" });
			quickName = false;
		}

		const entry: LatexEntry = {
			id, label, insert, preview: "", description, blockOnly,
			category: "自定义", mode: "command", priority: 105, quickName,
			grid: original?.grid, aliases: original?.aliases,
		};
		const parsed = compiledSnippet(entry);
		if (parsed.error) {
			issues.push({ line, code: parsed.error });
			continue;
		}
		entry.preview = parsed.preview || label;
		entry.preserveArguments = isCommandSignature(parsed);

		if (original) overrides.push({ line, target: original.id });
		const previousLine = lines.get(id);
		if (previousLine) issues.push({ line, code: "duplicate", previousLine });
		lines.set(id, line);
		entries.set(id, entry);
	}
	return { entries: Array.from(entries.values()), issues, overrides };
}
