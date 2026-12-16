import type { Extension, TransactionSpec } from "@codemirror/state";
import { createInlineMathPreviewExtension, refreshPreviewEffect } from "./preview/inlineMathPreview";
import { isVscodeSuggestOpen, refreshSuggestEffect, type SuggestEnvConfig } from "./completion/suggestState";
import { createTabStopExtension, refreshTabStopsEffect } from "./navigation/tabStops";
import { createVscodeSuggestExtension } from "./completion/suggestView";

/** Keep the production and state-test extension order and key precedence identical. */
export function createEditorExtensions(config: SuggestEnvConfig): Extension {
	return [
		createInlineMathPreviewExtension(config),
		createVscodeSuggestExtension(config),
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
