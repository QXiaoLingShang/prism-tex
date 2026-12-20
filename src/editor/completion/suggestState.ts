import { prepareCompletion } from "../../catalog/completionPlan";
import type { LatexEntry } from "../../catalog/types";
import { Facet, StateEffect, StateField, type EditorState, type Transaction } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { LatexCatalog, RankedLatexEntry } from "../../catalog/latexCatalog";
import { matchCompletionTrigger, type CompletionTriggerMatch } from "../../math/completionRules";
import type { MathContext } from "../../math/mathParser";
import { environmentToClose } from "../../math/mathStructure";
import type { PrismTexSettings } from "../../settings/schema";
import type { ResolvedLocale } from "../../i18n/locales";
import { editedAtCaret, endEditingEffect, movedSelection, typedFrom } from "../editing";
import { popupsHidden, setHiddenFormula } from "../popups";
import { formulaText, manualMathAt, mathAt, structureAt } from "../mathIndex";

export interface SuggestEnvConfig {
	getSettings: () => PrismTexSettings;
	getLocale: () => ResolvedLocale;
	catalog: LatexCatalog;
	bindDetailShortcut?: (view: EditorView) => (() => void) | undefined;
}

export const suggestConfigFacet = Facet.define<SuggestEnvConfig, SuggestEnvConfig>({
	combine: (values) => values[values.length - 1]!,
});

export const manualTriggerSuggestEffect = StateEffect.define<null>();
export const refreshSuggestEffect = StateEffect.define<null>();
export const dismissSuggestEffect = StateEffect.define<number>();
export const selectIndexEffect = StateEffect.define<number>();
export const toggleDetailEffect = StateEffect.define<null>();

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

interface SuggestPreferences {
	detailOverride: boolean | null;
	dismissedCursor: number | null;
}

export type SuggestState = SuggestPreferences & (
	| { open: false; items: []; selectedIndex: 0 }
	| {
		open: true;
		math: MathContext;
		catalogRevision: number;
		manual: boolean;
		trigger: CompletionTriggerMatch;
		items: RankedLatexEntry[];
		selectedIndex: number;
	}
);

function closedSuggest(detailOverride: boolean | null, dismissedCursor: number | null = null): SuggestState {
	return { open: false, items: [], selectedIndex: 0, detailOverride, dismissedCursor };
}

function closingSuggestion(
	state: EditorState, math: MathContext, match: CompletionTriggerMatch,
): RankedLatexEntry[] {
	const name = environmentToClose(structureAt(state, math), match.replaceFrom);
	if (!name || !name.startsWith(match.query)) return [];
	const label = "\\end{" + name + "}";
	return [{
		entry: {
			id: "end-" + name, label, insert: label, category: "environment", mode: "env",
			description: "\\begin{" + name + "}", preview: "", preserveArguments: false,
		},
		matchIndices: [], score: 0,
	}];
}

function computeSuggestState(
	state: EditorState,
	prev: SuggestState,
	manual: boolean,
): SuggestState {
	const cfg = state.facet(suggestConfigFacet);
	const settings = cfg.getSettings();
	if (popupsHidden(state) || (!settings.enableAutocomplete && !manual)) {
		return closedSuggest(prev.detailOverride);
	}

	const sel = state.selection.main;
	if (!sel.empty || state.selection.ranges.length !== 1) {
		return closedSuggest(prev.detailOverride);
	}

	const head = sel.head;
	if (!manual && prev.dismissedCursor === head) {
		return closedSuggest(prev.detailOverride, prev.dismissedCursor);
	}

	const mathCtx = manual ? manualMathAt(state, head) : mathAt(state, head);
	if (!mathCtx) return closedSuggest(prev.detailOverride);

	const source = formulaText(state, mathCtx);
	const start = mathCtx.contentFrom;
	const acceptsName = cfg.catalog.acceptsName(mathCtx.type === "inline");
	const match = matchCompletionTrigger(source, head - start, {
		backslashOnly: settings.triggerOnBackslashOnly, manual,
		// An explicit search can start with one letter without turning variables into shortcuts.
		acceptName: manual
			? (name, bare) => (bare && /^[a-zA-Z]$/.test(name)) || acceptsName(name, bare)
			: acceptsName,
	});
	if (!match) return closedSuggest(prev.detailOverride);
	const trigger = { ...match, replaceFrom: start + match.replaceFrom, replaceTo: start + match.replaceTo };

	// Manual invocation also matches an empty caret. Never carry that fallback past a separator.
	if (manual && prev.open && prev.manual && trigger.replaceFrom !== prev.trigger.replaceFrom) {
		return closedSuggest(prev.detailOverride);
	}

	if (!manual && trigger.mode === "bare") {
		const from = state.field(typedFrom);
		if (from === null || trigger.replaceFrom < from) return closedSuggest(prev.detailOverride);
	}

	const items = match.closing ? closingSuggestion(state, mathCtx, match) : cfg.catalog.searchWithMatches(
		trigger.mode,
		trigger.query,
		settings.maxSuggestions,
		mathCtx.type === "inline",
	);
	if (items.length === 0) {
		return closedSuggest(prev.detailOverride);
	}

	const sameQuery = prev.open && prev.trigger.mode === trigger.mode &&
		prev.trigger.query === trigger.query && prev.trigger.replaceFrom === trigger.replaceFrom;
	const prevSelectedId = sameQuery ? prev.items[prev.selectedIndex]?.entry.id : undefined;
	const preservedIndex = prevSelectedId
		? items.findIndex((it) => it.entry.id === prevSelectedId)
		: -1;
	const selectedIndex =
		preservedIndex >= 0
			? preservedIndex
			: cfg.catalog.pickPreselectedIndex(items, trigger.mode, trigger.query);

	return {
		open: true,
		math: mathCtx,
		catalogRevision: cfg.catalog.revision,
		manual,
		trigger,
		items,
		selectedIndex,
		detailOverride: prev.detailOverride,
		dismissedCursor: null,
	};
}

