import type { Extension, TransactionSpec } from "@codemirror/state";
import { hiddenFormula } from "./popups";
import { pairHighlight } from "./pairHighlight";
import { structureDiagnostics } from "./structureDiagnostics";
import { createInlineMathPreviewExtension } from "./preview/inlineMathPreview";
import { isVscodeSuggestOpen, refreshSuggestEffect, type SuggestEnvConfig } from "./completion/suggestState";
import { createTabStopExtension, tabKeys } from "./navigation/navigationKeys";
import { refreshTabStopsEffect } from "./navigation/tabStopState";
import { refreshPreviewEffect } from "./preview/previewState";
import { createVscodeSuggestExtension } from "./completion/suggestView";

/** Keep the production and state-test extension order and key precedence identical. */
export function createEditorExtensions(config: SuggestEnvConfig): Extension {
	return [
		tabKeys,
		hiddenFormula,
		createInlineMathPreviewExtension(config),
		createVscodeSuggestExtension(config),
		pairHighlight,
		structureDiagnostics,
		createTabStopExtension(config.getSettings, view => isVscodeSuggestOpen(view.state)),
	];
}

export function refreshEditorSettings(): TransactionSpec {
	return {
		effects: [
			refreshPreviewEffect.of(null),
			refreshSuggestEffect.of(null),
			refreshTabStopsEffect.of(null),
		],
	};
}
