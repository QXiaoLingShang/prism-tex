import { isEscaped } from "../../math/mathParser";

interface CustomRule {
	line: number;
	endLine?: number;
	name: string;
	insert: string;
	description: string;
	blockOnly: boolean;
}

/** A field editor must round-trip spaces, pipes and lines containing assignments. */
export function literalRule(name: string, value: string): string | null {
	const key = name.trim().replace(/^\\/, "");
	const body = value.replace(/\r\n?/g, "\n");
	if (!/^@?\p{L}+\d*$/u.test(key) || !body.trim()) return null;
	if (!body.includes("\n")) return "\\" + key + ' = """' + body + '"""';
	if (body.split("\n").some(line => line.trim() === '"""')) return null;
	return "\\" + key + ' = """\n' + body + '\n"""';
}

/** Only a spaced top-level pipe separates the optional description. */
function splitDescription(body: string, start = 0): [string, string] {
	let depth = 0;
	for (let i = start; i < body.length; i++) {
		const c = body[i]!;
		if (c === "\\") {
			i++;
		} else if ("({[".includes(c)) {
			depth++;
		} else if (")}]".includes(c)) {
			depth = Math.max(0, depth - 1);
		} else if (!depth && c === "|") {
			if (/\s/.test(body[i - 1] ?? "") && (i + 1 === body.length || /\s/.test(body[i + 1]!))) {
				return [body.slice(0, i).trimEnd(), body.slice(i + 1).trim()];
			}
		}
	}
	return [body, ""];
}

/** Pair tags before reading assignments. A row such as "\alpha = x" is
 * indistinguishable from a new rule until we know where the environment ends. */
function environmentEnds(lines: string[]): Map<number, { line: number; end: number }> {
	const ends = new Map<number, { line: number; end: number }>();
	const stack: { name: string; line: number }[] = [];
	const tags = /\\(begin|end)\{([a-zA-Z*]+)\}|%/g;
	for (const [line, text] of lines.entries()) {
		tags.lastIndex = 0;
		let match: RegExpExecArray | null;
		while ((match = tags.exec(text))) {
			if (isEscaped(text, match.index)) continue;
			if (match[0] === "%") break;
			if (match[1] === "begin") {
				stack.push({ name: match[2]!, line });
			} else {
				const start = stack.pop();
				if (start && start.name === match[2]) ends.set(start.line, { line, end: tags.lastIndex });
			}
		}
	}
	return ends;
}

/** Preserve the next explicit rule while a multiline body is incomplete. */
function skipIncomplete(lines: string[], start: number): number {
	let i = start;
	while (i + 1 < lines.length && !/^\\[A-Za-z]+\s*=/.test(lines[i + 1]!)) i++;
	return i;
}

/** Keep configuration delimiters outside the template grammar. Quoted blocks
 * preserve all body characters, including leading and trailing spaces. */
export function* customRules(raw: string): Generator<CustomRule> {
	const lines = raw.split(/\r\n?|\n/);
	const ends = raw.includes("\\begin{") ? environmentEnds(lines) : undefined;
	let lastQuote = lines.length - 1;
	while (lastQuote >= 0 && lines[lastQuote]!.trim() !== '"""') lastQuote--;
	for (let i = 0; i < lines.length; i++) {
		const line = i + 1;
		const rule = lines[i]!.trim();
		if (!rule || rule.startsWith("#")) continue;
		const equals = rule.indexOf("=");
		const name = equals > 0 ? rule.slice(0, equals).trim().replace(/^\\/, "") : "";
		const body = rule.slice(equals + 1).trim();
		const literal = /^"""(.*)"""(?:\s*\|(.*))?$/.exec(body);
		if (literal) {
			yield { line, name, insert: literal[1]!, description: literal[2]?.trim() ?? "", blockOnly: false };
			continue;
		}
		const quoted = /^"""(?:\s*\|(.*))?$/.exec(body);
		if (quoted) {
			let insert = "";
			if (lastQuote > i) {
				const start = ++i;
				while (lines[i]!.trim() !== '"""') i++;
				insert = lines.slice(start, i).join("\n");
			} else {
				i = skipIncomplete(lines, i);
			}
			yield { line, endLine: i + 1, name, insert, description: quoted[1]?.trim() ?? "", blockOnly: true };
			continue;
		}

		if (body.startsWith("\\begin{")) {
			const close = ends?.get(i);
			if (!close) {
				i = skipIncomplete(lines, i);
				yield { line, name, insert: "", description: "", blockOnly: true };
				continue;
			}
			const source = [body, ...lines.slice(i + 1, close.line + 1)].join("\n").trimEnd();
			const tail = lines[close.line]!.slice(close.end).trimEnd();
			const [insert, description] = splitDescription(source, source.length - tail.length);
			yield { line, endLine: close.line + 1, name, insert, description, blockOnly: close.line !== i };
			i = close.line;
			continue;
		}
		const [insert, description] = splitDescription(body);
		yield { line, name, insert, description, blockOnly: false };
	}
}

/** Assignments inside a multiline template belong to the enclosing command. */
export function commandAtLine(raw: string, line: number): string | undefined {
	for (const rule of customRules(raw)) {
		if (rule.line > line) break;
		if ((rule.endLine ?? rule.line) >= line) return rule.name;
	}
	return undefined;
}
