import { Decoration, EditorView } from "@codemirror/view";
import { composing } from "./completion/suggestState";
import { mathAt, structureAt } from "./mathIndex";

const mark = Decoration.mark({ class: "prismtex-matching-pair" });

export const pairHighlight = EditorView.decorations.compute(["doc", "selection", composing], state => {
	const { main, ranges } = state.selection;
	if (!main.empty || ranges.length !== 1 || state.field(composing)) return Decoration.none;

	const math = mathAt(state, main.head);
	if (!math) return Decoration.none;
	const offset = math.contentFrom;
	const pos = main.head - offset;
	const { pairs } = structureAt(state, math);
	const pair = pairs.get(pos) ?? pairs.get(pos - 1);
	if (!pair) return Decoration.none;

	return Decoration.set([pair.open, pair.close].map(end => mark.range(offset + end.from, offset + end.to)));
});
