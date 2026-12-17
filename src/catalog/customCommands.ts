import { compiledSnippet, isCommandSignature } from "../math/completionPlan";
import { customRules } from "./customRules";
import { isQuickName } from "../math/completionRules";
import { parseGridQuery, isGridPrefix } from "../math/environments";
import type { LatexEntry, RuleIssue } from "./types";

export function readCustomCommands(raw: string, builtins: readonly LatexEntry[] = []) {
	const signatures = new Map(builtins.filter(e => e.mode === "command").map(e => [e.label, e]));
	const entries = new Map<string, LatexEntry>();
	let issue: RuleIssue | undefined;

	for (const { line, name, insert, description, blockOnly } of customRules(raw)) {
		if (!name || !insert.trim()) {
			issue ??= { line, code: "invalid" };
			continue;
		}

		const label = "\\" + name;
		const original = signatures.get(label);
		const id = original?.id ?? "custom:" + name;
		if (parseGridQuery(name) || isGridPrefix(name)) {
			issue ??= { line, code: "conflict" };
			continue;
		}
		const quickName = original ? original.quickName ?? original.id : isQuickName(name) && name;
		const entry: LatexEntry = {
			id, label, insert, preview: "", description, blockOnly,
			category: "custom", mode: "command", priority: 105, quickName,
			grid: original?.grid, aliases: original?.aliases,
		};
		const parsed = compiledSnippet(entry);
		if (parsed.error) {
			issue ??= { line, code: "placeholder" };
			continue;
		}
		entry.preview = parsed.preview || label;
		entry.preserveArguments = isCommandSignature(parsed);

		if (entries.has(id)) issue ??= { line, code: "conflict" };
		entries.set(id, entry);
	}
	return { entries: Array.from(entries.values()), issue };
}
