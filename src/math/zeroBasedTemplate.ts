import { isEscaped } from "./mathParser";
import { MAX_STOPS, parseSnippetTemplate, type ParsedSnippet, type SnippetError } from "./snippetParser";

export type TemplateIssue = SnippetError | "repeated-index" | "unsupported-variable";

type Conversion = { error: TemplateIssue } | { template: string; parsed: ParsedSnippet };

/** Convert a literal replacement body only. Never infer the source dialect from a saved rule. */
export function convertZeroBased(body: string): Conversion {
	const source = body.replace(/\r\n?/g, "\n");
	const seen = new Set<number>();
	const marker = /\$(\{)?(\d*)/g;
	const fields: { from: number; to: number; index: number }[] = [];
	let highest = -1;
	let match: RegExpExecArray | null;
	while ((match = marker.exec(source))) {
		if (isEscaped(source, match.index)) continue;
		const digits = match[2];
		if (!digits) {
			if (match[1]) return { error: "unsupported-variable" };
			continue;
		}
		const index = Number(digits);
		if (!Number.isSafeInteger(index + 1)) return { error: "invalid-placeholder" };
		if (seen.has(index)) return { error: "repeated-index" };
		if (fields.length >= MAX_STOPS + 1) return { error: "too-many-stops" };
		seen.add(index);
		highest = Math.max(index, highest);
		fields.push({ from: marker.lastIndex - digits.length, to: marker.lastIndex, index });
	}

	// Only the last, empty, highest-numbered position at the end is an exit.
	// Keep an interior final field editable even when it has no default.
	let template = "";
	let start = 0;
	for (const { from, to, index } of fields) {
		const end = source[from - 1] === "{" ? to + 1 === source.length && source[to] === "}" : to === source.length;
		const exit = end && index === highest;
		template += source.slice(start, from) + (exit ? 0 : index + 1);
		start = to;
	}
	template += source.slice(start);
	const parsed = parseSnippetTemplate(template);
	if (parsed.error) return { error: parsed.error };
	return { template, parsed };
}
