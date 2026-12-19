import { isEscaped } from "./mathParser";
import { verbatimEnd } from "./mathStructure";
import { gridName, isGridPrefix, parseGridQuery } from "./environments";

export type CompletionMode = "command" | "env" | "bare";

export interface CompletionTriggerMatch {
	mode: CompletionMode;
	closing?: boolean;
	query: string;
	/** Offset in document where the replacement should start. */
	replaceFrom: number;
	/** Offset in document where the replacement should end. */
	replaceTo: number;
}

/** The unprefixed spellings accepted by the editor, excluding generated grids. */
export function isQuickName(name: string): boolean {
	return /^(?:[a-zA-Z]{2,}|@[a-zA-Z])$/.test(name);
}

/** A single variable or non-TeX spelling requires an explicit binding. */
export function isShortcutKey(name: string): boolean {
	return /^@?\p{L}+\d*$/u.test(name);
}

type AcceptName = (name: string, bare: boolean) => boolean;

/** Match only complete tokens. Text and environment names are literal arguments. */
export function matchBareToken(
	doc: string,
	cursor: number,
	contentFrom = 0,
	acceptName?: AcceptName,
): CompletionTriggerMatch | null {
	if (/^[\p{L}\p{N}]/u.test(doc.slice(cursor, cursor + 2))) {
		return null;
	}
	const before = doc.slice(contentFrom, cursor);
	const match = /(?:^|[^\p{L}\p{N}\\@])(@?\p{L}+(?:\d+(?:[xX*]\d*)?)?)$/u.exec(before);
	const query = match?.[1];
	if (!query || (!isQuickName(query) && !parseGridQuery(query) && !acceptName?.(query, true))) {
		return null;
	}

	// Do not split a dimension at the '*' separator when the caret is moved back.
	if (doc[cursor] === "*" && /\d/.test(doc[cursor + 1] ?? "") && (gridName(query) || parseGridQuery(query))) {
		return null;
	}

	return openGroups(before) < 0 ? null : {
		mode: "bare", query, replaceFrom: cursor - query.length, replaceTo: cursor,
	};
}

/** Negative depth means the caret is in a literal argument or a comment. */
function openGroups(before: string): number {
	let depth = 0;
	let literalDepth = 0;
	const tokens = /\\(?:text(?!style\b)[a-zA-Z]*|operatorname\*?|mbox|begin|end|label|(?:eq)?ref|url|href|tag\*?|color|class|style|cssId)\s*\{|\\verb(?![a-zA-Z])|\\.|%[^\n]*|[{}]/g;
	let token: RegExpExecArray | null;
	while ((token = tokens.exec(before)) !== null) {
		const part = token[0];
		if (part === "\\verb") {
			const end = verbatimEnd(before, tokens.lastIndex);
			if (end < 0) return -1;
			tokens.lastIndex = end;
			continue;
		}
		if (part.startsWith("%") && token.index + part.length === before.length) {
			return -1;
		}
		if (part === "}") {
			if (depth === literalDepth) {
				literalDepth = 0;
			}
			depth = Math.max(0, depth - 1);
		} else if (part === "{" || (part.length > 2 && part.startsWith("\\") && part.endsWith("{"))) {
			depth++;
			if (!literalDepth && part !== "{") {
				literalDepth = depth;
			}
		}
	}
	return literalDepth ? -1 : depth;
}

// Reserve closing braces needed by outer groups, even with editor auto-pairing off.
function environmentEnd(doc: string, head: number, outer: number): number {
	const right = /^[ \t]*\}/.exec(doc.slice(head));
	if (!right) return head;
	const end = head + right[0].length;
	if (!outer) return end;
	const tokens = /\\verb(?![a-zA-Z])|\\.|%[^\n]*|[{}]/g;
	tokens.lastIndex = end;
	let token: RegExpExecArray | null;
	while ((token = tokens.exec(doc))) {
		if (token[0] === "\\verb") {
			const next = verbatimEnd(doc, tokens.lastIndex);
			if (next < 0) return head;
			tokens.lastIndex = next;
		}
		if (token[0] === "{") outer++;
		if (token[0] === "}" && --outer === 0) return end;
	}
	return head;
}

/**
 * Extracts a LaTeX completion trigger (`\cmd`, `\begin{env`, or bare word) before the cursor
 * within the active math context.
 */
