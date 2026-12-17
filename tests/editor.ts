import { parseSnippetTemplate } from "../src/math/snippetParser.ts";
import { EditorState, type Extension, type TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { DEFAULT_SETTINGS } from "../src/settings/settings.ts";
import { applySnippetToView } from "../src/editor/navigation/tabStops.ts";
import { createTabStopExtension } from "../src/editor/navigation/navigationKeys.ts";

// Real state, effects, keymaps and position mapping, with no DOM.
export function testView(doc: string, head: number, extensions: Extension): EditorView {
	const view = {
		state: EditorState.create({ doc, selection: { anchor: head }, extensions }),
		dispatch(spec: TransactionSpec) {
			this.state = this.state.update(spec).state;
		},
		focus() {},
		composing: false,
		hasFocus: true,
	};
	return view as unknown as EditorView;
}

export function editor(doc = "", head = doc.length, suggesting = false, settings = DEFAULT_SETTINGS) {
	const view = testView(doc, head, createTabStopExtension(() => settings, () => suggesting));
	return {
		view,
		insert(template: string, replaceLength = 0) {
			const { from, to } = view.state.selection.main;
			applySnippetToView(view, from - replaceLength, to, parseSnippetTemplate(template), true);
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
