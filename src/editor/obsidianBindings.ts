import { MarkdownView, requireApiVersion, type Modifier, type Plugin, type Workspace } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { MATRIX_ACTIONS, MATRIX_KEYS } from "../settings/matrixShortcuts";
import type { PrismTexSettings } from "../settings/settings";
import { toggleSuggestDetail } from "./completion/completionActions";
import { gridKey } from "./navigation/gridNavigation";

export function getEditorView(view: MarkdownView): EditorView | undefined {
	// @ts-expect-error -- Obsidian exposes CodeMirror 6 EditorView on `editor.cm`.
	const cm: unknown = view.editor.cm;
	if (cm && typeof cm === "object" && "dispatch" in cm && "state" in cm) {
		return cm as EditorView;
	}
	return undefined;
}

/** Rebind modified matrix shortcuts whenever the active Markdown view changes. */
export function registerMatrixBindings(plugin: Plugin, settings: PrismTexSettings): () => void {
	// Modified shortcuts such as Ctrl+Enter can reach Obsidian before CodeMirror.
	const unbind: (() => void)[] = [];
	const clearBindings = () => unbind.splice(0).forEach(remove => remove());
	const bindMatrixKeys = () => {
		clearBindings();
		const view = plugin.app.workspace.getActiveViewOfType(MarkdownView);
		const scope = requireApiVersion("1.5.7") ? view?.scope : null;
		if (!view || !scope || !settings.enableMatrixShortcuts) return;
		for (const name of MATRIX_KEYS) {
			const chord = settings[name];
			const parts = chord.split("+");
			const key = parts.pop();
			if (!key || !parts.length) continue;
			const handler = scope.register(parts as Modifier[], key, (event) => {
				const cm = getEditorView(view);
				if (cm && !event.isComposing && !event.getModifierState("AltGraph") &&
					event.composedPath().includes(cm.contentDOM) && gridKey(cm, MATRIX_ACTIONS[name])) {
					return false;
				}
				return undefined;
			});
			unbind.push(() => scope.unregister(handler));
		}
	};
	plugin.registerEvent(plugin.app.workspace.on("active-leaf-change", bindMatrixKeys));
	plugin.register(clearBindings);
	plugin.app.workspace.onLayoutReady(bindMatrixKeys);
	return bindMatrixKeys;
}

/** A permanent binding masks Obsidian's italic command even when it returns undefined. */
export function bindDetailShortcut(workspace: Workspace, editor: EditorView): (() => void) | undefined {
	const view = workspace.getActiveViewOfType(MarkdownView);
	if (!view || getEditorView(view) !== editor) return;
	const scope = requireApiVersion("1.5.7") ? view.scope : null;
	if (!scope) return;

	const handler = scope.register(["Mod"], "i", event => {
		if (event.isComposing || event.getModifierState("AltGraph") ||
			!event.composedPath().includes(editor.contentDOM)) return undefined;
		return toggleSuggestDetail(editor) ? false : undefined;
	});
	return () => scope.unregister(handler);
}
