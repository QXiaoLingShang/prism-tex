import type { LatexEntry } from "./types";
import { gridBody, gridName, gridAlias, isGridPrefix, isPairEnvironment, parseGridQuery, type GridName } from "../math/environments";

export function gridCompletion(query: string, mode: "env" | "command"): LatexEntry | null {
	const spec = parseGridQuery(query);
	if (!spec) {
		return null;
	}
	return {
		id: "grid-" + query,
		navigation: "grid",
		label: mode === "env" ? query : "\\" + query,
		insert: gridBody(spec, false) + "$0",
		preview: gridBody(spec, true),
		description: spec.name + " · " + spec.rows + " × " + spec.cols,
		category: "environment",
		mode,
	};
}

const square = { defaultSize: "2x2", alternatives: ["2x3", "3x3", "3x4"] };
const pair = { defaultSize: "3", alternatives: ["4"] };
const identity = { defaultSize: "2", alternatives: ["3", "4"] };

function gridSizes(query: string) {
	const name = gridName(query);
	if (!name) return undefined;
	return query === "eye" ? identity : isPairEnvironment(name) ? pair : square;
}

export function defaultGridQuery(query: string): string | undefined {
	const sizes = gridSizes(query);
	return sizes && query + sizes.defaultSize;
}

/** A sized example can insert a different shape than the selected default. */
export function gridExample(name: GridName): string {
	const key = gridAlias(name);
	return key + (isPairEnvironment(name) ? "3" : "2x3");
}

export function gridSuggestions(query: string, mode: "env" | "command"): LatexEntry[] {
	const sizes = gridSizes(query);
	const suffixes = sizes ? [sizes.defaultSize, ...sizes.alternatives]
		: isGridPrefix(query) ? ["1", "2", "3", "4", "5"] : [];
	return suffixes.map(suffix => gridCompletion(query + suffix, mode))
		.filter((entry): entry is LatexEntry => entry !== null);
}

// Inline math cannot span Markdown lines.
export function insertionTemplate(entry: LatexEntry, inline: boolean): string {
	return inline && entry.category === "environment"
		? entry.insert.replace(/\n\t?/g, " ")
		: entry.insert;
}
