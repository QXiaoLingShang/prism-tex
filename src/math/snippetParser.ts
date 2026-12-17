import { isEscaped } from "./mathParser";

export interface SnippetStop {
	tabIndex: number;
	from: number;
	to: number;
}

export type SnippetError = "unsupported-variable" | "invalid-placeholder" | "nested-placeholder" | "choice-placeholder" | "multiple-exits" | "too-many-stops" | "overlapping-stops";

export interface ParsedSnippet {
	text: string;
	display: string;
	preview: string;
	/** Relative UTF-16 offsets, sorted by Tab order with the exit last. */
	stops: SnippetStop[];
	error?: SnippetError;
}

export const MAX_STOPS = 1024;

function literal(text: string, error?: SnippetError): ParsedSnippet {
	return { text, display: text, preview: text, stops: [], error };
}

/** A TeX group in a default value belongs to the value, including its closing brace. */
function defaultEnd(source: string, start: number): number | SnippetError {
	let depth = 0;
	for (let i = start; i < source.length; i++) {
		const char = source[i];
		if (char === "\\") {
			i++;
		} else if (char === "{") {
			depth++;
		} else if (char === "}") {
			if (!depth) return i;
			depth--;
		} else if (char === "$" && /[\d{]/.test(source[i + 1] ?? "")) {
			return "nested-placeholder";
		}
	}
	return "invalid-placeholder";
}

/** Parse once in source order. Never reinterpret inserted text as snippet syntax. */
export function parseSnippetTemplate(template: string): ParsedSnippet {
	const source = template.replace(/\r\n?/g, "\n");
	const stops: SnippetStop[] = [];
	let text = "";
	let display = "";
	let preview = "";
	let start = 0;
	let exit = false;
	let fields = 0;
	const marker = /\$(\{)?(\d*)/g;
	let match: RegExpExecArray | null;

	while ((match = marker.exec(source))) {
		if (isEscaped(source, match.index)) continue;
		if (!match[2]) {
			if (match[1]) return literal(source, "unsupported-variable");
			continue;
		}
		const tabIndex = Number(match[2]);
		if (!Number.isSafeInteger(tabIndex)) return literal(source, "invalid-placeholder");
		if (tabIndex === 0) {
			if (exit) return literal(source, "multiple-exits");
			exit = true;
		} else if (++fields > MAX_STOPS) {
			return literal(source, "too-many-stops");
		}

		let value = "";
		if (match[1]) {
			const next = source[marker.lastIndex];
			if (next === ":") {
				const from = marker.lastIndex + 1;
				const end = defaultEnd(source, from);
				if (typeof end !== "number") return literal(source, end);
				value = source.slice(from, end);
				marker.lastIndex = end + 1;
			} else if (next === "|") {
				return literal(source, "choice-placeholder");
			} else if (next === "}") {
				marker.lastIndex++;
			} else {
				return literal(source, "invalid-placeholder");
			}
		}

		const before = source.slice(start, match.index);
		text += before;
		const from = text.length;
		text += value;
		// Editing either of two empty fields at the same offset would fill both.
		const last = stops[stops.length - 1];
		if (tabIndex && !value && last?.tabIndex && last.from === from && last.to === from) {
			return literal(source, "overlapping-stops");
		}
		stops.push({ tabIndex, from, to: text.length });
		display += before + (value ? "[" + value + "]" : tabIndex ? "□" : "");
		preview += before + (value || (tabIndex ? "x" : ""));
		start = marker.lastIndex;
	}
	if (!stops.length) return literal(source);
	const tail = source.slice(start);
	text += tail;
	stops.sort((a, b) => {
		if (a.tabIndex === b.tabIndex) return a.from - b.from;
		if (a.tabIndex === 0) return 1;
		if (b.tabIndex === 0) return -1;
		return a.tabIndex - b.tabIndex;
	});
	return { text, display: display + tail, preview: preview + tail, stops };
}
