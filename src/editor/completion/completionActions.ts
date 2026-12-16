import { Prec, type Extension } from "@codemirror/state";
import { keymap, type EditorView } from "@codemirror/view";
import type { LatexEntry } from "../../catalog/types";
import { completionTemplate, matchBareToken, type CompletionTriggerMatch } from "../../math/completionRules";
import type { MathContext } from "../../math/mathParser";
import { formulaText, mathAt } from "../mathIndex";
import {
	dismissSuggestEffect, isVscodeSuggestOpen, manualTriggerSuggestEffect, selectIndexEffect,
	suggestConfigFacet, toggleDetailEffect, vscodeSuggestField,
} from "./suggestState";
import { applySnippetToView } from "../navigation/tabStops";

function insertCompletion(
	view: EditorView, entry: LatexEntry, math: MathContext, trigger: CompletionTriggerMatch,
): void {
	const { state } = view;
	const { replaceFrom: from, replaceTo: to } = trigger;
	const suffix = state.sliceDoc(to, state.doc.lineAt(to).to);
	const template = completionTemplate(entry, math.type === "inline", suffix);
	if (template === state.sliceDoc(from, to)) {
		view.dispatch({ selection: { anchor: to }, effects: dismissSuggestEffect.of(to) });
		return;
	}
	const settings = state.facet(suggestConfigFacet).getSettings();
	applySnippetToView(view, from, to, template, settings.enableTabStops);
}

export function acceptSuggestEntry(view: EditorView, index?: number): boolean {
	const menu = view.state.field(vscodeSuggestField, false);
	if (!menu?.open) return false;
	const ranked = menu.items[index ?? menu.selectedIndex];
	if (!ranked) return false;

	const { catalog } = view.state.facet(suggestConfigFacet);
	catalog.recordUsage(ranked.entry.id, menu.trigger.mode, menu.trigger.query);
	insertCompletion(view, ranked.entry, menu.math, menu.trigger);
	view.focus();
	return true;
}

function expandQuickInput(view: EditorView): boolean {
	const { state } = view;
	const cfg = state.facet(suggestConfigFacet);
	const settings = cfg.getSettings();
	const { head, empty } = state.selection.main;
	if (!settings.enableQuickInput || !empty || state.selection.ranges.length !== 1 ||
		state.field(vscodeSuggestField).dismissedCursor === head) {
		return false;
	}
	const math = mathAt(state, head);
	if (!math) return false;
	const offset = math.contentFrom;
	const token = matchBareToken(formulaText(state, math), head - offset);
	if (!token) return false;
	const entry = cfg.catalog.quickEntry(token.query);
	if (!entry) return false;
	insertCompletion(view, entry, math, { ...token, replaceFrom: offset + token.replaceFrom, replaceTo: head });
	return true;
}

function moveSuggestSelection(view: EditorView, delta: number): boolean {
	const state = view.state.field(vscodeSuggestField, false);
	if (view.composing || !state?.open) {
		return false;
	}
	view.dispatch({ effects: selectIndexEffect.of(state.selectedIndex + delta) });
	return true;
}

function setSuggestSelectionEdge(view: EditorView, toEnd: boolean): boolean {
	const state = view.state.field(vscodeSuggestField, false);
	if (view.composing || !state?.open) {
		return false;
	}
	view.dispatch({
		effects: selectIndexEffect.of(toEnd ? state.items.length - 1 : 0),
	});
	return true;
}

export function triggerSuggestOnView(view: EditorView): boolean {
	if (view.composing) return false;
	if (isVscodeSuggestOpen(view.state)) {
		view.dispatch({ effects: toggleDetailEffect.of(null) });
		return true;
	}
	view.dispatch({ effects: manualTriggerSuggestEffect.of(null) });
	return true;
}

export function completionKeys(): Extension {
	return Prec.highest(keymap.of([
		{
			key: "ArrowDown",
			run: (view) => moveSuggestSelection(view, 1),
		},
		{
			key: "ArrowUp",
			run: (view) => moveSuggestSelection(view, -1),
		},
		{
			key: "PageDown",
			run: (view) => moveSuggestSelection(view, 8),
		},
		{
			key: "PageUp",
			run: (view) => moveSuggestSelection(view, -8),
		},
		{
			key: "Home",
			run: (view) => setSuggestSelectionEdge(view, false),
		},
		{
			key: "End",
			run: (view) => setSuggestSelectionEdge(view, true),
		},
		{
			key: "Tab",
			run: (view) => {
				const cfg = view.state.facet(suggestConfigFacet);
				if (view.composing) {
					return false;
				}
				return isVscodeSuggestOpen(view.state)
					? cfg.getSettings().tabToAccept && acceptSuggestEntry(view)
					: expandQuickInput(view);
			},
		},
		{
			key: "Enter",
			run: (view) => {
				const { enterToAccept } = view.state.facet(suggestConfigFacet).getSettings();
				return !view.composing && enterToAccept && acceptSuggestEntry(view);
			},
		},
		{
			key: "Escape",
			run: (view) => {
				if (view.composing || !isVscodeSuggestOpen(view.state)) {
					return false;
				}
				view.dispatch({
					effects: dismissSuggestEffect.of(view.state.selection.main.head),
				});
				return true;
			},
		},
		{
			key: "Ctrl-Space",
			run: (view) => {
				if (!mathAt(view.state, view.state.selection.main.head)) {
					return false;
				}
				return triggerSuggestOnView(view);
			},
		},
		{
			key: "Mod-i",
			run: (view) => {
				if (view.composing || !isVscodeSuggestOpen(view.state)) {
					return false;
				}
				view.dispatch({ effects: toggleDetailEffect.of(null) });
				return true;
			},
		},
	]));
}
