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
	quotes: number;
}

function parseFenceLine(line: string, quotes: number): FenceState | null {
	const match = /^[ ]{0,3}(`{3,}|~{3,})/.exec(line);
	if (!match?.[1]) {
		return null;
	}
	const seq = match[1];
	const firstChar = seq[0];
	if (firstChar !== "`" && firstChar !== "~") {
		return null;
	}
	return { char: firstChar, length: seq.length, quotes };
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

/** Only these facts about earlier Markdown lines affect the next line. */
export interface LineState {
	readonly display: boolean;
	readonly fence: FenceState | null;
}

export const plainLine: LineState = { display: false, fence: null };

export function sameLineState(a: LineState, b: LineState): boolean {
	return a === b || (a.display === b.display &&
		a.fence?.char === b.fence?.char && a.fence?.length === b.fence?.length &&
		a.fence?.quotes === b.fence?.quotes);
}

function codeSpanEnd(line: string, start: number): number {
	let width = 1;
	while (line[start + width] === "`") width++;
	const close = line.indexOf("`".repeat(width), start + width);
	return close < 0 ? line.length + 1 : close + width;
}

interface LineEvents {
	onCode(from: number, to: number): void;
	onDelimiter(offset: number): void;
}

// Indexing needs only the outgoing state. A cursor query also consumes offsets.
export function scanMathLine(line: string, start: LineState, events?: LineEvents): LineState {
	// Strip quote markers only for fence recognition. Formula offsets stay in the source.
	const prefix = /^(?: {0,3}>[ \t]?)+/.exec(line)?.[0] ?? "";
	const quotes = prefix.match(/>/g)?.length ?? 0;
	const body = line.slice(prefix.length);
	if (start.fence && quotes >= start.fence.quotes) {
		events?.onCode(0, line.length + 1);
		return quotes === start.fence.quotes && isClosingFence(body, start.fence)
			? { display: start.display, fence: null } : start;
	}
	// Leaving a blockquote also ends an unclosed fence in that quote.
	if (start.fence) start = { display: start.display, fence: null };
	const fence = parseFenceLine(body, quotes);
	if (fence) {
		events?.onCode(0, line.length + 1);
		return { display: start.display, fence };
	}
	if (!events && !line.includes("$$")) return start;

	let display = start.display;
	for (let i = 0; i < line.length; i++) {
		if (!display && line[i] === "`" && !isEscaped(line, i)) {
			const end = codeSpanEnd(line, i);
			events?.onCode(i + 1, end);
			i = end - 1;
		} else if (line[i] === "$" && line[i + 1] === "$" && !isEscaped(line, i)) {
			events?.onDelimiter(i);
			display = !display;
			i++;
		}
	}
	return display === start.display ? start : { display, fence: null };
}

function displayContext(doc: string, from: number, end: number, closed: boolean): MathContext {
	return {
		type: "display", from, to: closed ? end + 2 : doc.length,
		contentFrom: from + 2, contentTo: end, content: doc.slice(from + 2, end), closed,
	};
}

/** Query a document or a slice beginning and ending at neutral Markdown lines. */
export function detectMathContext(doc: string, cursor: number): MathContext | null {
	if (cursor < 0 || cursor > doc.length) return null;
	let state = plainLine;
	const block: { open: number | null } = { open: null };
	let result: MathContext | null = null;
	let inCode = false;
	let from = 0;
	const events: LineEvents = {
		onCode(start, end) {
			if (cursor >= from + start && cursor < from + end) inCode = true;
		},
		onDelimiter(offset) {
			const pos = from + offset;
			if (block.open === null) {
				block.open = pos;
			} else {
				if (cursor >= block.open + 2 && cursor <= pos) result = displayContext(doc, block.open, pos, true);
				block.open = null;
			}
		},
	};

	while (from <= doc.length) {
		const newline = doc.indexOf("\n", from);
		const end = newline < 0 ? doc.length : newline;
		const to = end > from && doc[end - 1] === "\r" ? end - 1 : end;
		const line = doc.slice(from, to);
		state = scanMathLine(line, state, events);
		if (inCode) return null;
		if (result) return result;
		if (cursor >= from && cursor <= to && (block.open === null || cursor < block.open + 2)) {
			return detectInlineMathOnLine(line, from, cursor - from);
		}
		from = end + 1;
	}
	return block.open === null ? null : displayContext(doc, block.open, cursor, false);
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
			const end = codeSpanEnd(line, i);
			if (cursorInLine > i && cursorInLine < end) return null;
			i = end;
			continue;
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