function matchPrefix(
	doc: string,
	cursorOffset: number,
	contentFrom: number,
	triggerOnBackslashOnly: boolean,
	acceptName?: AcceptName,
): CompletionTriggerMatch | null {
	const sliceStart = Math.max(contentFrom, doc.lastIndexOf("\n", cursorOffset - 1) + 1);
	const beforeCursor = doc.slice(sliceStart, cursorOffset);

	// Match sized environments before the general command and bare-word rules.
	const grid = /\\(begin\{)?([a-zA-Z]+\d+(?:[xX*]\d*)?)$/.exec(beforeCursor);
	if (grid?.[2] && !isEscaped(beforeCursor, grid.index) && (parseGridQuery(grid[2]) || isGridPrefix(grid[2]))) {
		const env = Boolean(grid[1]);
		return {
			mode: env ? "env" : "command",
			query: grid[2],
			replaceFrom: sliceStart + grid.index,
			replaceTo: cursorOffset,
		};
	}

	// Opening tags expand a template. Closing tags only complete the name.
	const envMatch = /\\(begin|end)[ \t]*\{([a-zA-Z*]*)$/.exec(beforeCursor);
	if (envMatch && envMatch[2] !== undefined && !isEscaped(beforeCursor, envMatch.index)) {
		const fullMatchStart = cursorOffset - envMatch[0].length;
		return {
			mode: "env",
			...(envMatch[1] === "end" ? { closing: true } : {}),
			query: envMatch[2],
			replaceFrom: fullMatchStart,
			replaceTo: cursorOffset,
		};
	}

	// Only registered spellings may extend a TeX command with digits or Unicode.
	if (acceptName) {
		const custom = /\\(@?\p{L}+\d*)$/u.exec(beforeCursor);
		const name = custom?.[1];
		if (custom && name && !isEscaped(beforeCursor, custom.index) && acceptName(name, false) &&
			!/^[\p{L}\p{N}]/u.test(doc.slice(cursorOffset, cursorOffset + 2))) {
			return { mode: "command", query: name, replaceFrom: sliceStart + custom.index, replaceTo: cursorOffset };
		}
	}

	// 2. Command trigger: \cmdPrefix (ignore escaped `\\` line breaks)
	const cmdMatch = /\\([a-zA-Z]*)$/.exec(beforeCursor);
	if (cmdMatch && cmdMatch[1] !== undefined) {
		const backslashIndex = beforeCursor.length - cmdMatch[0].length;
		if (!isEscaped(beforeCursor, backslashIndex)) {
			const replaceFrom = cursorOffset - cmdMatch[0].length;
			return {
				mode: "command",
				query: cmdMatch[1],
				replaceFrom,
				replaceTo: cursorOffset,
			};
		}
	}

	if (!triggerOnBackslashOnly) {
		return matchBareToken(doc, cursorOffset, contentFrom, acceptName);
	}
	return null;
}

function inComment(doc: string, head: number, start: number): boolean {
	const from = Math.max(start, doc.lastIndexOf("\n", head - 1) + 1);
	for (let i = from; i < head; i++) {
		if (doc[i] === "%" && !isEscaped(doc, i)) return true;
	}
	return false;
}

/** Return null for unsafe replacements, including on explicit invocation. */
export function matchCompletionTrigger(
	doc: string,
	head: number,
	{ backslashOnly = true, manual = false, contentFrom = 0, acceptName }:
		{ backslashOnly?: boolean; manual?: boolean; contentFrom?: number; acceptName?: AcceptName } = {},
): CompletionTriggerMatch | null {
	if (inComment(doc, head, contentFrom)) return null;
	const trigger = matchPrefix(doc, head, contentFrom, backslashOnly && !manual, acceptName);
	if (!trigger) {
		return manual ? { mode: "command", query: "", replaceFrom: head, replaceTo: head } : null;
	}

	const right = doc[head] ?? "";
	if (trigger.mode === "env") {
		// A new environment may have an auto-paired brace, but never consume
		// part of a name or expand a second body inside a completed environment.
		if (/[A-Za-z0-9*]/.test(right)) return null;
		const before = doc.slice(contentFrom, trigger.replaceFrom);
		const outer = openGroups(before);
		if (outer < 0) return null;
		trigger.replaceTo = environmentEnd(doc, head, outer);
		if (!trigger.closing && trigger.replaceTo > head) {
			const after = doc.slice(trigger.replaceTo);
			if (environmentBalance(before) + environmentBalance(after) < 0) return null;
		}
	}
	if (trigger.mode === "command") {
		const sized = /\d/.test(trigger.query);
		if ((sized || gridName(trigger.query)) && /[0-9*]/.test(right)) return null;
		if (/[A-Za-z]/.test(right)) {
			if (!manual || sized) return null;
			while (/[A-Za-z]/.test(doc[trigger.replaceTo] ?? "")) trigger.replaceTo++;
		}
	}
	return trigger;
}

// An unmatched closing tag belongs to this trigger. Outer pairs cancel out.
function environmentBalance(text: string): number {
	const tokens = /\\(begin|end)\s*\{[A-Za-z*]+\}|\\.|%[^\n]*/g;
	let depth = 0;
	let match: RegExpExecArray | null;
	while ((match = tokens.exec(text)) !== null) {
		if (match[1] === "begin") depth++;
		if (match[1] === "end") depth--;
	}
	return depth;
}
