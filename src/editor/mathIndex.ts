import { StateField, type EditorState, type Text, type Transaction } from "@codemirror/state";
import { scanMathStructure, type MathStructure } from "../math/mathStructure";
import {
	detectMathContext, plainLine, sameLineState, scanMathLine, type LineState, type MathContext,
} from "../math/mathParser";

// ends[n] is the state after line n. Entry 0 is the start of the document.
// Store no absolute offsets here: typing on one line shifts all later offsets.
function buildIndex(doc: Text): LineState[] {
	const ends = [plainLine];
	for (const line of doc.iterLines()) {
		ends.push(scanMathLine(line, ends[ends.length - 1]!));
	}
	return ends;
}

function updateIndex(ends: LineState[], tr: Transaction): LineState[] {
	if (!tr.docChanged) return ends;

	const doc = tr.newDoc;
	const delta = doc.lines - tr.startState.doc.lines;
	let first = doc.lines;
	let last = 1;
	tr.changes.iterChangedRanges((_from, _to, start, end) => {
		first = Math.min(first, doc.lineAt(start).number);
		last = Math.max(last, doc.lineAt(end).number);
	});

	// Keep old states immutable. Most edits don't even need to copy the array.
	let next = ends;
	if (delta) {
		next = ends.slice(0, first);
		next.length = doc.lines + 1;
		for (let n = last + 1; n <= doc.lines; n++) next[n] = ends[n - delta]!;
	}
	let carry = ends[first - 1]!;
	for (let n = first; n <= doc.lines; n++) {
		carry = scanMathLine(doc.line(n).text, carry);
		if (next !== ends || !sameLineState(carry, ends[n]!)) {
			if (next === ends) next = ends.slice();
			next[n] = carry;
		}
		// A transaction may contain several non-adjacent edits.
		if (n >= last && sameLineState(carry, ends[n - delta]!)) break;
	}
	return next;
}

export const mathIndex = StateField.define<LineState[]>({
	create: state => buildIndex(state.doc),
	update: updateIndex,
});

function readContext(state: EditorState, pos: number): MathContext | null {
	const { doc } = state;
	const ends = state.field(mathIndex);
	const line = doc.lineAt(pos);
	const before = ends[line.number - 1]!;
	if ((before.fence && ends[line.number]!.fence) || (!before.display && !line.text.includes("$"))) return null;

	let first = line.number;
	let last = first;
	while (first > 1 && !sameLineState(ends[first - 1]!, plainLine)) first--;
	while (last < doc.lines && !sameLineState(ends[last]!, plainLine)) last++;
	const start = first === line.number ? line.from : doc.line(first).from;
	const text = first === last ? line.text : doc.sliceString(start, doc.line(last).to);
	const math = detectMathContext(text, pos - start);
	return math && {
		...math, from: start + math.from, to: start + math.to,
		contentFrom: start + math.contentFrom, contentTo: start + math.contentTo,
	};
}

/** Only the opening delimiter establishes quote depth. A leading > in TeX can mean greater than. */
export function quotePrefix(state: EditorState, math: MathContext): string {
	if (math.type !== "display") return "";
	const line = state.doc.lineAt(math.from);
	return /^(?:[ \t]*>)+[ \t]?/.exec(line.text.slice(0, math.from - line.from))?.[0] ?? "";
}

/** Preserve document offsets while hiding Markdown markers from TeX and cell parsing. */
export function maskQuotes(text: string, prefix: string): string {
	return prefix ? text.split("\n" + prefix).join("\n" + " ".repeat(prefix.length)) : text;
}

// Preview and completion query the same immutable state, including misses in prose.
const latest = new WeakMap<EditorState, { pos: number; math: MathContext | null }>();

export function mathAt(state: EditorState, pos: number): MathContext | null {
	const cached = latest.get(state);
	if (cached?.pos === pos) return cached.math;
	const math = readContext(state, pos);
	if (math) math.content = maskQuotes(math.content, quotePrefix(state, math));
	latest.set(state, { pos, math });
	return math;
}

/** Only explicit completion can treat an unmatched display opener as an empty inline pair. */
export function manualMathAt(state: EditorState, pos: number): MathContext | null {
	if (pos === 0 || pos === state.doc.length || state.sliceDoc(pos - 1, pos + 1) !== "$$") {
		return mathAt(state, pos);
	}
	const math = mathAt(state, pos);
	if (math) return math.type === "display" ? math : null;

	// Check the indexed context after both dollars to exclude code, escapes and paired blocks.
	const opener = mathAt(state, pos + 1);
	if (opener?.type !== "display" || opener.closed || opener.from !== pos - 1 ||
		state.sliceDoc(pos + 1, pos + 2) === "$") return null;
	return {
		type: "inline", from: pos - 1, to: pos + 1,
		contentFrom: pos, contentTo: pos, content: "", closed: true,
	};
}

function formulaEnd(state: EditorState, math: MathContext): number {
	if (math.closed) return math.contentTo;
	return math.type === "inline" ? state.doc.lineAt(math.contentFrom).to : math.to;
}

/** Structural edits need the full suffix even when the preview has a shorter range. */
export function formulaText(state: EditorState, math: MathContext): string {
	if (math.closed) return math.content;
	const end = formulaEnd(state, math);
	return maskQuotes(state.doc.sliceString(math.contentFrom, end), quotePrefix(state, math));
}

// CodeMirror shares the immutable document across selection-only transactions.
const structures = new WeakMap<Text, { from: number; to: number; value: MathStructure }>();

export function structureAt(state: EditorState, math: MathContext): MathStructure {
	const from = math.contentFrom;
	const to = formulaEnd(state, math);
	const cached = structures.get(state.doc);
	if (cached && cached.from === from && cached.to === to) return cached.value;
	const value = scanMathStructure(formulaText(state, math));
	structures.set(state.doc, { from, to, value });
	return value;
}
