import { LOCALES } from "../i18n/locales";

export const DERIVATIVE = "\\frac{d $1}{d $2}$0";

export const EXAMPLE_COMMANDS = [
	"\\R = \\mathbb{R}$0",
	"\\N = \\mathbb{N}$0",
	"\\Z = \\mathbb{Z}$0",
	"\\E = \\mathbb{E}[$1]$0",
	"\\pd = \\frac{\\partial $1}{\\partial $2}$0",
	"\\dv = " + DERIVATIVE,
].join("\n");

function toggle(defaultValue: boolean) {
	return {
		defaultValue,
		valid: (v: unknown): v is boolean => typeof v === "boolean",
		restore: (v: unknown) => v === "true" || v === true ? true : v === "false" || v === false ? false : defaultValue,
	};
}

function choice<const T extends string>(options: readonly T[], defaultValue: T) {
	function valid(v: unknown): v is T {
		return options.some(option => option === v);
	}
	return { defaultValue, valid, restore: (v: unknown) => valid(v) ? v : defaultValue };
}

function integer(defaultValue: number, min: number, max: number, step: number) {
	return {
		defaultValue, min, max, step,
		valid: (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max,
		restore(v: unknown) {
			const n = typeof v === "string" && /^[+-]?\d+$/.test(v.trim()) ? Number(v) : v;
			return typeof n === "number" && Number.isFinite(n)
				? Math.min(max, Math.max(min, Math.trunc(n))) : defaultValue;
		},
	};
}

const ruleText = {
	defaultValue: "",
	restore(v: unknown) {
		if (typeof v !== "string") throw new Error("Unreadable input settings");
		return v;
	},
};

export const schema = {
	enableStructureDiagnostics: toggle(true),
	showTabStops: toggle(true),
	enterToAccept: toggle(true),
	avoidMathBlocks: toggle(false),
	enableInlinePreview: toggle(true),
	previewUnclosedMath: toggle(true),
	previewBlockMath: toggle(false),
	suppressDuplicateBlockPreview: toggle(true),
	enableAutocomplete: toggle(true),
	triggerOnBackslashOnly: toggle(true),
	showDetailPanel: toggle(true),
	enableGhostText: toggle(true),
	enableQuickInput: toggle(true),
	tabToAccept: toggle(true),
	enableTabStops: toggle(true),
	language: choice(["auto", ...LOCALES], "auto"),
	previewPosition: choice(["above", "below"], "above"),
	maxSuggestions: integer(30, 5, 50, 5),
	customCommands: ruleText,
	customShortcuts: ruleText,
};

type Schema = typeof schema;
export type PrismTexSettings = { [K in keyof Schema]: Schema[K]["defaultValue"] };
export type ControlKey = { [K in keyof Schema]: "valid" extends keyof Schema[K] ? K : never }[keyof Schema];

export function isSettingKey(key: string): key is keyof Schema {
	return Object.prototype.hasOwnProperty.call(schema, key);
}

export function isControlKey(key: string): key is ControlKey {
	return isSettingKey(key) && "valid" in schema[key];
}

export function isControlValue<K extends ControlKey>(key: K, value: unknown): value is PrismTexSettings[K] {
	return schema[key].valid(value);
}

export function readSettings(saved: unknown): PrismTexSettings {
	if (saved !== null && (typeof saved !== "object" || Array.isArray(saved))) {
		throw new Error("Invalid plugin settings");
	}
	const settings = {} as PrismTexSettings;
	for (const key of Object.keys(schema) as (keyof Schema)[]) {
		const field = schema[key];
		const value = saved && Object.prototype.hasOwnProperty.call(saved, key)
			? field.restore((saved as Record<string, unknown>)[key]) : field.defaultValue;
		Object.assign(settings, { [key]: value });
	}
	return settings;
}

export const DEFAULT_SETTINGS = readSettings(null);
