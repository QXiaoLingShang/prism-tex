import type { LatexEntry } from "../catalog/types";
import { insertionTemplate } from "./environments";
import { parseSnippetTemplate, type ParsedSnippet } from "./snippetParser";

// Each entry lives only as long as its catalog or menu. Grids can have distinct
// inline and block representations. Never cache note text or editor positions.
const templates = new WeakMap<LatexEntry, Map<string, ParsedSnippet>>();

export function compiledSnippet(entry: LatexEntry, source = entry.insert): ParsedSnippet {
	let variants = templates.get(entry);
	if (!variants) {
		variants = new Map();
		templates.set(entry, variants);
	}
	let parsed = variants.get(source);
	if (!parsed) {
		parsed = parseSnippetTemplate(source);
		variants.set(source, parsed);
	}
	return parsed;
}

/** A custom derivative with literal terms must not collapse to a plain fraction. */
export function isCommandSignature(parsed: ParsedSnippet): boolean {
	return /^\\[A-Za-z]+(?:[_^]?(?:\{\}|\[\]|\(\)))+$/.test(parsed.text)
		&& parsed.stops.some(stop => stop.tabIndex !== 0);
}

/** Preserve existing arguments for command signatures, not for arbitrary TeX expressions. */
function commandOnly(parsed: ParsedSnippet, suffix: string): string | undefined {
	if (!/^[ \t]*[({[_^]/.test(suffix)) return;
	const command = /^\\[A-Za-z]+(?=[({[_^])/.exec(parsed.text)?.[0];
	if (!command || command === "\\begin" || command === "\\left") return;
	if (/^[ \t]*\(/.test(suffix) && !parsed.text.startsWith(command + "(")) return;
	return command;
}

/** The same context-sensitive result drives acceptance, ghost text and details. */
export function prepareCompletion(entry: LatexEntry, inline: boolean, suffix: string): ParsedSnippet | null {
	if (inline && entry.blockOnly) return null;
	const parsed = compiledSnippet(entry, insertionTemplate(entry, inline));
	if (parsed.error) return null;
	const command = entry.preserveArguments !== false && commandOnly(parsed, suffix);
	return command ? compiledSnippet(entry, command) : parsed;
}
