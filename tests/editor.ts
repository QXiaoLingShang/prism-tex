import { EditorState, type TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { DEFAULT_SETTINGS } from "../src/settings.ts";
import { applySnippetToView, createTabStopExtension } from "../src/editor/tabStops.ts";

// Use CodeMirror's real state, effects and position mapping without a DOM.
export function editor(doc = "", head = doc.length, suggesting = false, settings = DEFAULT_SETTINGS) {
	const view = {
		state: EditorState.create({
			doc,
			selection: { anchor: head },
			extensions: createTabStopExtension(() => settings, () => suggesting),
		}),
		dispatch(spec: TransactionSpec) {
			this.state = this.state.update(spec).state;
		},
	} as unknown as EditorView;
	return {
		view,
		insert(template: string, replaceLength = 0) {
			const { from, to } = view.state.selection.main;
			applySnippetToView(view, from - replaceLength, to, template, true);
		},
		type(text: string) {
			view.dispatch(view.state.replaceSelection(text));
		},
		text() {
			const { head } = view.state.selection.main;
			return view.state.sliceDoc(0, head) + "|" + view.state.sliceDoc(head);
		},
	};
}
