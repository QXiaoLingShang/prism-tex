import { Prec, type Extension } from "@codemirror/state";
import { keymap, type EditorView } from "@codemirror/view";
import { matrixAction, matrixChord } from "../../settings/matrixShortcuts";
import type { PrismTexSettings } from "../../settings/settings";
import { mathIndex } from "../mathIndex";
import { gridKey } from "./gridNavigation";
import { clearTabStops, jumpToNextTabStop, jumpToPrevTabStop } from "./tabStops";
import { markersVisible, suggestOpenCheckFacet, tabStopSettingsGetterFacet, tabStopsField } from "./tabStopState";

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
				{ key: "Tab", run: (view) => gridKey(view, "next") || jumpToNextTabStop(view) },
				{ key: "Shift-Tab", run: (view) => gridKey(view, "prev") || jumpToPrevTabStop(view) },
				{
					any: (view, event) => {
						if (event.isComposing || event.getModifierState?.("AltGraph")) return false;
						const chord = matrixChord(event);
						if (!chord || (chord === "Enter" && isSuggestOpen(view))) return false;
						const action = matrixAction(getSettings(), chord);
						if (!action) return false;
						return gridKey(view, action);
					},
				},
				{ key: "Escape", run: view => !view.composing && clearTabStops(view) },
			]),
		),
	];
}
