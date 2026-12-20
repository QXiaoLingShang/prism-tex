import { Prec, type Extension } from "@codemirror/state";
import { keymap, type EditorView } from "@codemirror/view";
import { composing } from "../../editor/composition";
import { endEditingEffect, typedFrom } from "../../editor/editing";
import { markersVisible, suggestOpenCheckFacet, tabStopsField } from "./tabStopState";

export function createTabStopExtension(
	isSuggestOpen: (view: EditorView) => boolean,
): Extension {
	return [
		markersVisible,
		tabStopsField,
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
