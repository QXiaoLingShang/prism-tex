import type { GridName } from "../math/environments";

export const LATEX_CATEGORIES = [
	"结构", "希腊字母", "运算符", "关系逻辑", "函数", "修饰", "箭头", "环境", "自定义",
] as const;

export type LatexCategory = typeof LATEX_CATEGORIES[number];

export interface LatexEntry {
	id: string;
	label: string;
	insert: string;
	preview: string;
	description: string;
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
	code: "invalid" | "conflict" | "unknown" | "placeholder";
}
