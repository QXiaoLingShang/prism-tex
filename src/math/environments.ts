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

export function gridBody(spec: GridSpec, preview: boolean): string {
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

export function gridName(query: string): GridName | undefined {
	return Object.prototype.hasOwnProperty.call(names, query) ? names[query as keyof typeof names] : undefined;
}

/** Keep suggestions open while the user is typing the column count. */
export function isGridPrefix(query: string): boolean {
	return /\d[xX*]$/.test(query) && parseGridQuery(query + "1") !== null;
}

export function gridAlias(name: GridName): string {
	return Object.keys(names).find(key => gridName(key) === name) ?? name;
}
