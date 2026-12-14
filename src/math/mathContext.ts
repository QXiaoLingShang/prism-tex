import { isGridPrefix, parseGridQuery } from "./environments";

export type MathType = "inline" | "display";

export interface MathContext {
	type: MathType;
	/** Offset of opening '$' or '$$' in the document. */
	from: number;
	/** Offset right after closing '$' or '$$' (or cursor/line end if unclosed). */
	to: number;
	/** Start offset of the raw LaTeX content inside delimiters. */
	contentFrom: number;
	/** End offset of the raw LaTeX content inside delimiters. */
	contentTo: number;
	/** Raw LaTeX expression between delimiters. */
	content: string;
	/** Whether closing delimiter was found. */
	closed: boolean;
}

export type CompletionMode = "command" | "env" | "bare";

export interface CompletionTriggerMatch {
	mode: CompletionMode;
	query: string;
	/** Offset in document where the replacement should start. */
	replaceFrom: number;
	/** Offset in document where the replacement should end. */
	replaceTo: number;
}

export function isEscaped(text: string, index: number): boolean {
	let backslashes = 0;
	for (let i = index - 1; i >= 0 && text[i] === "\\"; i--) {
		backslashes++;
	}
	return backslashes % 2 === 1;
}

interface FenceState {
	char: "`" | "~";
	length: number;
}

function parseFenceLine(line: string): FenceState | null {
	const match = /^[ ]{0,3}(`{3,}|~{3,})/.exec(line);
	if (!match?.[1]) {
		return null;
	}
	const seq = match[1];
	const firstChar = seq[0];
	if (firstChar !== "`" && firstChar !== "~") {
		return null;
	}
	return { char: firstChar, length: seq.length };
}

function isClosingFence(line: string, fence: FenceState): boolean {
	const trimmed = line.trim();
	if (trimmed.length < fence.length) {
		return false;
	}
	for (let i = 0; i < trimmed.length; i++) {
		if (trimmed[i] !== fence.char) {
			return false;
		}
	}
	return true;
}

function isLikelyUnclosedCurrency(content: string): boolean {
	const trimmed = content.trim();
	if (!trimmed) {
		return false;
	}
	if (/[\\^_{}+\-*/=<>()[\]|]/.test(trimmed)) {
		return false;
	}
	return /^\d+(?:[.,]\d+)?(?:\s|$)/.test(trimmed);
}

interface LineInfo {
	text: string;
	from: number;
	to: number;
}

function splitLinesWithOffsets(doc: string): LineInfo[] {
	const lines: LineInfo[] = [];
	let start = 0;
	for (let i = 0; i <= doc.length; i++) {
		if (i === doc.length || doc[i] === "\n") {
			const end = i > start && doc[i - 1] === "\r" ? i - 1 : i;
			lines.push({
				text: doc.slice(start, end),
				from: start,
				to: end,
			});
			start = i + 1;
		}
	}
	return lines;
}

/**
 * Detects whether `cursorOffset` is inside an inline (`$...$`) or display (`$$...$$`)
 * math region, ignoring fenced code blocks, inline code spans, and escaped `\$`.
 * Supports unclosed inline/display math while the user is actively typing.
 */
export function detectMathContext(doc: string, cursorOffset: number): MathContext | null {
	if (cursorOffset < 0 || cursorOffset > doc.length) {
		return null;
	}

	const lines = splitLinesWithOffsets(doc);
	let fence: FenceState | null = null;
	let displayOpenOffset: number | null = null;
	let cursorLineIdx = -1;

	for (let li = 0; li < lines.length; li++) {
		const lineInfo = lines[li];
		if (!lineInfo) {
			continue;
		}
		if (cursorOffset >= lineInfo.from && cursorOffset <= lineInfo.to) {
			cursorLineIdx = li;
		}

		const line = lineInfo.text;
		if (fence) {
			if (isClosingFence(line, fence)) {
				fence = null;
			}
			if (li === cursorLineIdx) {
				return null;
			}
			continue;
		}

		const maybeFence = parseFenceLine(line);
		if (maybeFence) {
			fence = maybeFence;
			if (li === cursorLineIdx) {
				return null;
			}
			continue;
		}

		let i = 0;
		while (i < line.length) {
			if (displayOpenOffset === null && line[i] === "`" && !isEscaped(line, i)) {
				let tickLen = 1;
				while (i + tickLen < line.length && line[i + tickLen] === "`") {
					tickLen++;
				}
				const closeTick = line.indexOf("`".repeat(tickLen), i + tickLen);
				if (closeTick !== -1) {
					const absStart = lineInfo.from + i;
					const absEnd = lineInfo.from + closeTick + tickLen;
					if (cursorOffset > absStart && cursorOffset < absEnd) {
						return null;
					}
					i = closeTick + tickLen;
					continue;
				}
				if (cursorLineIdx === li && cursorOffset > lineInfo.from + i) {
					return null;
				}
				break;
			}

			if (line[i] === "$" && line[i + 1] === "$" && !isEscaped(line, i)) {
				const absPos = lineInfo.from + i;
				if (displayOpenOffset === null) {
					displayOpenOffset = absPos;
				} else {
					const contentFrom = displayOpenOffset + 2;
					const contentTo = absPos;
					if (cursorOffset >= contentFrom && cursorOffset <= contentTo) {
						return {
							type: "display",
							from: displayOpenOffset,
							to: absPos + 2,
							contentFrom,
							contentTo,
							content: doc.slice(contentFrom, contentTo),
							closed: true,
						};
					}
					displayOpenOffset = null;
				}
				i += 2;
				continue;
			}
			i++;
		}
	}

	if (displayOpenOffset !== null && cursorOffset >= displayOpenOffset + 2) {
		const contentFrom = displayOpenOffset + 2;
		return {
			type: "display",
			from: displayOpenOffset,
			to: doc.length,
			contentFrom,
			contentTo: cursorOffset,
			content: doc.slice(contentFrom, cursorOffset),
			closed: false,
		};
	}

	if (cursorLineIdx === -1) {
		return null;
	}

	const currentLine = lines[cursorLineIdx];
	if (!currentLine) {
		return null;
	}
	return detectInlineMathOnLine(currentLine.text, currentLine.from, cursorOffset - currentLine.from);
}

