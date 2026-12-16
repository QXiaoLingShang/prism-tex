import { Facet, StateEffect, StateField, type EditorState, type Transaction } from "@codemirror/state";
import type { MathContext } from "../../math/mathParser";
import type { PrismTexSettings, ResolvedLocale } from "../../settings/settings";
import { mathAt } from "../mathIndex";

export const refreshPreviewEffect = StateEffect.define<null>();

export interface PreviewEnvConfig {
	getSettings: () => PrismTexSettings;
	getLocale: () => ResolvedLocale;
}

export const previewConfigFacet = Facet.define<PreviewEnvConfig, PreviewEnvConfig>({
	combine: (values) => values[values.length - 1]!,
});

function computeActiveMathContext(state: EditorState): MathContext | null {
	const settings = state.facet(previewConfigFacet).getSettings();
	if (!settings.enableInlinePreview || state.selection.ranges.length !== 1) {
		return null;
	}

	const { from, to } = state.selection.main;
	const mathCtx = mathAt(state, to);
	if (!mathCtx || from < mathCtx.contentFrom || to > mathCtx.contentTo) {
		return null;
	}
	if (mathCtx.type === "display" && !settings.previewBlockMath) {
		return null;
	}
	if (!mathCtx.closed && !settings.previewUnclosedMath) {
		return null;
	}
	if (mathCtx.content.trim().length === 0) {
		return null;
	}
	return mathCtx;
}

export const inlinePreviewStateField = StateField.define<MathContext | null>({
	create: computeActiveMathContext,
	update(prev, tr: Transaction) {
		// Preview follows the formula, independently of completion and snippet sessions.
		if (tr.docChanged || tr.effects.some(e => e.is(refreshPreviewEffect))) {
			return computeActiveMathContext(tr.state);
		}
		if (!tr.selection) {
			return prev;
		}
		const { main, ranges } = tr.selection;
		if (prev?.closed && ranges.length === 1 && main.from >= prev.contentFrom && main.to <= prev.contentTo) {
			return prev;
		}
		return computeActiveMathContext(tr.state);
	},
});
