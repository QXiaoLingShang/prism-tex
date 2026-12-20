import type { Extension, TransactionSpec } from "@codemirror/state";
import { hiddenFormula } from "../editor/popups";
import { pairHighlight } from "../features/highlighting/pairHighlight";
import { structureDiagnostics } from "../features/diagnostics/structureDiagnostics";
import { inlinePreviewStateField } from "../features/preview/previewState";
import type { MathRenderer } from "../ui/mathRenderer";
import { popupLayout } from "../features/popupLayout";
import { completionField, suggestConfigFacet, isMenuOpen, type CompletionConfig } from "../features/completion/completionState";
import { createTabStopExtension } from "../features/navigation/navigation";
import { tabKeys } from "../features/keyDispatch";
import { composition } from "../editor/composition";
import { typedFrom } from "../editor/editing";
import { mathIndex } from "../editor/mathIndex";
import { editorConfig, settingsChanged, type EditorConfig } from "../editor/config";
import { completionKeys } from "../features/completion/completionActions";
import { ghostText } from "../features/completion/ghostText";

/** Keep the production and state-test extension order and key precedence identical. */
export function createEditorExtensions(config: EditorConfig & CompletionConfig & { renderer: MathRenderer }): Extension {
	return [
		editorConfig.of(config),
		mathIndex,
		tabKeys,
		hiddenFormula,
		composition,
		typedFrom,
		inlinePreviewStateField,
		suggestConfigFacet.of(config),
		completionField,
		ghostText,
		popupLayout(config.renderer),
		completionKeys(),
		pairHighlight,
		structureDiagnostics,
		createTabStopExtension(view => isMenuOpen(view.state)),
	];
}

export function refreshEditorSettings(): TransactionSpec {
	return { effects: settingsChanged.of(null) };
}
