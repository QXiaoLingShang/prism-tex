import { MathRenderer } from "../../src/ui/mathRenderer.ts";
import { getMessages } from "../fixtures/locales.ts";
import assert from "node:assert/strict";
import { EditorState, type Extension, type TransactionSpec } from "@codemirror/state";
import { LatexCatalog } from "../../src/catalog/latexCatalog.ts";
import { DEFAULT_SETTINGS } from "../../src/settings/schema.ts";
import { inlinePreviewStateField } from "../../src/features/preview/previewState.ts";
import { createEditorExtensions } from "../../src/plugin/editorExtensions.ts";
import { completionField } from "../../src/features/completion/completionState.ts";
import { EditorView, keymap } from "@codemirror/view";
import { parseSnippetTemplate } from "../../src/math/snippetParser.ts";
import { applySnippetToView } from "../../src/features/navigation/tabStops.ts";
import { editorConfig } from "../../src/editor/config.ts";
import { mathIndex } from "../../src/editor/mathIndex.ts";
import { createTabStopExtension } from "../../src/features/navigation/navigation.ts";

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
	// Provide only the state/dispatch surface used by state tests. DOM tests mount a real view.
	return view as EditorView;
}

export function editor(doc = "", head = doc.length, suggesting = false, settings = DEFAULT_SETTINGS) {
	const view = testView(doc, head, [
		mathIndex, editorConfig.of({ getSettings: () => settings, getMessages: () => getMessages("en") }),
		createTabStopExtension(() => suggesting),
	]);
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

export function editing(doc = "$ $", head = 1, catalog = new LatexCatalog()) {
	const settings = { ...DEFAULT_SETTINGS };
	const cfg = {
		getSettings: () => settings,
		getMessages: () => getMessages("en"),
		renderer: new MathRenderer(), catalog,
	};
	const view = testView(doc, head, [
		EditorState.allowMultipleSelections.of(true),
		createEditorExtensions(cfg),
	]);
	return {
		view, settings, catalog,
		type(text: string) {
			view.dispatch({ ...view.state.replaceSelection(text), userEvent: "input.type" });
		},
		check(menu: boolean, preview: boolean) {
			assert.equal(view.state.field(completionField).open, menu, "completion");
			assert.equal(!!view.state.field(inlinePreviewStateField), preview, "preview");
		},
	};
}

export function highlighted(view: EditorView): string[] {
	const spans: string[] = [];
	for (const set of view.state.facet(EditorView.decorations)) {
		if (typeof set === "function") continue;
		set.between(0, view.state.doc.length, (from, to, decoration) => {
			const spec: unknown = decoration.spec;
			if (spec && typeof spec === "object" && "class" in spec && spec.class === "prismtex-matching-pair") spans.push(view.state.sliceDoc(from, to));
		});
	}
	return spans;
}

export function tab(view: EditorView): boolean {
	return pressKey(view, "Tab");
}

export function pressKey(view: EditorView, key: string): boolean {
	return view.state.facet(keymap).flat().some(binding => binding.key === key && binding.run?.(view));
}

export function input(raw: string, doc = "$¦$") {
	const session = editing(doc.replace("¦", ""), doc.indexOf("¦"), new LatexCatalog(raw));
	const { view } = session;
	return {
		...session,
		tab: () => tab(view),
		text() {
			const { from, to } = view.state.selection.main;
			return view.state.sliceDoc(0, from) + "¦" + view.state.sliceDoc(to);
		},
	};
}
