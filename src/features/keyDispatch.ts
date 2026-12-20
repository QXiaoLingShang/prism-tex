import { Prec } from "@codemirror/state";
import { keymap, type EditorView } from "@codemirror/view";
import { composing } from "../editor/composition";
import { editorConfig } from "../editor/config";
import { acceptSuggestEntry, expandQuickInput } from "./completion/completionActions";
import { isMenuOpen } from "./completion/completionState";
import { mathAt } from "../editor/mathIndex";
import { gridAtCaret, gridKey } from "./navigation/gridNavigation";
import { jumpToNextTabStop, jumpToPrevTabStop } from "./navigation/tabStops";
import { navigationKind } from "./navigation/tabStopState";

/** Resolve a single owner before moving the caret. Never fall through an open menu. */
function handleTab(view: EditorView, direction: "next" | "prev"): boolean {
	const { state } = view;
	if (view.composing || state.field(composing, false) || !view.hasFocus || state.selection.ranges.length !== 1) return false;
	const settings = state.facet(editorConfig).getSettings();
	const forward = direction === "next";
	if (isMenuOpen(state)) {
		return forward && settings.tabToAccept && acceptSuggestEntry(view);
	}

	const { head, empty } = state.selection.main;
	if (!mathAt(state, head)) return false;
	const kind = settings.enableTabStops && navigationKind(state);
	const snippet = kind === "snippet";
	const grid = kind === "grid" && empty && gridAtCaret(state, direction);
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
