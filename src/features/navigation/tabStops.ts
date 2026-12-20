import { editorConfig } from "../../editor/config";
import { EditorSelection } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { insertionEndEffect } from "../../editor/editing";
import type { ParsedSnippet } from "../../math/snippetParser";
import {
	pushTabStopsEffect, setTabStopsEffect, suggestOpenCheckFacet,
	tabStopsField, type TabStopRange, type TabStopSession,
} from "./tabStopState";

export function jumpToNextTabStop(view: EditorView): boolean {
	return jumpToTabStop(view, 1);
}

export function jumpToPrevTabStop(view: EditorView): boolean {
	return jumpToTabStop(view, -1);
}

function jumpToTabStop(view: EditorView, direction: 1 | -1): boolean {
	const { state } = view;
	if (view.composing || state.facet(suggestOpenCheckFacet)(view) ||
		!state.facet(editorConfig).getSettings().enableTabStops) return false;

	let session = state.field(tabStopsField, false);
	if (!session) return false;

	// Forward navigation resumes the parent. Backward navigation stays in this snippet.
	while (direction === 1 && session && session.activeIndex + 1 >= session.stops.length) {
		session = session.parent;
	}
	if (!session) return clearTabStops(view);

	const activeIndex = session.activeIndex + direction;
	const target = session.stops[activeIndex];
	if (!target) return false;

	const finished = direction === 1 && activeIndex === session.stops.length - 1 && target.tabIndex === 0;
	view.dispatch({
		selection: EditorSelection.range(target.from, target.to),
		effects: setTabStopsEffect.of(finished ? session.parent : { ...session, activeIndex }),
		scrollIntoView: true,
	});
	return true;
}

export function clearTabStops(view: EditorView): boolean {
	const session = view.state.field(tabStopsField, false);
	if (!session) {
		return false;
	}
	view.dispatch({ effects: setTabStopsEffect.of(null) });
	return false;
}

/**
 * Inserts a LaTeX snippet into a CodeMirror `EditorView` and activates tab-stops.
 */
export function applySnippetToView(
	view: EditorView,
	replaceFrom: number,
	replaceTo: number,
	parsed: ParsedSnippet,
	enableTabStops: boolean,
	kind: TabStopSession["kind"] = "snippet",
): void {
	const firstStop = parsed.stops[0];
	const anchor = firstStop ? replaceFrom + firstStop.from : replaceFrom + parsed.text.length;
	const head = firstStop ? replaceFrom + firstStop.to : anchor;

	const absStops: TabStopRange[] = parsed.stops.map((s) => ({
		tabIndex: s.tabIndex,
		from: replaceFrom + s.from,
		to: replaceFrom + s.to,
	}));

	// Without an explicit exit, a child resumes its parent immediately.
	// At the top level, exit past any trailing delimiters after the last field.
	const last = absStops[absStops.length - 1];
	const end = replaceFrom + parsed.text.length;
	if (enableTabStops && last && last.tabIndex !== 0 && last.to < end && !view.state.field(tabStopsField, false)) {
		absStops.push({ tabIndex: 0, from: end, to: end });
	}
	const hasMoreStops = enableTabStops && absStops.length > 1;
	const session: TabStopSession | null = hasMoreStops
		? {
			kind,
			parent: null,
			stops: absStops,
			activeIndex: 0,
			boundsFrom: replaceFrom,
			boundsTo: replaceFrom + parsed.text.length,
		}
		: null;

	view.dispatch({
		changes: { from: replaceFrom, to: replaceTo, insert: parsed.text },
		userEvent: "input.complete",
		selection: EditorSelection.range(anchor, head),
		effects: session
			? [insertionEndEffect.of(end), pushTabStopsEffect.of(session)]
			: insertionEndEffect.of(end),
		scrollIntoView: true,
	});
}
