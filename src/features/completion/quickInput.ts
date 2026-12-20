import { editorConfig } from "../../editor/config";
import type { EditorState } from "@codemirror/state";
import type { ParsedSnippet } from "../../math/snippetParser";
import { matchBareToken, type CompletionTriggerMatch } from "../../math/completionRules";
import { gridAtCaret } from "../navigation/gridNavigation";
import { navigationKind } from "../navigation/tabStopState";
import { typedFrom } from "../../editor/editing";
import { formulaText, mathAt } from "../../editor/mathIndex";
import { planAt, suggestConfigFacet, completionField } from "./completionState";

export function changesInput(state: EditorState, trigger: CompletionTriggerMatch, parsed: ParsedSnippet): boolean {
	const first = parsed.stops[0];
	return parsed.text !== state.sliceDoc(trigger.replaceFrom, trigger.replaceTo) ||
		!!first && (first.from !== parsed.text.length || first.to !== first.from);
}

/** The inline cue and Tab must agree, including for no-op custom templates. */
export function quickInputAt(state: EditorState) {
	const cfg = state.facet(suggestConfigFacet);
	const settings = state.facet(editorConfig).getSettings();
	const { head, empty } = state.selection.main;
	const from = state.field(typedFrom);
	const menu = state.field(completionField);
	if (from === null || !settings.enableQuickInput || !empty || state.selection.ranges.length !== 1 ||
		menu.open || menu.dismissedCursor === head) return null;
	const math = mathAt(state, head);
	if (!math) return null;
	const source = formulaText(state, math);
	const inline = math.type === "inline";
	const token = matchBareToken(source, head - math.contentFrom, 0, cfg.catalog.acceptsName(inline));
	if (!token || math.contentFrom + token.replaceFrom < from) return null;

	// Keep literal names such as "in" in existing cells, even outside navigation.
	const session = settings.enableTabStops && navigationKind(state);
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