export const vscodeSuggestField = StateField.define<SuggestState>({
	create: () => closedSuggest(null),
	update(prev, tr: Transaction): SuggestState {
		let next = prev;
		let manualTrigger = false;
		let forceRecompute = false;

		for (const effect of tr.effects) {
			if (effect.is(manualTriggerSuggestEffect)) {
				manualTrigger = true;
			} else if (effect.is(refreshSuggestEffect)) {
				forceRecompute = true;
			} else if (effect.is(dismissSuggestEffect)) {
				return closedSuggest(prev.detailOverride, effect.value);
			} else if (effect.is(endEditingEffect)) {
				return closedSuggest(prev.detailOverride);
			} else if (effect.is(toggleDetailEffect)) {
				const cfg = tr.state.facet(suggestConfigFacet);
				const current = prev.detailOverride ?? cfg.getSettings().showDetailPanel;
				next = { ...next, detailOverride: !current };
			} else if (effect.is(selectIndexEffect)) {
				if (next.open) {
					const clamped =
						((effect.value % next.items.length) + next.items.length) %
						next.items.length;
					next = { ...next, selectedIndex: clamped };
				}
			}
		}

		if (manualTrigger) {
			return computeSuggestState(tr.state, next, true);
		}
		if (tr.docChanged) {
			// Deleting back into an existing command may refine an open menu,
			// but should not start a new completion.
			if (!editedAtCaret(tr) || (tr.isUserEvent("delete") && !next.open)) {
				return closedSuggest(next.detailOverride);
			}
			return computeSuggestState(tr.state, { ...next, dismissedCursor: null }, next.open && next.manual);
		}
		if (movedSelection(tr)) {
			return closedSuggest(next.detailOverride);
		}
		if (forceRecompute) {
			// Closed menus also drive the exact-match cue after catalog changes.
			return next.open
				? computeSuggestState(tr.state, next, next.manual)
				: closedSuggest(next.detailOverride, next.dismissedCursor);
		}
		if (!next.open && tr.effects.some(e => e.is(setHiddenFormula) && e.value === null) &&
			tr.state.field(typedFrom) !== null) {
			return computeSuggestState(tr.state, next, false);
		}
		return next;
	},
});

/** A hidden menu keeps its selection but owns no editor keys. */
export function visibleMenu(state: EditorState) {
	const menu = state.field(vscodeSuggestField, false);
	return menu?.open && !popupsHidden(state) && !state.field(composing, false) ? menu : null;
}

export function isVscodeSuggestOpen(state: EditorState): boolean {
	return visibleMenu(state) !== null;
}

/** Only the presentation layer suppresses duplicate previews. */
export function detailCoversFormula(state: EditorState, math: MathContext): boolean {
	const menu = visibleMenu(state);
	if (!menu) return false;
	const visible = menu.detailOverride ?? state.facet(suggestConfigFacet).getSettings().showDetailPanel;
	return visible && menu.math.from === math.from &&
		!state.sliceDoc(math.contentFrom, menu.trigger.replaceFrom).trim() &&
		!state.sliceDoc(menu.trigger.replaceTo, math.contentTo).trim();
}

/** The sole adapter between document coordinates and template planning. */
export function planAt(
	state: EditorState, entry: LatexEntry, math: MathContext, trigger: CompletionTriggerMatch,
) {
	const end = trigger.replaceTo;
	const lineEnd = state.doc.lineAt(end).to;
	const suffix = state.sliceDoc(end, math.closed ? Math.min(math.contentTo, lineEnd) : lineEnd);
	return prepareCompletion(entry, math.type === "inline", suffix);
}
