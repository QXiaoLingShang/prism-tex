import { columnSeparator, isGridName, isPairEnvironment, MAX_CELLS, type GridName } from "./environments";

export type GridAction = "next" | "prev" | "row" | "column" | "exit";

interface Span {
	from: number;
	to: number;
}

interface Cell extends Span {
	editableEnd: number;
	commentEnd?: number;
}

interface Frame {
	name: string;
	from: number;
	depth: number;
	cellStart: number;
	comments: Span[];
	rows: Cell[][];
	preamble?: Span;
}

export interface ActiveGrid {
	name: GridName;
	from: number;
	to: number;
	rows: Cell[][];
	row: number;
	col: number;
	inline: boolean;
	preamble?: Span;
}

function finishCell(doc: string, frame: Frame, end: number): void {
	const cell: Cell = { from: frame.cellStart, to: end, editableEnd: end };
	// Exclude only trailing comments. A cell can continue on the next line.
	for (let i = frame.comments.length - 1; i >= 0; i--) {
		const comment = frame.comments[i]!;
		if (doc.slice(comment.to, cell.editableEnd).trim()) break;
		cell.commentEnd ??= comment.to;
		cell.editableEnd = comment.from;
	}
	frame.comments = [];
	frame.rows[frame.rows.length - 1]!.push(cell);
}

/** Keep horizontal padding and a trailing comment with the preceding row. */
function rowBreakEnd(doc: string, afterSeparator: number): number {
	const tail = /[ \t]*(?:%[^\n]*)?(?=\n)/y;
	tail.lastIndex = afterSeparator;
	return tail.test(doc) ? tail.lastIndex : afterSeparator;
}

function locate(
	frame: Frame, doc: string, head: number, end: number, inline: boolean, action: GridAction,
): ActiveGrid | null {
	const { from, rows } = frame;
	const name = frame.name === "align" || frame.name === "align*" ? "aligned" : frame.name;
	if (!isGridName(name)) {
		return null;
	}
	if (name === "array") {
		const first = rows[0]![0]!;
		const spec = /^\s*\{([^{}]+)\}/.exec(doc.slice(first.from, first.to));
		if (!spec) {
			return null;
		}
		first.from += spec[0].length;
		frame.preamble = { from: first.from - 1 - spec[1]!.length, to: first.from - 1 };
	}
	for (const cells of rows) {
		for (const [col, cell] of cells.entries()) {
			cell.editableEnd = editableEnd(doc, cell, name, col);
		}
	}
	for (const [row, cells] of rows.entries()) {
		// For Enter only, the separator (including \\[length]) and its
		// trailing spaces and comments belong to the row above, up to the physical newline.
		const next = rows[row + 1]?.[0];
		const last = cells[cells.length - 1]!;
		if (action === "row" && next && head >= last.to && head <= next.from) {
			return { name, from, to: end, rows, row, col: cells.length - 1, inline, preamble: frame.preamble };
		}
		const col = cells.findIndex((cell) => cell.from <= head && head <= cell.to);
		if (col !== -1) {
			return { name, from, to: end, rows, row, col, inline, preamble: frame.preamble };
		}
	}
	return null;
}

/** Read only top-level separators in the innermost environment around the caret. */
export function activeGrid(
	doc: string, head: number, action: GridAction = "next", inline = false,
): ActiveGrid | null {
	if (!doc.includes("\\begin{")) return null;
	const stack: Frame[] = [];
	const token = /\\(begin|end)\{([a-zA-Z*]+)\}|\\\\\*?(?:\[[^\]\n]*\])?|\\.|[{}&]|%[^\n]*/g;
	let match: RegExpExecArray | null;
	while ((match = token.exec(doc)) !== null) {
		const frame = stack[stack.length - 1];
		if (match[1] === "begin") {
			stack.push({
				name: match[2]!, from: match.index, cellStart: token.lastIndex,
				depth: 0, rows: [[]], comments: [],
			});
		} else if (match[1] === "end") {
			if (!frame || frame.name !== match[2] || frame.depth !== 0) {
				return null;
			}
			stack.pop();
			if (frame.from <= head && head < token.lastIndex) {
				finishCell(doc, frame, match.index);
				return locate(frame, doc, head, token.lastIndex, inline, action);
			}
		} else if (frame) {
			if (match[0].startsWith("%")) {
				frame.comments.push({ from: match.index, to: token.lastIndex });
			} else if (match[0] === "{") {
				frame.depth++;
			} else if (match[0] === "}") {
				frame.depth--;
			} else if (!frame.depth && (match[0] === "&" || match[0].startsWith("\\\\"))) {
				finishCell(doc, frame, match.index);
				if (match[0] !== "&") {
					frame.rows.push([]);
				}
				frame.cellStart = match[0] !== "&"
					? rowBreakEnd(doc, token.lastIndex) : token.lastIndex;
				token.lastIndex = frame.cellStart;
			}
		}
	}
	return null;
}

