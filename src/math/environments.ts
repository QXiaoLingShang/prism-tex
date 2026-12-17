import type { LatexEntry } from "../catalog/types";

const names = {
	mat: "matrix", matrix: "matrix",
	pmat: "pmatrix", pmatrix: "pmatrix",
	bmat: "bmatrix", bmatrix: "bmatrix",
	Bmat: "Bmatrix", Bmatrix: "Bmatrix",
	vmat: "vmatrix", vmatrix: "vmatrix",
	Vmat: "Vmatrix", Vmatrix: "Vmatrix",
	eye: "pmatrix", array: "array", cases: "cases",
	align: "aligned", aligned: "aligned",
} as const;

export type GridName = (typeof names)[keyof typeof names];

export function isGridName(name: string): name is GridName {
	return Object.values<string>(names).includes(name);
}

export function columnSeparator(name: GridName): string {
	if (name === "cases") {
		return ", & ";
	}
	return name === "aligned" ? " &= " : " & ";
}

export function isPairEnvironment(name: GridName): boolean {
	return name === "cases" || name === "aligned";
}

interface GridSpec {
	name: GridName;
	rows: number;
	cols: number;
	identity: boolean;
}

// Bound both placeholder decorations and the amount of LaTeX sent to MathJax.
export const MAX_CELLS = 1024;

export function parseGridQuery(query: string): GridSpec | null {
	const match = /^([A-Za-z]+)([1-9]\d{0,3})(?:[xX*]([1-9]\d{0,3}))?$/.exec(query);
	if (!match?.[1] || !Object.prototype.hasOwnProperty.call(names, match[1])) {
		return null;
	}
	const key = match[1] as keyof typeof names;
	const name = names[key];
	const rows = Number(match[2]);
	const identity = key === "eye";
	const pair = isPairEnvironment(name);
	if ((pair || identity) && match[3]) {
		return null;
	}
	const cols = pair ? 2 : Number(match[3] ?? rows);
	return rows * cols <= MAX_CELLS ? { name, rows, cols, identity } : null;
}

function gridBody(spec: GridSpec, preview: boolean): string {
	const { name, rows, cols, identity } = spec;
	// Show a compact sample for large matrices; insert every cell.
	const height = preview ? Math.min(rows, 5) : rows;
	const width = preview ? Math.min(cols, 5) : cols;
	const preamble = name === "array" ? "{" + "c".repeat(width) + "}" : "";
	const lines = [];
	for (let row = 0; row < height; row++) {
		const cells = [];
		for (let col = 0; col < width; col++) {
			const ellipsisRow = rows > height && row === height - 2;
			const ellipsisCol = cols > width && col === width - 2;
			if (ellipsisRow || ellipsisCol) {
				cells.push(ellipsisRow ? (ellipsisCol ? "\\ddots" : "\\vdots") : "\\cdots");
			} else if (identity) {
				cells.push(row === col ? "1" : "0");
			} else {
				cells.push(preview ? "\\square" : "$" + (row * cols + col + 1));
			}
		}
		lines.push(cells.join(columnSeparator(name)));
	}
	const body = lines.join(preview ? " \\\\ " : " \\\\\n\t");
	const content = preview ? body : "\n\t" + body + "\n";
	return "\\begin{" + name + "}" + preamble + content + "\\end{" + name + "}";
}

export function gridCompletion(query: string, mode: "env" | "command"): LatexEntry | null {
	const spec = parseGridQuery(query);
	if (!spec) {
		return null;
	}
	return {
		id: "grid-" + query,
		navigation: "grid",
		label: mode === "env" ? query : "\\" + query,
		insert: gridBody(spec, false) + "$0",
		preview: gridBody(spec, true),
		description: spec.name + " · " + spec.rows + " × " + spec.cols,
		category: "environment",
		mode,
	};
}

export function gridName(query: string): GridName | undefined {
	return Object.prototype.hasOwnProperty.call(names, query) ? names[query as keyof typeof names] : undefined;
}

/** Keep suggestions open while the user is typing the column count. */
export function isGridPrefix(query: string): boolean {
	return /\d[xX*]$/.test(query) && parseGridQuery(query + "1") !== null;
}

const square = { defaultSize: "2x2", alternatives: ["2x3", "3x3", "3x4"] };
const pair = { defaultSize: "3", alternatives: ["4"] };
const identity = { defaultSize: "2", alternatives: ["3", "4"] };

function gridSizes(query: string) {
	const name = gridName(query);
	if (!name) return undefined;
	return query === "eye" ? identity : isPairEnvironment(name) ? pair : square;
}

export function defaultGridQuery(query: string): string | undefined {
	const sizes = gridSizes(query);
	return sizes && query + sizes.defaultSize;
}

/** A sized example can insert a different shape than the selected default. */
export function gridExample(name: GridName): string {
	const key = Object.keys(names).find(key => gridName(key) === name) ?? name;
	return key + (isPairEnvironment(name) ? "3" : "2x3");
}

export function gridSuggestions(query: string, mode: "env" | "command"): LatexEntry[] {
	const sizes = gridSizes(query);
	const suffixes = sizes ? [sizes.defaultSize, ...sizes.alternatives]
		: isGridPrefix(query) ? ["1", "2", "3", "4", "5"] : [];
	return suffixes.map(suffix => gridCompletion(query + suffix, mode))
		.filter((entry): entry is LatexEntry => entry !== null);
}

// Inline math cannot span Markdown lines.
export function insertionTemplate(entry: LatexEntry, inline: boolean): string {
	return inline && entry.category === "environment"
		? entry.insert.replace(/\n\t?/g, " ")
		: entry.insert;
}
