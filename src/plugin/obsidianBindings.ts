import { MarkdownView, requireApiVersion, type Workspace } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { toggleSuggestDetail } from "../features/completion/completionActions";

export function getEditorView(view: MarkdownView): EditorView | undefined {
	// @ts-expect-error -- Obsidian exposes CodeMirror 6 EditorView on `editor.cm`.
	const cm: unknown = view.editor.cm;
	if (cm && typeof cm === "object" && "dispatch" in cm && "state" in cm) {
		return cm as EditorView;
	}
	return undefined;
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