// A cell's editable end precedes the template's comma, padding and row separator.
function editableEnd(doc: string, cell: Cell, name: GridName, col: number): number {
	const raw = doc.slice(cell.from, cell.editableEnd);
	let text = raw.trimEnd();
	if (name === "cases" && !col && text.endsWith(",")) {
		text = text.slice(0, -1).trimEnd();
	}
	if (name === "aligned" && col === 1 && text.trim() === "=" && raw[text.length] === " ") {
		return cell.from + text.length + 1;
	}
	if (text.length) {
		return cell.from + text.length;
	}
	// Blank cells may contain both leading padding and the newline before \end.
	const lineBreak = raw.indexOf("\n");
	if (lineBreak >= 0 && col === 0) {
		const indent = /^[ \t]*/.exec(raw.slice(lineBreak + 1))![0];
		return cell.from + lineBreak + 1 +
			(indent.endsWith(" ") && indent.length > 1 ? indent.length - 1 : indent.length);
	}
	return cell.from + (raw.startsWith(" ") ? 1 : 0);
}

export interface GridEdit {
	changes: { from: number; insert: string }[];
	row: number;
	col: number;
}

export function addRow(doc: string, grid: ActiveGrid): GridEdit | null {
	const { rows, row, name } = grid;
	const width = isPairEnvironment(name) ? 2 : rows[row]!.length;
	if (rows.reduce((total, cells) => total + cells.length, width) > MAX_CELLS) {
		return null;
	}
	const first = rows[row]![0]!.editableEnd;
	const line = doc.slice(doc.lastIndexOf("\n", first - 1) + 1, first);
	const indent = grid.inline ? " " : "\n" + (/^[ \t]*/.exec(line)![0] || "\t");
	const blank = indent + columnSeparator(name).repeat(width - 1);
	const next = rows[row + 1];
	if (next) {
		// Insert after the complete break so an existing [length] or comment
		// stays on its original row. A final \\ already opens an empty row.
		const from = next[0]!.from;
		const rest = doc.slice(from, next[0]!.to);
		const trailing = row + 2 === rows.length && next.length === 1 &&
			!rest.trim() && !/\n[ \t]*\n/.test(rest) && (!grid.inline || width > 1);
		const insert = trailing ? blank : blank + " \\\\";
		return { changes: [{ from, insert }], row: row + 1, col: 0 };
	}
	const last = rows[row]![rows[row]!.length - 1]!;
	const from = last.editableEnd;
	const changes = last.commentEnd === undefined
		? [{ from, insert: " \\\\" + blank }]
		: [{ from, insert: " \\\\" }, { from: last.commentEnd, insert: blank }];
	return { changes, row: row + 1, col: 0 };
}

export function addColumn(doc: string, grid: ActiveGrid): GridEdit | null {
	const { rows, row, col, name, preamble } = grid;
	const width = rows[0]!.length;
	if (isPairEnvironment(name) || rows.length * (width + 1) > MAX_CELLS ||
		rows.some((cells) => cells.length !== width)) {
		return null;
	}
	const changes: GridEdit["changes"] = [];
	if (preamble) {
		const spec = doc.slice(preamble.from, preamble.to);
		if (!/^[lcr]+$/.test(spec) || spec.length !== width) {
			return null;
		}
		changes.push({ from: preamble.from + col + 1, insert: spec[col]! });
	}
	for (let i = 0; i < rows.length; i++) {
		changes.push({ from: rows[i]![col]!.editableEnd, insert: " & " });
	}
	return { changes, row, col: col + 1 };
}

/** Validate the whole result before the editor commits any of the changes. */
export function validGridEdit(before: ActiveGrid, after: ActiveGrid, action: "row" | "column"): boolean {
	if (before.name !== after.name || before.from !== after.from) return false;
	if (action === "column") {
		const width = before.rows[0]!.length + 1;
		return after.rows.length === before.rows.length &&
			after.rows.every(row => row.length === width) &&
			(!after.preamble || after.preamble.to - after.preamble.from === width);
	}
	const expected = isPairEnvironment(before.name) ? 2 : before.rows[before.row]!.length;
	return after.rows[before.row + 1]?.length === expected;
}
