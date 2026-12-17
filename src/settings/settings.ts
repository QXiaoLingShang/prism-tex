import { MATRIX_DEFAULTS, MATRIX_KEYS, validBinding, type MatrixBindings } from "./matrixShortcuts";

export type LanguageSetting = "auto" | "zh-CN" | "zh-TW" | "en" | "ja";
export type ResolvedLocale = "zh-CN" | "zh-TW" | "en" | "ja";

export type PreviewPosition = "above" | "below";

export const EXAMPLE_COMMANDS = [
	"# Custom snippets: \\trigger = template | description",
	"# Use $1, $2 for Tab stops and $0 for final cursor position",
	"\\R = \\mathbb{R}$0 | Real numbers",
	"\\N = \\mathbb{N}$0 | Natural numbers",
	"\\Z = \\mathbb{Z}$0 | Integers",
	"\\E = \\mathbb{E}[$1]$0 | Expectation",
	"\\pd = \\frac{\\partial $1}{\\partial $2}$0 | Partial derivative",
].join("\n");

export interface InputSettings {
	customCommands: string;
	customShortcuts: string;
	inputFormat: "legacy" | "v2";
	originalCommands: string | null;
}

export interface PrismTexSettings extends MatrixBindings, InputSettings {
	enableMatrixShortcuts: boolean;
	showTabStops: boolean;
	enterToAccept: boolean;
	language: LanguageSetting;
	avoidMathBlocks: boolean;
	enableInlinePreview: boolean;
	previewUnclosedMath: boolean;
	previewBlockMath: boolean;
	suppressDuplicateBlockPreview: boolean;
	previewPosition: PreviewPosition;
	enableAutocomplete: boolean;
	triggerOnBackslashOnly: boolean;
	showDetailPanel: boolean;
	enableGhostText: boolean;
	enableQuickInput: boolean;
	tabToAccept: boolean;
	enableTabStops: boolean;
	maxSuggestions: number;
}

export const DEFAULT_SETTINGS: PrismTexSettings = {
	...MATRIX_DEFAULTS,
	enableMatrixShortcuts: true,
	showTabStops: true,
	enterToAccept: true,
	language: "auto",
	avoidMathBlocks: false,
	enableInlinePreview: true,
	previewUnclosedMath: true,
	previewBlockMath: false,
	suppressDuplicateBlockPreview: true,
	previewPosition: "above",
	enableAutocomplete: true,
	triggerOnBackslashOnly: true,
	showDetailPanel: true,
	enableGhostText: true,
	enableQuickInput: true,
	tabToAccept: true,
	enableTabStops: true,
	maxSuggestions: 30,
	customCommands: "",
	customShortcuts: "",
	inputFormat: "v2",
	originalCommands: null,
};
export function readSettings(saved: Partial<PrismTexSettings> | null): PrismTexSettings {
	const settings = { ...DEFAULT_SETTINGS, ...saved };
	if (saved?.customCommands !== undefined && saved.inputFormat === undefined) settings.inputFormat = "legacy";
	if (typeof settings.customCommands !== "string" || typeof settings.customShortcuts !== "string" ||
		(settings.inputFormat !== "legacy" && settings.inputFormat !== "v2") ||
		(settings.originalCommands !== null && typeof settings.originalCommands !== "string")) {
		throw new Error("Unreadable input settings");
	}
	// Older versions gated all matrix operations on tab stops.
	settings.enableMatrixShortcuts = saved?.enableMatrixShortcuts ?? settings.enableTabStops;
	const used = new Set<string>();
	for (const key of MATRIX_KEYS) {
		const binding = settings[key];
		if (!validBinding(binding) || used.has(binding)) {
			settings[key] = "";
		} else if (binding) {
			used.add(binding);
		}
	}
	return settings;
}
