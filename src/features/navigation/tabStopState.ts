import { Facet, RangeSetBuilder, StateEffect, StateField, type EditorState, type Transaction } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, type DecorationSet } from "@codemirror/view";
import { editorConfig, settingsChanged } from "../../editor/config";
import { endEditingEffect, movedSelection } from "../../editor/editing";

export interface TabStopRange {
	start?: number;
	filled?: boolean;
	from: number;
	to: number;
	tabIndex: number;
}

export interface TabStopSession {
	kind: "snippet" | "grid";
	parent: TabStopSession | null;
	stops: TabStopRange[];
	activeIndex: number;
	boundsFrom: number;
	boundsTo: number;
}

class TabStopDotWidget extends WidgetType {
	toDOM(view: EditorView): HTMLElement {
		const dot = createSpan({
			cls: "prismtex-tabstop-dot", attr: { "aria-hidden": "true" },
		});
		dot.addEventListener("mousedown", (event) => {
			if (event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) {
				return;
			}
			const head = view.posAtDOM(dot);
			const session = sessionAtStop(view.state.field(tabStopsField), head);
			if (!session) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			view.dispatch({
				selection: { anchor: head },
				effects: setTabStopsEffect.of(session),
				scrollIntoView: true,
			});
			view.focus();
		});
		return dot;
	}
}

// A pointer selection starts a new edit unless it targets an actual stop.
// Return the owning frame, dropping any nested frame the user clicked out of.
function sessionAtStop(session: TabStopSession | null, head: number): TabStopSession | null {
	for (let frame = session; frame; frame = frame.parent) {
		const activeIndex = frame.stops.findIndex((stop) =>
			stop.tabIndex !== 0 && !stop.filled && stop.from === head);
		if (activeIndex >= 0) {
			return { ...frame, activeIndex };
		}
	}
	return null;
}

const tabStopDotWidget = new TabStopDotWidget();

export const setTabStopsEffect = StateEffect.define<TabStopSession | null>();

export const suggestOpenCheckFacet = Facet.define<
	(view: EditorView) => boolean,
	(view: EditorView) => boolean
>({
	combine: (values) => values[values.length - 1] ?? (() => false),
});

// Snippet offsets in this effect already refer to the document after insertion.
export const pushTabStopsEffect = StateEffect.define<TabStopSession>();

export function mapSession(session: TabStopSession | null, tr: Pick<Transaction, "changes" | "newSelection" | "docChanged">): TabStopSession | null {
	if (!session) {
		return null;
	}
	const parent = mapSession(session.parent, tr);
	const boundsFrom = tr.changes.mapPos(session.boundsFrom, -1);
	const boundsTo = tr.changes.mapPos(session.boundsTo, 1);
	const selection = tr.newSelection.main;
	if (boundsFrom === boundsTo || selection.from < boundsFrom || selection.to > boundsTo) {
		return parent;
	}
	if (!tr.docChanged) {
		return session;
	}
	let structuralDeletion = false;
	tr.changes.iterChangedRanges((from, to) => {
		if (from >= to || to <= session.boundsFrom || from >= session.boundsTo) {
			return;
		}
		// Text inside a slot is editable. Losing a brace, separator or delimiter
		// breaks the template, so never remap its dots onto the remaining text.
		const insideSlot = session.stops.some((stop) =>
			stop.tabIndex !== 0 && from >= (stop.start ?? stop.from) && to <= stop.to);
		if (!insideSlot) {
			structuralDeletion = true;
		}
	});
	if (structuralDeletion) {
		// A broken child can change how all surrounding separators parse.
		return null;
	}
	const stops = session.stops.map((stop) => {
		const from = tr.changes.mapPos(stop.from, 1);
		const to = Math.max(from, tr.changes.mapPos(stop.to, -1));
		// Keep navigation at the end of typed text, but remember its beginning so
		// deleting the text makes this an empty placeholder again.
		const start = tr.changes.mapPos(stop.start ?? stop.from, -1);
		return { ...stop, start, from, to, filled: start < from };
	});
	return { ...session, stops, boundsFrom, boundsTo, parent };
}

/** Collect only unfilled positions. A parent and its nested snippet can share a stop. */
export function pendingTabStops(session: TabStopSession | null, head: number): TabStopRange[] {
	const byPosition = new Map<number, TabStopRange>();
	for (let frame = session; frame; frame = frame.parent) {
		for (let i = frame.activeIndex + 1; i < frame.stops.length; i++) {
			const stop = frame.stops[i]!;
			if (stop.tabIndex === 0 || stop.filled || stop.from === head || byPosition.has(stop.from)) {
				continue;
			}
			byPosition.set(stop.from, stop);
		}
	}
	return [...byPosition.values()].sort((a, b) => a.from - b.from);
}

export function activeStop(state: EditorState) {
	const session = state.field(tabStopsField);
	return session?.stops[session.activeIndex];
}

export function navigationKind(state: EditorState) {
	return state.field(tabStopsField, false)?.kind;
}

export const markersVisible = StateField.define<boolean>({
	create: state => state.facet(editorConfig).getSettings().showTabStops,
	update: (visible, tr) => tr.effects.some(e => e.is(settingsChanged))
		? tr.state.facet(editorConfig).getSettings().showTabStops : visible,
});

export const tabStopsField = StateField.define<TabStopSession | null>({
	create: () => null,
	update(session, tr: Transaction): TabStopSession | null {
		if (tr.effects.some(e => e.is(endEditingEffect)) ||
			tr.isUserEvent("undo") || tr.isUserEvent("redo") || tr.newSelection.ranges.length > 1) {
			return null;
		}
		for (const effect of tr.effects) {
			if (effect.is(settingsChanged) && !tr.state.facet(editorConfig).getSettings().enableTabStops) {
				return null;
			}
			if (effect.is(setTabStopsEffect)) {
				return effect.value;
			}
			if (effect.is(pushTabStopsEffect)) {
				return { ...effect.value, parent: mapSession(session, tr) };
			}
		}
		if (tr.selection && !tr.docChanged && !tr.selection.main.empty) {
			return null;
		}
		if (session && movedSelection(tr) && !tr.docChanged) {
			const { head } = tr.newSelection.main;
			// Programmatic exits may return to a containing snippet.
			if (!tr.isUserEvent("select") && (head < session.boundsFrom || head > session.boundsTo)) {
				return mapSession(session, tr);
			}
			const slot = session.stops[session.activeIndex];
			if (!tr.isUserEvent("select.pointer") && slot &&
				head >= (slot.start ?? slot.from) && head <= slot.to) {
				return session;
			}
			return sessionAtStop(session, head);
		}
		return mapSession(session, tr);
	},
	provide: (field) =>
		EditorView.decorations.compute([field, markersVisible, "selection"], (state): DecorationSet => {
			const session = state.field(field);
			if (!session || !state.field(markersVisible)) {
				return Decoration.none;
			}
			const builder = new RangeSetBuilder<Decoration>();
			const pendingStops = pendingTabStops(session, state.selection.main.head);
			for (const stop of pendingStops) {
				if (stop.from < stop.to) {
					builder.add(
						stop.from,
						stop.to,
						Decoration.mark({ class: "prismtex-tabstop-pending" }),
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