function detectInlineMathOnLine(
	line: string,
	lineFrom: number,
	cursorInLine: number,
): MathContext | null {
	let inlineOpen: number | null = null;
	let i = 0;

	while (i < line.length) {
		if (inlineOpen === null && line[i] === "`" && !isEscaped(line, i)) {
			let tickLen = 1;
			while (i + tickLen < line.length && line[i + tickLen] === "`") {
				tickLen++;
			}
			const closeTick = line.indexOf("`".repeat(tickLen), i + tickLen);
			if (closeTick !== -1) {
				if (cursorInLine > i && cursorInLine < closeTick + tickLen) {
					return null;
				}
				i = closeTick + tickLen;
				continue;
			}
			if (cursorInLine > i) {
				return null;
			}
			break;
		}

		if (line[i] === "$" && line[i + 1] === "$" && !isEscaped(line, i)) {
			i += 2;
			continue;
		}

		if (line[i] === "$" && !isEscaped(line, i)) {
			if (inlineOpen === null) {
				inlineOpen = i;
			} else {
				const close = i;
				if (cursorInLine > inlineOpen && cursorInLine <= close) {
					const content = line.slice(inlineOpen + 1, close);
					return {
						type: "inline",
						from: lineFrom + inlineOpen,
						to: lineFrom + close + 1,
						contentFrom: lineFrom + inlineOpen + 1,
						contentTo: lineFrom + close,
						content,
						closed: true,
					};
				}
				inlineOpen = null;
			}
		}

		i++;
	}

	if (inlineOpen !== null && cursorInLine > inlineOpen) {
		const content = line.slice(inlineOpen + 1, cursorInLine);
		if (isLikelyUnclosedCurrency(content)) {
			return null;
		}
		return {
			type: "inline",
			from: lineFrom + inlineOpen,
			to: lineFrom + cursorInLine,
			contentFrom: lineFrom + inlineOpen + 1,
			contentTo: lineFrom + cursorInLine,
			content,
			closed: false,
		};
	}

	return null;
}

/** Match only complete tokens. Text and environment names are literal arguments. */
export function matchBareToken(
	doc: string,
	cursor: number,
	math: MathContext,
): CompletionTriggerMatch | null {
	if (/^[\p{L}\p{N}]/u.test(doc.slice(cursor, cursor + 2))) {
		return null;
	}
	const before = doc.slice(math.contentFrom, cursor);
	const match = /(?:^|[^\p{L}\p{N}\\@])([a-zA-Z]{2,}(?:\d+(?:[xX*]\d*)?)?|@[a-zA-Z])$/u.exec(before);
	const query = match?.[1];
	if (!query || (/\d/.test(query) && !parseGridQuery(query))) {
		return null;
	}

	let depth = 0;
	let literalDepth = 0;
	const tokens = /\\(?:text[a-zA-Z]*|operatorname\*?|mbox|begin|end|label|ref|url)\s*\{|\\.|%[^\n]*|[{}]/g;
	let token: RegExpExecArray | null;
	while ((token = tokens.exec(before)) !== null) {
		const part = token[0];
		if (part.startsWith("%") && token.index + part.length === before.length) {
			return null;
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
	return literalDepth ? null : {
		mode: "bare", query, replaceFrom: cursor - query.length, replaceTo: cursor,
	};
}

/**
 * Extracts a LaTeX completion trigger (`\cmd`, `\begin{env`, or bare word) before the cursor
 * within the active math context.
 */
export function matchCompletionTrigger(
	doc: string,
	cursorOffset: number,
	mathCtx: MathContext,
	triggerOnBackslashOnly: boolean,
): CompletionTriggerMatch | null {
	const sliceStart = Math.max(mathCtx.contentFrom, doc.lastIndexOf("\n", cursorOffset - 1) + 1);
	const beforeCursor = doc.slice(sliceStart, cursorOffset);

	// Match sized environments before the general command and bare-word rules.
	const grid = /\\(begin\{)?([a-zA-Z]+\d+(?:[xX*]\d*)?)$/.exec(beforeCursor);
	if (grid?.[2] && !isEscaped(beforeCursor, grid.index) && (parseGridQuery(grid[2]) || isGridPrefix(grid[2]))) {
		const env = Boolean(grid[1]);
		return {
			mode: env ? "env" : "command",
			query: grid[2],
			replaceFrom: sliceStart + grid.index,
			replaceTo: env && doc[cursorOffset] === "}" ? cursorOffset + 1 : cursorOffset,
		};
	}

	// 1. Environment trigger: \begin{envPrefix
	const envMatch = /\\begin\{([a-zA-Z*]*)$/.exec(beforeCursor);
	if (envMatch && envMatch[1] !== undefined && !isEscaped(beforeCursor, envMatch.index)) {
		const fullMatchStart = cursorOffset - envMatch[0].length;
		const replaceTo = doc[cursorOffset] === "}" ? cursorOffset + 1 : cursorOffset;
		return {
			mode: "env",
			query: envMatch[1],
			replaceFrom: fullMatchStart,
			replaceTo,
		};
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
		return matchBareToken(doc, cursorOffset, mathCtx);
	}
	return null;
}