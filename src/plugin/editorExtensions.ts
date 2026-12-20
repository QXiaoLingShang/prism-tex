import type { Extension, TransactionSpec } from "@codemirror/state";
import { hiddenFormula } from "../editor/popups";
import { pairHighlight } from "../features/highlighting/pairHighlight";
import { structureDiagnostics } from "../features/diagnostics/structureDiagnostics";
import { createInlineMathPreviewExtension } from "../features/preview/inlineMathPreview";
import { isMenuOpen, type CompletionConfig } from "../features/completion/completionState";
import { createTabStopExtension } from "../features/navigation/navigation";
import { tabKeys } from "../features/keyDispatch";
import { composition } from "../editor/composition";
import { typedFrom } from "../editor/editing";
import { mathIndex } from "../editor/mathIndex";
import { editorConfig, settingsChanged, type EditorConfig } from "../editor/config";
import { createCompletionExtension } from "../features/completion/suggestion/suggestView";

/** Keep the production and state-test extension order and key precedence identical. */
export function createEditorExtensions(config: EditorConfig & CompletionConfig): Extension {
	return [
		editorConfig.of(config),
		mathIndex,
		tabKeys,
		hiddenFormula,
		composition,
		typedFrom,
		createInlineMathPreviewExtension(),
		createCompletionExtension(config),
		pairHighlight,
		structureDiagnostics,
		createTabStopExtension(view => isMenuOpen(view.state)),
	];
}

export function refreshEditorSettings(): TransactionSpec {
	return { effects: settingsChanged.of(null) };
}
