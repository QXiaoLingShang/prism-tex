import { Prec, type Extension } from "@codemirror/state";
import { keymap, type EditorView } from "@codemirror/view";
import type { PrismTexSettings } from "../../settings/settings";
import { acceptSuggestEntry, expandQuickInput } from "../completion/completionActions";
import { composing, isVscodeSuggestOpen, suggestConfigFacet } from "../completion/suggestState";
import { endEditingEffect, typedFrom } from "../editing";
import { mathAt, mathIndex } from "../mathIndex";
import { gridAtCaret, gridKey } from "./gridNavigation";
import { jumpToNextTabStop, jumpToPrevTabStop } from "./tabStops";
import { markersVisible, suggestOpenCheckFacet, tabStopSettingsGetterFacet, tabStopsField } from "./tabStopState";

/** Resolve a single owner before moving the caret. Never fall through an open menu. */
function handleTab(view: EditorView, direction: "next" | "prev"): boolean {
	const { state } = view;
	if (view.composing || state.field(composing, false) || !view.hasFocus || state.selection.ranges.length !== 1) return false;
	const settings = state.facet(suggestConfigFacet).getSettings();
	const forward = direction === "next";
	if (isVscodeSuggestOpen(state)) {
		return forward && settings.tabToAccept && acceptSuggestEntry(view);
	}

	const { head, empty } = state.selection.main;
	if (!mathAt(state, head)) return false;
	const session = settings.enableTabStops && state.field(tabStopsField);
	const snippet = session && session.kind === "snippet";
	const grid = session && session.kind === "grid" && empty && gridAtCaret(state, direction);
	if (forward && empty && expandQuickInput(view)) return true;
	if (snippet) return forward ? jumpToNextTabStop(view) : jumpToPrevTabStop(view);
	return !!grid && gridKey(view, direction, { resolved: grid });
}

export const tabKeys = [
	Prec.highest(keymap.of([
		{ key: "Tab", run: view => handleTab(view, "next") },
		{ key: "Shift-Tab", run: view => handleTab(view, "prev") },
	])),
];

export function createTabStopExtension(
	getSettings: () => PrismTexSettings,
	isSuggestOpen: (view: EditorView) => boolean,
): Extension {
	return [
		mathIndex,
		markersVisible,
		tabStopsField,
		tabStopSettingsGetterFacet.of(getSettings),
		suggestOpenCheckFacet.of(isSuggestOpen),
		Prec.high(
			keymap.of([
				{
					key: "Escape",
					run: view => {
						if (view.composing || view.state.field(composing, false)) return false;
						if (view.state.field(tabStopsField) || view.state.field(typedFrom, false) != null) {
							view.dispatch({ effects: endEditingEffect.of(null) });
						}
						return false;
					},
				},
			]),
		),
	];
}
