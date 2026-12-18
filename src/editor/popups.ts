import { MapMode, StateEffect, StateField, type EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { mathAt } from "./mathIndex";

export const setHiddenFormula = StateEffect.define<number | null>();

function formulaStart(state: EditorState): number | null {
	const { main, ranges } = state.selection;
	if (ranges.length !== 1) return null;
	const math = mathAt(state, main.to);
	return math && main.from >= math.contentFrom ? math.from : null;
}

// Scope a temporary toggle to this editor and this formula, including edits
// before its opening delimiter. A replaced opener starts a new formula.
export const hiddenFormula = StateField.define<number | null>({
	create: () => null,
	update(previous, tr) {
		for (const effect of tr.effects) {
			if (effect.is(setHiddenFormula)) return effect.value;
		}
		if (previous === null || (!tr.docChanged && !tr.selection)) return previous;
		const start = tr.changes.mapPos(previous, 1, MapMode.TrackAfter);
		return start !== null && formulaStart(tr.state) === start ? start : null;
	},
});

export function popupsHidden(state: EditorState): boolean {
	return state.field(hiddenFormula, false) != null;
}

export function togglePopups(view: EditorView, checking = false): boolean {
	if (view.composing || view.state.field(hiddenFormula, false) === undefined) return false;
	const start = formulaStart(view.state);
	if (start === null) return false;
	if (!checking) {
		view.dispatch({ effects: setHiddenFormula.of(popupsHidden(view.state) ? null : start) });
	}
	return true;
}
