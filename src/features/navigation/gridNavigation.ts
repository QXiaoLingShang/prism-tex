import { editorConfig } from "../../editor/config";
import { EditorSelection, type EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { activeGrid, addColumn, addRow, validGridEdit, type ActiveGrid, type GridAction } from "../../math/gridEditing";
import { formulaText, maskQuotes, mathAt, quotePrefix } from "../../editor/mathIndex";
import {
	mapSession, setTabStopsEffect, suggestOpenCheckFacet,
	tabStopsField, type TabStopRange, type TabStopSession,
} from "./tabStopState";

interface GridTarget {
	doc: string;
	offset: number;
	grid: ActiveGrid;
	quote: string;
}

export function gridAtCaret(state: EditorState, action: GridAction): GridTarget | null {
	const head = state.selection.main.head;
	const math = mathAt(state, head);
	if (!math) return null;
	const offset = math.contentFrom;
	const doc = formulaText(state, math);
	const grid = activeGrid(doc, head - offset, action, math.type === "inline");
	return grid && { doc, offset, grid, quote: quotePrefix(state, math) };
}

/** Re-enter an existing grid without changing its source or creating an undo step. */
export function resumeGridNavigation(view: EditorView, checking = false): boolean {
	const { state } = view;
	if (view.composing || state.field(tabStopsField, false) !== null ||
		state.selection.ranges.length !== 1 || !state.selection.main.empty ||
		!state.facet(editorConfig).getSettings().enableTabStops || state.facet(suggestOpenCheckFacet)(view)) return false;
	const target = gridAtCaret(state, "next");
	if (!target) return false;
	if (checking) return true;
	const { offset, doc, grid } = target;
	const session = gridSession(offset, doc, grid, grid.row, grid.col, null);
	view.dispatch({
		selection: { anchor: session.stops[session.activeIndex]!.from },
		effects: setTabStopsEffect.of(session),
		scrollIntoView: true,
	});
	view.focus();
	return true;
}

/** Obsidian checks command availability without changing the document or selection. */
export function gridCommand(action: "row" | "column" | "exit") {
	return (view: EditorView, checking: boolean) => gridKey(view, action, { checking });
}

/** A nested fraction/root owns Tab until its final stop. The grid then resumes. */
export function gridKey(
	view: EditorView, action: GridAction, { resolved, checking = false }: { resolved?: GridTarget; checking?: boolean } = {},
): boolean {
	const { state } = view;
	const selection = state.selection.main;
	if (state.field(tabStopsField, false) === undefined) return false;
	const settings = state.facet(editorConfig).getSettings();
	const navigation = action === "next" || action === "prev";
	if (view.composing || (navigation && !settings.enableTabStops) ||
		!selection.empty || state.selection.ranges.length !== 1 ||
		(action !== "exit" && state.facet(suggestOpenCheckFacet)(view))) {
		return false;
	}
	const context = resolved ?? gridAtCaret(state, action);
	if (!context) return false;
	const { doc, offset, grid, quote } = context;
	let parent = state.field(tabStopsField);
	if (action !== "exit" && parent && parent.boundsFrom > offset + grid.from && parent.boundsTo < offset + grid.to) {
		return false;
	}
	while (parent && parent.boundsFrom >= offset + grid.from && parent.boundsTo <= offset + grid.to) {
		parent = parent.parent;
	}
	// A grid can be part of a larger authored template. After a structural
	// change or explicit exit, retain only the fields outside that grid.
	if (parent && parent.kind === "snippet") {
		parent = resumeOutsideGrid(parent, offset + grid.from, offset + grid.to);
	}
	const exit = () => {
		if (checking) return true;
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
		const changes = state.changes(edit.changes.map(({ from, insert }) => ({
			from: offset + from,
			insert: quote ? insert.replace("\n" + " ".repeat(quote.length), "\n" + quote) : insert,
		})));
		const end = changes.mapPos(offset + doc.length, 1);
		const updated = maskQuotes(changes.apply(state.doc).sliceString(offset, end), quote);
		const after = activeGrid(updated, changes.mapPos(selection.head, -1) - offset, action, grid.inline);
		const target = after?.rows[edit.row]?.[edit.col];
		if (!after || !target || !validGridEdit(grid, after, action)) return false;
		if (checking) return true;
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
			return false;
		}
		col = grid.rows[--row]!.length - 1;
	}
	if (checking) return true;
	view.dispatch({
		selection: { anchor: offset + grid.rows[row]![col]!.editableEnd },
		effects: setTabStopsEffect.of(gridSession(offset, doc, grid, row, col, parent)),
		scrollIntoView: true,
	});
	return true;
}

function resumeOutsideGrid(session: TabStopSession, from: number, to: number): TabStopSession | null {
	const inside = (stop: TabStopRange) => stop.from > from && stop.to < to;
	const current = session.stops[session.activeIndex];
	if (!current || !inside(current)) return session;

	// Treat the edited grid as one filled field, just like a nested insertion.
	const before = session.stops.slice(0, session.activeIndex).filter(stop => !inside(stop));
	const after = session.stops.slice(session.activeIndex + 1).filter(stop => !inside(stop));
	if (!after.length || (after.length === 1 && after[0]?.tabIndex === 0 && after[0].from === to)) {
		return session.parent;
	}
	const activeIndex = before.length;
	const anchor = { tabIndex: current.tabIndex, start: from, from: to, to, filled: true };
	const stops = [...before, anchor, ...after];
	return { ...session, stops, activeIndex };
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
	return { kind: "grid", stops, activeIndex, boundsFrom: offset + grid.from, boundsTo: offset + grid.to, parent };
}
