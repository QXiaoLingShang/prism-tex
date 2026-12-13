import {
	EditorSelection,
	Facet,
	Prec,
	RangeSetBuilder,
	StateEffect,
	StateField,
	type Extension,
	type Transaction,
} from "@codemirror/state";
import { Decoration, EditorView, WidgetType, keymap, type DecorationSet } from "@codemirror/view";
import type { LatexEnhancerSettings } from "../settings";
import { parseSnippetTemplate } from "../math/snippetParser";

export interface TabStopRange {
	from: number;
	to: number;
	tabIndex: number;
}

export interface TabStopSession {
	stops: TabStopRange[];
	activeIndex: number;
	boundsFrom: number;
	boundsTo: number;
}

class TabStopDotWidget extends WidgetType {
	toDOM(): HTMLElement {
		const span = document.createElement("span");
		span.className = "latex-enhancer-tabstop-dot";
		span.setAttribute("aria-hidden", "true");
		return span;
	}
}

const tabStopDotWidget = new TabStopDotWidget();

export const setTabStopsEffect = StateEffect.define<TabStopSession | null>();

export const tabStopSettingsGetterFacet = Facet.define<
	() => LatexEnhancerSettings,
	() => LatexEnhancerSettings
>({
	combine: (values) => values[values.length - 1]!,
});

export const suggestOpenCheckFacet = Facet.define<
	(view: EditorView) => boolean,
	(view: EditorView) => boolean
>({
	combine: (values) => values[values.length - 1] ?? (() => false),
});

export const tabStopsField = StateField.define<TabStopSession | null>({
	create: () => null,
	update(session, tr: Transaction): TabStopSession | null {
		for (const effect of tr.effects) {
			if (effect.is(setTabStopsEffect)) {
				return effect.value;
			}
		}

		if (!session) {
			return null;
		}

		let nextSession: TabStopSession = session;
		if (tr.docChanged) {
			const mappedStops = session.stops.map((stop) => {
				const mappedFrom = tr.changes.mapPos(stop.from, 1);
				const mappedTo = tr.changes.mapPos(stop.to, -1);
				return {
					tabIndex: stop.tabIndex,
					from: mappedFrom,
					to: Math.max(mappedFrom, mappedTo),
				};
			});
			const boundsFrom = tr.changes.mapPos(session.boundsFrom, -1);
			const boundsTo = tr.changes.mapPos(session.boundsTo, 1);
			nextSession = {
				stops: mappedStops,
				activeIndex: session.activeIndex,
				boundsFrom,
				boundsTo,
			};
		}

		const head = tr.newSelection.main.head;
		if (head < nextSession.boundsFrom || head > nextSession.boundsTo) {
			return null;
		}

		return nextSession;
	},
	provide: (field) =>
		EditorView.decorations.from(field, (session): DecorationSet => {
			if (!session) {
				return Decoration.none;
			}
			const builder = new RangeSetBuilder<Decoration>();
			const pendingStops = session.stops
				.slice(session.activeIndex + 1)
				.filter((s) => s.tabIndex !== 0)
				.sort((a, b) => a.from - b.from);

			for (const stop of pendingStops) {
				if (stop.from < stop.to) {
					builder.add(
						stop.from,
						stop.to,
						Decoration.mark({ class: "latex-enhancer-tabstop-pending" }),
					);
				} else {
					builder.add(
						stop.from,
						stop.from,
						Decoration.widget({ widget: tabStopDotWidget, side: 1 }),
					);
				}
			}
			return builder.finish();
		}),
});

export function jumpToNextTabStop(view: EditorView): boolean {
	const isSuggestOpen = view.state.facet(suggestOpenCheckFacet);
	if (isSuggestOpen(view)) {
		return false;
	}

	const settings = view.state.facet(tabStopSettingsGetterFacet)();
	if (!settings.enableTabStops) {
		return false;
	}

	const session = view.state.field(tabStopsField, false);
	if (!session) {
		return false;
	}

	const nextIndex = session.activeIndex + 1;
	if (nextIndex >= session.stops.length) {
		view.dispatch({ effects: setTabStopsEffect.of(null) });
		return false;
	}

	const target = session.stops[nextIndex];
	if (!target) {
		return false;
	}

	const isFinal = nextIndex === session.stops.length - 1 && target.tabIndex === 0;
	view.dispatch({
		selection: EditorSelection.range(target.from, target.to),
		effects: setTabStopsEffect.of(
			isFinal
				? null
				: {
					...session,
					activeIndex: nextIndex,
				},
		),
		scrollIntoView: true,
	});
	return true;
}

export function jumpToPrevTabStop(view: EditorView): boolean {
	const isSuggestOpen = view.state.facet(suggestOpenCheckFacet);
	if (isSuggestOpen(view)) {
		return false;
	}

	const settings = view.state.facet(tabStopSettingsGetterFacet)();
	if (!settings.enableTabStops) {
		return false;
	}

	const session = view.state.field(tabStopsField, false);
	if (!session || session.activeIndex <= 0) {
		return false;
	}

	const prevIndex = session.activeIndex - 1;
	const target = session.stops[prevIndex];
	if (!target) {
		return false;
	}

	view.dispatch({
		selection: EditorSelection.range(target.from, target.to),
		effects: setTabStopsEffect.of({
			...session,
			activeIndex: prevIndex,
		}),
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
	template: string,
	enableTabStops: boolean,
): void {
	const parsed = parseSnippetTemplate(template);
	const firstStop = parsed.stops[0];
	const anchor = firstStop ? replaceFrom + firstStop.from : replaceFrom + parsed.text.length;
	const head = firstStop ? replaceFrom + firstStop.to : anchor;

	const absStops: TabStopRange[] = parsed.stops.map((s) => ({
		tabIndex: s.tabIndex,
		from: replaceFrom + s.from,
		to: replaceFrom + s.to,
	}));

	const hasMoreStops = enableTabStops && absStops.length > 1;
	const session: TabStopSession | null = hasMoreStops
		? {
			stops: absStops,
			activeIndex: 0,
			boundsFrom: replaceFrom,
			boundsTo: replaceFrom + parsed.text.length,
		}
		: null;

	view.dispatch({
		changes: { from: replaceFrom, to: replaceTo, insert: parsed.text },
		selection: EditorSelection.range(anchor, head),
		effects: setTabStopsEffect.of(session),
		scrollIntoView: true,
	});
}

export function createTabStopExtension(
	getSettings: () => LatexEnhancerSettings,
	isSuggestOpen: (view: EditorView) => boolean,
): Extension {
	return [
		tabStopsField,
		tabStopSettingsGetterFacet.of(getSettings),
		suggestOpenCheckFacet.of(isSuggestOpen),
		Prec.high(
			keymap.of([
				{ key: "Tab", run: jumpToNextTabStop },
				{ key: "Shift-Tab", run: jumpToPrevTabStop },
				{ key: "Escape", run: clearTabStops },
			]),
		),
	];
}