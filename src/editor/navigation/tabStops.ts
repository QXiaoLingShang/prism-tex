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
import { matrixAction, matrixChord } from "../../settings/matrixShortcuts";
import type { PrismTexSettings } from "../../settings/settings";
import { activeGrid, addColumn, addRow, validGridEdit, type ActiveGrid, type GridAction } from "../../math/gridEditing";
import { formulaText, mathAt, mathIndex } from "../mathIndex";
import { endEditingEffect, movedSelection } from "../editing";
import { parseSnippetTemplate } from "../../math/snippetParser";

export interface TabStopRange {
	start?: number;
	filled?: boolean;
	from: number;
	to: number;
	tabIndex: number;
}

export interface TabStopSession {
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

export const tabStopSettingsGetterFacet = Facet.define<
	() => PrismTexSettings,
	() => PrismTexSettings
>({
	combine: (values) => values[values.length - 1]!,
});

export const suggestOpenCheckFacet = Facet.define<
	(view: EditorView) => boolean,
	(view: EditorView) => boolean
>({
	combine: (values) => values[values.length - 1] ?? (() => false),
});

// Snippet offsets in this effect already refer to the document after insertion.
const pushTabStopsEffect = StateEffect.define<TabStopSession>();

function mapSession(session: TabStopSession | null, tr: Pick<Transaction, "changes" | "newSelection" | "docChanged">): TabStopSession | null {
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

export const refreshTabStopsEffect = StateEffect.define<null>();

const markersVisible = StateField.define<boolean>({
	create: state => state.facet(tabStopSettingsGetterFacet)().showTabStops,
	update: (visible, tr) => tr.effects.some(e => e.is(refreshTabStopsEffect))
		? tr.state.facet(tabStopSettingsGetterFacet)().showTabStops : visible,
});

export const tabStopsField = StateField.define<TabStopSession | null>({
	create: () => null,
	update(session, tr: Transaction): TabStopSession | null {
		if (tr.effects.some(e => e.is(endEditingEffect)) ||
			tr.isUserEvent("undo") || tr.isUserEvent("redo") || tr.newSelection.ranges.length > 1) {
			return null;
		}
		for (const effect of tr.effects) {
			if (effect.is(refreshTabStopsEffect) && !tr.state.facet(tabStopSettingsGetterFacet)().enableTabStops) {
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

export function jumpToNextTabStop(view: EditorView): boolean {
	const isSuggestOpen = view.state.facet(suggestOpenCheckFacet);
	if (view.composing || isSuggestOpen(view)) {
		return false;
	}

	const settings = view.state.facet(tabStopSettingsGetterFacet)();
	if (!settings.enableTabStops) {
		return false;
	}

	let session = view.state.field(tabStopsField, false);
	if (!session) {
		return false;
	}
	while (session && session.activeIndex + 1 >= session.stops.length) {
		session = session.parent;
	}
	if (!session) {
		view.dispatch({ effects: setTabStopsEffect.of(null) });
		return false;
	}
	const nextIndex = session.activeIndex + 1;
	const target = session.stops[nextIndex];
	if (!target) {
		return false;
	}

	const isFinal = nextIndex === session.stops.length - 1 && target.tabIndex === 0;
	view.dispatch({
		selection: EditorSelection.range(target.from, target.to),
		effects: setTabStopsEffect.of(
			isFinal
				? session.parent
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
	if (view.composing || isSuggestOpen(view)) {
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
		effects: session ? pushTabStopsEffect.of(session) : undefined,
		scrollIntoView: true,
	});
}

/** A nested fraction/root owns Tab until its final stop. The grid then resumes. */
export function gridKey(view: EditorView, action: GridAction): boolean {
	const { state } = view;
	const selection = state.selection.main;
	const settings = state.facet(tabStopSettingsGetterFacet)();
	const navigation = action === "next" || action === "prev";
	if (view.composing || !(navigation ? settings.enableTabStops : settings.enableMatrixShortcuts) ||
		!selection.empty || state.selection.ranges.length !== 1 ||
		(action !== "exit" && state.facet(suggestOpenCheckFacet)(view))) {
		return false;
	}
	const math = mathAt(state, selection.head);
	if (!math) return false;
	const offset = math.contentFrom;
	const doc = formulaText(state, math);
	const grid = activeGrid(doc, selection.head - offset, action, math.type === "inline");
	if (!grid) {
		return false;
	}

	let parent = state.field(tabStopsField);
	if (action !== "exit" && parent && parent.boundsFrom > offset + grid.from && parent.boundsTo < offset + grid.to) {
		return false;
	}
	while (parent && parent.boundsFrom >= offset + grid.from && parent.boundsTo <= offset + grid.to) {
		parent = parent.parent;
	}
	const exit = () => {
		view.dispatch({
			selection: { anchor: offset + grid.to },
			effects: setTabStopsEffect.of(parent),
			scrollIntoView: true,
		});
		return true;
	};
	if (action === "exit") {
		return exit();
	}

	if (action === "row" || action === "column") {
		const edit = action === "row" ? addRow(doc, grid) : addColumn(doc, grid);
		if (!edit) {
			return false;
		}
		const changes = state.changes(edit.changes.map(({ from, insert }) => ({ from: offset + from, insert })));
		const end = changes.mapPos(offset + doc.length, 1);
		const updated = changes.apply(state.doc).sliceString(offset, end);
		const after = activeGrid(updated, changes.mapPos(selection.head, -1) - offset, action, grid.inline);
		const target = after?.rows[edit.row]?.[edit.col];
		if (!after || !target || !validGridEdit(grid, after, action)) return false;
		const pos = offset + target.editableEnd;
		const newSelection = EditorSelection.single(pos);
		const outer = mapSession(parent, { changes, newSelection, docChanged: true });
		view.dispatch({
			changes, selection: newSelection,
			effects: setTabStopsEffect.of(settings.enableTabStops ? gridSession(offset, updated, after, edit.row, edit.col, outer) : null),
			userEvent: "input",
			scrollIntoView: true,
		});
		return true;
	}

	let { row, col } = grid;
	if (action === "next") {
		if (++col === grid.rows[row]!.length) {
			col = 0;
			row++;
		}
		if (row === grid.rows.length) {
			return exit();
		}
	} else if (--col < 0) {
		if (row === 0) {
			return true;
		}
		col = grid.rows[--row]!.length - 1;
	}
	view.dispatch({
		selection: { anchor: offset + grid.rows[row]![col]!.editableEnd },
		effects: setTabStopsEffect.of(gridSession(offset, doc, grid, row, col, parent)),
		scrollIntoView: true,
	});
	return true;
}

function gridSession(
	offset: number, doc: string, grid: ActiveGrid, row: number, col: number, parent: TabStopSession | null,
): TabStopSession {
	const stops: TabStopRange[] = [];
	let activeIndex = 0;
	for (const [r, cells] of grid.rows.entries()) {
		for (let c = 0; c < cells.length; c++) {
			if (r === row && c === col) {
				activeIndex = stops.length;
			}
			const cell = cells[c]!;
			const pos = offset + cell.editableEnd;
			const raw = doc.slice(cell.from, cell.editableEnd);
			const value = grid.name === "aligned" && c === 1 ? raw.replace(/^\s*=/, "") : raw;
			const start = pos - value.trimStart().length;
			stops.push({ from: pos, to: pos, tabIndex: stops.length + 1, start, filled: start < pos });
		}
	}
	stops.push({ from: offset + grid.to, to: offset + grid.to, tabIndex: 0 });
	return { stops, activeIndex, boundsFrom: offset + grid.from, boundsTo: offset + grid.to, parent };
}

export function createTabStopExtension(
	getSettings: () => PrismTexSettings,
	isSuggestOpen: (view: EditorView) => boolean,
): Extension {
	return [
		mathIndex,
		markersVisible,
		tabStopsField,
		tabStopSettingsGetterFacet.of(getSettings),
		suggestOpenCheckFacet.of(isSuggestOpen),
		Prec.high(
			keymap.of([
				{ key: "Tab", run: (view) => gridKey(view, "next") || jumpToNextTabStop(view) },
				{ key: "Shift-Tab", run: (view) => gridKey(view, "prev") || jumpToPrevTabStop(view) },
				{
					any: (view, event) => {
						if (event.isComposing || event.getModifierState?.("AltGraph")) return false;
						const chord = matrixChord(event);
						if (!chord || (chord === "Enter" && isSuggestOpen(view))) return false;
						const action = matrixAction(getSettings(), chord);
						if (!action) return false;
						return gridKey(view, action);
					},
				},
				{ key: "Escape", run: view => !view.composing && clearTabStops(view) },
			]),
		),
	];
}
