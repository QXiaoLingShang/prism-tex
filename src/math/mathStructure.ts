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

/** Scan once. Index both ends so moving the caret only needs a lookup. */
export function scanMathStructure(source: string) {
	const pairs = new Map<number, Pair>();
	const environments: EnvironmentTag[] = [];
	const stack: { span: Span; expected: string }[] = [];
	// Only TeX groups and environments constrain diagnostics. Visible brackets can be asymmetric.
	const openEnvironments: EnvironmentTag[] = [];
	let depth = 0;
	let issue: StructureIssue | null = null;
	let uncertain = false;
	// Consume escaped characters and entire control words before interpreting punctuation.
	const tokens = /%[^\n]*|\\(begin|end)[ \t]*\{([a-zA-Z]+\*?)\}|\\(left|right)(?![a-zA-Z])[ \t]*(?:\\[a-zA-Z]+|\\.|[()[\].|<>/])|\\[a-zA-Z]+|\\.|[()[\]{}]/g;
	let match: RegExpExecArray | null;
	while ((match = tokens.exec(source))) {
		const token = match[0];
		if (token.startsWith("%")) continue;
		const span = { from: match.index, to: tokens.lastIndex };
		let expected = delimiters.get(token);
		let closing = token;
		if (match[1] && match[2]) {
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
			depth++;
		} else if (token === "}") {
			if (--depth < 0 && !uncertain && !issue) issue = { kind: "extraBrace", close: span };
		} else if (!expected && !closers.has(token)) {
			// A partial tag or verbatim payload makes later closing tokens ambiguous.
			if (token === "\\begin" || token === "\\end" || token === "\\verb") uncertain = true;
			continue;
		}
		if (expected) {
			stack.push({ span, expected });
			continue;
		}
		const open = stack.pop();
		if (open?.expected !== closing) continue;
		const pair = { open: open.span, close: span };
		for (const end of [pair.open, pair.close]) {
			for (let i = end.from; i < end.to; i++) pairs.set(i, pair);
		}
	}
	return { pairs, environments, issue };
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

	// A later, separate pair of the same name does not close this environment.
	let nested = 0;
	for (; i < environments.length; i++) {
		const tag = environments[i]!;
		if (tag.from === from || tag.name !== name) continue;
		if (tag.closing && nested === 0) return;
		nested += tag.closing ? -1 : 1;
	}
	return name;
}
