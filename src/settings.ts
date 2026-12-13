export type PreviewPosition = "above" | "below";

export interface LatexEnhancerSettings {
	enableInlinePreview: boolean;
	previewUnclosedMath: boolean;
	previewBlockMath: boolean;
	previewPosition: PreviewPosition;
	enableAutocomplete: boolean;
	triggerOnBackslashOnly: boolean;
	tabToAccept: boolean;
	enableTabStops: boolean;
	maxSuggestions: number;
	customCommands: string;
}

export const DEFAULT_SETTINGS: LatexEnhancerSettings = {
	enableInlinePreview: true,
	previewUnclosedMath: true,
	previewBlockMath: false,
	previewPosition: "above",
	enableAutocomplete: true,
	triggerOnBackslashOnly: true,
	tabToAccept: true,
	enableTabStops: true,
	maxSuggestions: 25,
	customCommands: [
		"# 每行一条自定义片段，格式: \\触发名 = 插入模板 | 说明 (可选)",
		"# 使用 $1, $2 作为 Tab 跳转占位符，$0 为最终光标位置",
		"\\R = \\mathbb{R}$0 | 实数集",
		"\\N = \\mathbb{N}$0 | 自然数集",
		"\\Z = \\mathbb{Z}$0 | 整数集",
		"\\E = \\mathbb{E}[$1]$0 | 数学期望",
		"\\pd = \\frac{\\partial $1}{\\partial $2}$0 | 偏导数",
	].join("\n"),
};