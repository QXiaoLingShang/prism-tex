import type { ChangeSpec } from "@codemirror/state";
import { columnSeparator, isGridName, isPairEnvironment, MAX_CELLS, type GridName } from "./environments";
import { detectMathContext } from "./mathContext";

interface Cell {
	from: number;
	to: number;
}

interface Frame {
	name: string;
	from: number;
	depth: number;
	cellStart: number;
	rows: Cell[][];
	preamble?: Cell;
}

export interface ActiveGrid {
	name: GridName;
	from: number;
	to: number;
	rows: Cell[][];
	row: number;
	col: number;
	inline: boolean;
	preamble?: Cell;
}

function finishCell(frame: Frame, end: number): void {
	frame.rows[frame.rows.length - 1]!.push({ from: frame.cellStart, to: end });
}

function locate(frame: Frame, doc: string, head: number, end: number, inline: boolean): ActiveGrid | null {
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
	for (const [row, cells] of rows.entries()) {
		const col = cells.findIndex((cell) => cell.from <= head && head <= cell.to);
		if (col !== -1) {
			return { name, from, to: end, rows, row, col, inline, preamble: frame.preamble };
		}
	}
	return null;
}

/** Read only top-level separators in the innermost environment around the caret. */
export function activeGrid(doc: string, head: number): ActiveGrid | null {
	if (!doc.includes("\\begin{")) {
		return null;
	}
	const math = detectMathContext(doc, head);
	if (!math) {
		return null;
	}
	const stack: Frame[] = [];
	const token = /\\(begin|end)\{([a-zA-Z*]+)\}|\\\\(?:\[[^\]\n]*\])?|\\.|[{}&]|%[^\n]*/g;
	token.lastIndex = math.contentFrom;
	let limit = math.closed ? math.contentTo : math.to;
	if (!math.closed && math.type === "inline") {
		const endOfLine = doc.indexOf("\n", head);
		limit = endOfLine === -1 ? doc.length : endOfLine;
	}
	let match: RegExpExecArray | null;
	while ((match = token.exec(doc)) && match.index < limit) {
		const frame = stack[stack.length - 1];
		if (match[1] === "begin") {
			stack.push({
				name: match[2]!, from: match.index, cellStart: token.lastIndex,
				depth: 0, rows: [[]],
			});
		} else if (match[1] === "end") {
			if (!frame || frame.name !== match[2] || frame.depth !== 0) {
				return null;
			}
			stack.pop();
			if (frame.from <= head && head < token.lastIndex) {
				finishCell(frame, match.index);
				return locate(frame, doc, head, token.lastIndex, math.type === "inline");
			}
		} else if (frame) {
			if (match[0] === "{") {
				frame.depth++;
			} else if (match[0] === "}") {
				frame.depth--;
			} else if (!frame.depth && (match[0] === "&" || match[0].startsWith("\\\\"))) {
				finishCell(frame, match.index);
				if (match[0] !== "&") {
					frame.rows.push([]);
				}
				frame.cellStart = token.lastIndex;
			}
		}
	}
	return null;
}

// A cell's editable end precedes the template's comma, padding and row separator.
export function cellPosition(doc: string, grid: ActiveGrid, row: number, col: number): number {
	const cell = grid.rows[row]![col]!;
	const raw = doc.slice(cell.from, cell.to);
	let text = raw.trimEnd();
	if (grid.name === "cases" && !col && text.endsWith(",")) {
		text = text.slice(0, -1).trimEnd();
	}
	if (grid.name === "aligned" && col === 1 && text.trim() === "=" && raw[text.length] === " ") {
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
	changes: ChangeSpec;
	row: number;
	col: number;
}

export function addRow(doc: string, grid: ActiveGrid): GridEdit | null {
	const { rows, row, name } = grid;
	const width = isPairEnvironment(name) ? 2 : rows[row]!.length;
	if (rows.reduce((total, cells) => total + cells.length, width) > MAX_CELLS) {
		return null;
	}
	const from = cellPosition(doc, grid, row, rows[row]!.length - 1);
	const first = cellPosition(doc, grid, row, 0);
	const line = doc.slice(doc.lastIndexOf("\n", first - 1) + 1, first);
	const indent = grid.inline ? " " : "\n" + (/^[ \t]*/.exec(line)![0] || "\t");
	const insert = " \\\\" + indent + columnSeparator(name).repeat(width - 1);
	return { changes: { from, insert }, row: row + 1, col: 0 };
}

export function addColumn(doc: string, grid: ActiveGrid): GridEdit | null {
	const { rows, row, col, name, preamble } = grid;
	const width = rows[0]!.length;
	if (isPairEnvironment(name) || rows.length * (width + 1) > MAX_CELLS ||
		rows.some((cells) => cells.length !== width)) {
		return null;
	}
	const changes: ChangeSpec[] = [];
	if (preamble) {
		const spec = doc.slice(preamble.from, preamble.to);
		if (!/^[lcr]+$/.test(spec) || spec.length !== width) {
			return null;
		}
		changes.push({ from: preamble.from + col + 1, insert: spec[col]! });
	}
	for (let i = 0; i < rows.length; i++) {
		changes.push({ from: cellPosition(doc, grid, i, col), insert: " & " });
	}
	return { changes, row, col: col + 1 };
}
