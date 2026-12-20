import { Facet, MapMode, StateEffect, StateField, type EditorState, type Transaction } from "@codemirror/state";
import type { MathContext } from "../../math/mathParser";
import type { PrismTexSettings } from "../../settings/schema";
import type { ResolvedLocale } from "../../i18n/locales";
import { insertionEndEffect } from "../editing";
import { maskQuotes, mathAt, quotePrefix } from "../mathIndex";

export const refreshPreviewEffect = StateEffect.define<null>();

export interface PreviewEnvConfig {
	getSettings: () => PrismTexSettings;
	getLocale: () => ResolvedLocale;
}

export const previewConfigFacet = Facet.define<PreviewEnvConfig, PreviewEnvConfig>({
	combine: (values) => values[values.length - 1]!,
});

type PreviewContext = MathContext & { insertionEnd?: number };

// Only extend an open formula over text we inserted. A nested completion
// must preserve the outer suffix, without including prose after it.
function includeInsertedSuffix(
	math: MathContext, previous: PreviewContext | null, tr: Transaction,
): PreviewContext {
	let end = 0;
	if (previous?.insertionEnd && previous.type === math.type &&
		tr.changes.mapPos(previous.from, 1, MapMode.TrackAfter) === math.from) {
		end = tr.changes.mapPos(previous.insertionEnd, -1, MapMode.TrackBefore) ?? 0;
	}
	for (const effect of tr.effects) {
		if (effect.is(insertionEndEffect)) end = Math.max(end, effect.value);
	}
	if (end < math.contentTo || (math.type === "inline" && end > tr.newDoc.lineAt(math.from).to)) return math;
	return {
		...math, insertionEnd: end, contentTo: end, to: Math.max(math.to, end),
		content: maskQuotes(tr.state.sliceDoc(math.contentFrom, end), quotePrefix(tr.state, math)),
	};
}

function computeActiveMathContext(
	state: EditorState, previous: PreviewContext | null = null, tr?: Transaction,
): PreviewContext | null {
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
	const preview = !mathCtx.closed && tr ? includeInsertedSuffix(mathCtx, previous, tr) : mathCtx;
	return preview.content.trim() ? preview : null;
}

export const inlinePreviewStateField = StateField.define<PreviewContext | null>({
	create: computeActiveMathContext,
	update(prev, tr: Transaction) {
		// Preview follows the formula, independently of completion and snippet sessions.
		if (tr.docChanged || tr.effects.some(e => e.is(refreshPreviewEffect))) {
			return computeActiveMathContext(tr.state, prev, tr);
		}
		if (!tr.selection) {
			return prev;
		}
		const { main, ranges } = tr.selection;
		if (prev?.closed && ranges.length === 1 && main.from >= prev.contentFrom && main.to <= prev.contentTo) {
			return prev;
		}
		return computeActiveMathContext(tr.state, prev, tr);
	},
});
