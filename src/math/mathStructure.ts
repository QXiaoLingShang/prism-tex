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
			environments.push({ ...span, name, closing: match[1] === "end" });
			if (match[1] === "begin") expected = "end:" + name;
			else closing = "end:" + name;
		} else if (match[3]) {
			// TeX permits asymmetric pairs, including \left. ... \right|.
			if (match[3] === "left") expected = "right";
			else closing = "right";
		} else if (!expected && !closers.has(token)) {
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
	return { pairs, environments };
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
