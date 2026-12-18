import { StateEffect, StateField, type Transaction } from "@codemirror/state";

/** Document position immediately after a PrismTeX insertion, even with navigation off. */
export const insertionEndEffect = StateEffect.define<number>();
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

/** The uninterrupted typed range ends at the caret. Never adopt text to its left. */
export const typedFrom = StateField.define<number | null>({
	create: () => null,
	update(previous, tr) {
		if (tr.effects.some(effect => effect.is(endEditingEffect))) return null;
		if (!tr.docChanged) return movedSelection(tr) ? null : previous;
		const before = tr.startState.selection;
		const after = tr.newSelection;
		if (before.ranges.length !== 1 || after.ranges.length !== 1 || !after.main.empty) return null;

		const typing = tr.isUserEvent("input.type");
		const correcting = tr.isUserEvent("delete.backward") && previous !== null;
		if (!typing && !correcting) return null;

		let start: number | null = null;
		let count = 0;
		tr.changes.iterChangedRanges((from, to, newFrom, newTo) => {
			count++;
			if (newTo !== after.main.head || to !== before.main.to) return;
			// Composition may replace the suffix of an earlier input transaction.
			if (previous !== null && from >= previous && newTo > previous) {
				start = previous;
			} else if (typing && from === before.main.from && newTo > newFrom) {
				start = newFrom;
			}
		});
		return count === 1 ? start : null;
	},
});
