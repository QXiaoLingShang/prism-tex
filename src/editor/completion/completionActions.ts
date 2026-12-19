import { Prec, Text, type EditorState, type Extension } from "@codemirror/state";
import { keymap, type EditorView } from "@codemirror/view";
import type { LatexEntry } from "../../catalog/types";
import { matchBareToken, type CompletionTriggerMatch } from "../../math/completionRules";
import type { ParsedSnippet } from "../../math/snippetParser";
import { gridAtCaret } from "../navigation/gridNavigation";
import { tabStopsField } from "../navigation/tabStopState";
import { setHiddenFormula } from "../popups";
import { typedFrom } from "../editing";
import { formulaText, manualMathAt, mathAt, quotePrefix } from "../mathIndex";
import {
	dismissSuggestEffect, isVscodeSuggestOpen, manualTriggerSuggestEffect, planAt, selectIndexEffect,
	suggestConfigFacet, toggleDetailEffect, visibleMenu, vscodeSuggestField,
} from "./suggestState";
import { applySnippetToView } from "../navigation/tabStops";

function changesInput(state: EditorState, trigger: CompletionTriggerMatch, parsed: ParsedSnippet): boolean {
	const first = parsed.stops[0];
	return parsed.text !== state.sliceDoc(trigger.replaceFrom, trigger.replaceTo) ||
		!!first && (first.from !== parsed.text.length || first.to !== first.from);
}

function indentSnippet(state: EditorState, from: number, parsed: ParsedSnippet): ParsedSnippet {
	if (!parsed.text.includes("\n")) return parsed;
	const math = mathAt(state, state.selection.main.head);
	if (!math || math.type !== "display") return parsed;
	const line = state.doc.lineAt(from);
	const before = line.text.slice(0, from - line.from);
	const quote = quotePrefix(state, math);
	const indent = before.startsWith(quote) ? /^[ \t]*/.exec(before.slice(quote.length))![0] : "";
	const prefix = quote + indent;
	if (!prefix) return parsed;

	// Stops follow Tab order, which can differ from their order in the source.
	const text = Text.of(parsed.text.split("\n"));
	const shift = (pos: number) => pos + (text.lineAt(pos).number - 1) * prefix.length;
	return {
		...parsed,
		text: text.sliceString(0, text.length, "\n" + prefix),
		stops: parsed.stops.map(stop => ({ ...stop, from: shift(stop.from), to: shift(stop.to) })),
	};
}

function insertCompletion(
	view: EditorView, entry: LatexEntry, trigger: CompletionTriggerMatch, parsed: ParsedSnippet,
): void {
	const settings = view.state.facet(suggestConfigFacet).getSettings();
	const snippet = indentSnippet(view.state, trigger.replaceFrom, parsed);
	applySnippetToView(view, trigger.replaceFrom, trigger.replaceTo, snippet, settings.enableTabStops, entry.navigation);
}

export function acceptSuggestEntry(view: EditorView, index?: number): boolean {
	if (view.composing) return false;
	const menu = visibleMenu(view.state);
	if (!menu) return false;
	const ranked = menu.items[index ?? menu.selectedIndex];
	if (!ranked) return false;

	const { catalog } = view.state.facet(suggestConfigFacet);
	if (menu.catalogRevision !== catalog.revision) {
		view.dispatch({ effects: dismissSuggestEffect.of(view.state.selection.main.head) });
		return false;
	}
	const parsed = planAt(view.state, ranked.entry, menu.math, menu.trigger);
	if (!parsed) return false;
	if (changesInput(view.state, menu.trigger, parsed)) {
		insertCompletion(view, ranked.entry, menu.trigger, parsed);
	} else {
		const to = menu.trigger.replaceTo;
		view.dispatch({ selection: { anchor: to }, effects: dismissSuggestEffect.of(to) });
	}
	catalog.recordUsage(ranked.entry.id, menu.trigger.mode, menu.trigger.query);
	view.focus();
	return true;
}

/** The inline cue and Tab must agree, including for no-op custom templates. */
export function quickInputAt(state: EditorState) {
	const cfg = state.facet(suggestConfigFacet);
	const settings = cfg.getSettings();
	const { head, empty } = state.selection.main;
	const from = state.field(typedFrom);
	const menu = state.field(vscodeSuggestField);
	if (from === null || !settings.enableQuickInput || !empty || state.selection.ranges.length !== 1 ||
		menu.open || menu.dismissedCursor === head) return null;
	const math = mathAt(state, head);
	if (!math) return null;
	const source = formulaText(state, math);
	const inline = math.type === "inline";
	const token = matchBareToken(source, head - math.contentFrom, 0, cfg.catalog.acceptsName(inline));
	if (!token || math.contentFrom + token.replaceFrom < from) return null;

	// Keep literal names such as "in" in existing cells, even outside navigation.
	const session = settings.enableTabStops && state.field(tabStopsField, false);
	let entry = cfg.catalog.quickEntry(token.query, inline, session ? "nested" : "all");
	if (!entry) return null;
	if (!session && settings.enableTabStops && source.includes("\\begin") && gridAtCaret(state, "next")) {
		entry = cfg.catalog.quickEntry(token.query, inline, "nested");
		if (!entry) return null;
	}
	const trigger = { ...token, replaceFrom: math.contentFrom + token.replaceFrom, replaceTo: head };
	const parsed = planAt(state, entry, math, trigger);
	return parsed && changesInput(state, trigger, parsed) ? { entry, trigger, parsed } : null;
}

export function expandQuickInput(view: EditorView): boolean {
	const match = quickInputAt(view.state);
	if (!match) return false;
	insertCompletion(view, match.entry, match.trigger, match.parsed);
	return true;
}

function moveSuggestSelection(view: EditorView, delta: number): boolean {
	const state = visibleMenu(view.state);
	if (view.composing || !state) {
		return false;
	}
	view.dispatch({ effects: selectIndexEffect.of(state.selectedIndex + delta) });
	return true;
}

function setSuggestSelectionEdge(view: EditorView, toEnd: boolean): boolean {
	const state = visibleMenu(view.state);
	if (view.composing || !state) {
		return false;
	}
	view.dispatch({
		effects: selectIndexEffect.of(toEnd ? state.items.length - 1 : 0),
	});
	return true;
}

export function toggleSuggestDetail(view: EditorView): boolean {
	if (view.composing || !isVscodeSuggestOpen(view.state)) return false;
	view.dispatch({ effects: toggleDetailEffect.of(null) });
	return true;
}

export function triggerSuggestOnView(view: EditorView, checking = false): boolean {
	const { state } = view;
	if (view.composing || state.field(vscodeSuggestField, false) === undefined ||
		state.selection.ranges.length !== 1 || !state.selection.main.empty || !manualMathAt(state, state.selection.main.head)) return false;
	if (checking) return true;
	if (isVscodeSuggestOpen(view.state)) {
		view.dispatch({ effects: dismissSuggestEffect.of(view.state.selection.main.head) });
	} else {
		view.dispatch({ effects: [setHiddenFormula.of(null), manualTriggerSuggestEffect.of(null)] });
	}
	return true;
}

export function completionKeys(): Extension {
	return Prec.highest(keymap.of([
		{
			key: "Mod-i", run: toggleSuggestDetail,
		},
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
			key: "Enter",
			run: (view) => {
				const { enterToAccept } = view.state.facet(suggestConfigFacet).getSettings();
				return enterToAccept && acceptSuggestEntry(view);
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
	]));
}
