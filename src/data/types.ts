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
}

export interface LatexSearchResult {
	entry: LatexEntry;
	score: number;
}
