import type { GridName } from "../math/environments";
import type { SnippetError } from "../math/snippetParser";

export const LATEX_CATEGORIES = [
	"structure", "greek", "operator", "relation", "function", "accent", "arrow", "environment", "custom",
] as const;

export type LatexCategory = typeof LATEX_CATEGORIES[number];

export interface LatexEntry {
	id: string;
	label: string;
	insert: string;
	preview: string;
	description?: string;
	category: LatexCategory;
	mode: "command" | "env";
	aliases?: string[];
	priority?: number;
	/** Direct command name defaults to the stable ID. Variants can opt out. */
	quickName?: string | false;
	grid?: GridName;
	/** Generated tables navigate by cell, authored templates by field number. */
	navigation?: "grid" | "snippet";
	blockOnly?: boolean;
	/** Keep an existing argument list when inserting a command signature. */
	preserveArguments?: boolean;
}

export interface LatexSearchResult {
	entry: LatexEntry;
	score: number;
}

export interface CatalogInput {
	customCommands: string;
	customShortcuts: string;
}

export interface RuleIssue {
	line: number;
	code: "invalid" | "conflict" | "unknown" | SnippetError;
}
