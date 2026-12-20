// All offsets refer to one formula, excluding the Markdown delimiters.
interface Span {
	from: number;
	to: number;
}

interface EnvironmentTag extends Span {
	name: string;
	closing: boolean;
}

interface Pair {
	open: Span;
	close: Span;
}

export type StructureIssue =
	| { kind: "extraBrace"; close: Span }
	| { kind: "extraEnd"; close: EnvironmentTag }
	| { kind: "mismatch" | "nesting"; open: EnvironmentTag; close: EnvironmentTag };

const delimiters = new Map([
	["(", ")"], ["[", "]"], ["{", "}"], ["\\{", "\\}"],
	["\\langle", "\\rangle"], ["\\lvert", "\\rvert"], ["\\lVert", "\\rVert"],
	["\\lfloor", "\\rfloor"], ["\\lceil", "\\rceil"],
]);
const closers = new Set(delimiters.values());

/** The character following \verb delimits a literal payload on the same line. */
export function verbatimEnd(source: string, from: number): number {
	const delimiter = source[from];
	if (!delimiter || delimiter === "\n") return -1;
	for (let i = from + 1; i < source.length && source[i] !== "\n"; i++) {
		if (source[i] === delimiter) return i + 1;
	}
	return -1;
}

/** Scan once. Index both ends so moving the caret only needs a lookup. */
export function scanMathStructure(source: string) {
	const pairs = new Map<number, Pair>();
	const environments: EnvironmentTag[] = [];
	const stack: { span: Span; expected: string; boundary: boolean }[] = [];
	// Only TeX groups and environments constrain diagnostics. Visible brackets can be asymmetric.
	const openEnvironments: EnvironmentTag[] = [];
	const openGroups: Span[] = [];
	let textDepth = 0;
	let issue: StructureIssue | null = null;
	let uncertain = false;
	// Consume escaped characters and entire control words before interpreting punctuation.
	const tokens = /%[^\n]*|\\(begin|end)\s*\{([a-zA-Z]+\*?)\}|\\(left|right)(?![a-zA-Z])[ \t]*(?:\\[a-zA-Z]+|\\.|[()[\].|<>/])|\\[a-zA-Z]+|\\.|[()[\]{}]/g;
	let match: RegExpExecArray | null;
	while ((match = tokens.exec(source))) {
		const token = match[0];
		if (token.startsWith("%")) continue;
		if (token === "\\verb") {
			const end = verbatimEnd(source, tokens.lastIndex);
			if (end < 0) {
				uncertain = true;
				break;
			}
			tokens.lastIndex = end;
			continue;
		}
		const span = { from: match.index, to: tokens.lastIndex };
		let expected = delimiters.get(token);
		let closing = token;
		if (match[1] && match[2]) {
			if (textDepth) continue;
			const name = match[2];
			const tag = { ...span, name, closing: match[1] === "end" };
			environments.push(tag);
			if (!issue && !uncertain) {
				if (!tag.closing) openEnvironments.push(tag);
				else {
					const open = openEnvironments.pop();
					if (!open) issue = { kind: "extraEnd", close: tag };
					else if (open.name !== name) {
						const nested = openEnvironments.some(parent => parent.name === name);
						issue = { kind: nested ? "nesting" : "mismatch", open, close: tag };
					}
				}
			}
			if (match[1] === "begin") expected = "end:" + name;
			else closing = "end:" + name;
		} else if (match[3]) {
			// TeX permits asymmetric pairs, including \left. ... \right|.
			if (match[3] === "left") expected = "right";
			else closing = "right";
		} else if (token === "{") {
			openGroups.push(span);
		} else if (token === "}") {
			if (openGroups.length === textDepth) textDepth = 0;
			if (!openGroups.pop() && !uncertain && !issue) issue = { kind: "extraBrace", close: span };
		} else if (!expected && !closers.has(token)) {
			if (!textDepth && token !== "\\textstyle" && /^\\(?:text[a-zA-Z]*|mbox|operatorname)$/.test(token) &&
				/^\*?\s*\{/.test(source.slice(tokens.lastIndex))) textDepth = openGroups.length + 1;
			// A partial tag or macro expansion can change the meaning of later closers.
			if (!textDepth && /^\\(?:begin|end|[egx]?def|(?:re)?newcommand|providecommand)$/.test(token)) {
				uncertain = true;
			}
			continue;
		}
		const boundary = token === "{" || token === "}" || !!match[1] || !!match[3];
		if (expected) {
			stack.push({ span, expected, boundary });
			continue;
		}
		// Visible punctuation can be one-sided, but cannot consume a group or escape it.
		if (boundary) {
			while (stack.length && !stack[stack.length - 1]!.boundary) stack.pop();
		} else if (stack[stack.length - 1]?.boundary) continue;
		const open = stack.pop();
		if (open?.expected !== closing) continue;
		const pair = { open: open.span, close: span };
		for (const end of [pair.open, pair.close]) {
			for (let i = end.from; i < end.to; i++) pairs.set(i, pair);
		}
	}
	// A conflicting closer is stronger evidence than an unmatched opener.
	const group = openGroups[openGroups.length - 1];
	const env = openEnvironments[openEnvironments.length - 1];
	const lastOpen = env && (!group || env.from > group.from) ? env : group;
	const unclosed: (Span & { name?: string }) | undefined = uncertain || issue ? undefined : lastOpen;
	return { pairs, environments, issue, unclosed };
}

export type MathStructure = ReturnType<typeof scanMathStructure>;

/** Ignore the tag being typed, including an editor-supplied closing brace. */
export function environmentToClose({ environments }: MathStructure, from: number): string | undefined {
	const open: string[] = [];
	let i = 0;
	for (; i < environments.length; i++) {
		const tag = environments[i]!;
		if (tag.from >= from) break;
		if (!tag.closing) open.push(tag.name);
		else if (open.pop() !== tag.name) return;
	}
	const name = open.pop();
	if (!name) return;

	// Reserve one closing tag per outer environment, including same-name ancestors.
	// Ignore complete sibling environments following the caret.
	let nested = 0;
	for (; i < environments.length; i++) {
		const tag = environments[i]!;
		if (tag.from === from) continue;
		if (!tag.closing) nested++;
		else if (nested) nested--;
		else if (open[open.length - 1] === tag.name) open.pop();
		else if (tag.name === name) return;
	}
	return name;
}
