import { StateEffect, type Transaction } from "@codemirror/state";

export const endEditingEffect = StateEffect.define<null>();

/** A document update in another part of the note isn't input at this caret. */
export function editedAtCaret(tr: Transaction): boolean {
	const { main, ranges } = tr.newSelection;
	if (!tr.docChanged || !main.empty || ranges.length !== 1 ||
		tr.isUserEvent("undo") || tr.isUserEvent("redo") ||
		tr.isUserEvent("input.complete") || tr.isUserEvent("input.drop") || tr.isUserEvent("input.paste")) {
		return false;
	}
	let edited = false;
	tr.changes.iterChangedRanges((_from, _to, start, end) => {
		if (start <= main.head && main.head <= end) {
			edited = true;
		}
	});
	return edited;
}

export function movedSelection(tr: Transaction): boolean {
	return !!tr.selection && (tr.isUserEvent("select") || !tr.selection.eq(tr.startState.selection));
}
