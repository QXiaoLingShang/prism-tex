import { StateEffect, StateField } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { endEditingEffect } from "./editing";

// Keep filtering the active query, but let the IME own the candidate UI until commit.
export const setComposing = StateEffect.define<boolean>();
export const composing = StateField.define<boolean>({
	create: () => false,
	update(value, tr) {
		for (const effect of tr.effects) {
			if (effect.is(setComposing)) return effect.value;
			if (effect.is(endEditingEffect)) return false;
		}
		return value;
	},
});

export const composition = [
	composing,
	EditorView.focusChangeEffect?.of((_state, focused) => focused ? null : endEditingEffect.of(null)) ?? [],
	EditorView.domEventHandlers({
		compositionstart: (_event, view) => view.dispatch({ effects: setComposing.of(true) }),
		compositionend: (_event, view) => view.dispatch({ effects: setComposing.of(false) }),
	}),
	// CodeMirror can keep the composing DOM node alive after its decoration is removed.
	EditorView.editorAttributes.from(composing, active => ({ class: active ? "prismtex-composing" : "" })),
];
