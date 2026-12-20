import { Decoration, EditorView } from "@codemirror/view";
import { composing } from "../../editor/composition";
import { mathAt, structureAt } from "../../editor/mathIndex";

const mark = Decoration.mark({ class: "prismtex-matching-pair" });

// Reject ordinary typing before building the full pair index. Check the command
// prefix too, since a caret can be anywhere inside \langle or \begin{matrix}.
function touchesDelimiter(source: string, pos: number, adjacent: string): boolean {
	if (/[()[\]{}\\.|<>/]/.test(adjacent)) return true;
	let start = pos;
	while (start > 0 && /[a-zA-Z*]/.test(source[start - 1]!)) start--;
	if (source[start - 1] === "\\") return true;
	if (source[start - 1] === "{") start--;
	while (start > 0 && /\s/.test(source[start - 1]!)) start--;
	return source.endsWith("\\begin", start) || source.endsWith("\\end", start) ||
		source.endsWith("\\left", start) || source.endsWith("\\right", start);
}

export const pairHighlight = EditorView.decorations.compute(["doc", "selection", composing], state => {
	const { main, ranges } = state.selection;
	if (!main.empty || ranges.length !== 1 || state.field(composing)) return Decoration.none;

	const math = mathAt(state, main.head);
	if (!math) return Decoration.none;
	const offset = math.contentFrom;
	const pos = main.head - offset;
	// An unclosed inline preview ends at the caret. Its next character can still be a closer.
	const adjacent = math.closed ? math.content.slice(Math.max(0, pos - 1), pos + 1)
		: state.sliceDoc(main.head - 1, main.head + 1);
	if (!touchesDelimiter(math.content, pos, adjacent)) return Decoration.none;
	const { pairs } = structureAt(state, math);
	const pair = pairs.get(pos) ?? pairs.get(pos - 1);
	if (!pair) return Decoration.none;

	return Decoration.set([pair.open, pair.close].map(end => mark.range(offset + end.from, offset + end.to)));
});
