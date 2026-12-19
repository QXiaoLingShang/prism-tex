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

/** Skip one complete group without assigning its contents to a Tab stop. */
function afterGroup(text: string, start: number): number {
	const open = text[start];
	const close = open === "{" ? "}" : open === "[" ? "]" : open === "(" ? ")" : null;
	if (!close) return -1;
	let depth = 1;
	for (let i = start + 1; i < text.length; i++) {
		if (text[i] === "\\") i++;
		else if (text[i] === "%") return -1;
		else if (text[i] === open) depth++;
		else if (text[i] === close && --depth === 0) return i + 1;
	}
	return -1;
}

/** Reuse the whole argument list or insert the whole template, never a partial binding. */
function commandOnly(parsed: ParsedSnippet, suffix: string): string | undefined {
	if (!/^[ \t]*[({[_^]/.test(suffix)) return;
	const command = /^\\[A-Za-z]+(?=[({[_^])/.exec(parsed.text)?.[0];
	if (!command || command === "\\begin" || command === "\\left") return;
	let pos = 0;
	let template = command.length;
	while (template < parsed.text.length) {
		while (suffix[pos] === " " || suffix[pos] === "\t") pos++;
		const script = parsed.text[template];
		if (script === "_" || script === "^") {
			if (suffix[pos++] !== script) return;
			template++;
		}
		// Function arguments may be written as either sin(x) or sin{x}.
		const open = parsed.text[template];
		if (suffix[pos] !== open && !(open === "(" && suffix[pos] === "{")) return;
		template = afterGroup(parsed.text, template);
		pos = afterGroup(suffix, pos);
		if (template < 0 || pos < 0) return;
	}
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
