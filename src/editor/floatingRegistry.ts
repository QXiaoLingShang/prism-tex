import type { EditorView } from "@codemirror/view";
import type { Rect } from "./floatingLayout";

interface EditorFloatingEntry {
	suggestRect: Rect | null;
	previewRefreshListener: (() => void) | null;
}

const registry = new WeakMap<EditorView, EditorFloatingEntry>();

function getOrCreateEntry(view: EditorView): EditorFloatingEntry {
	let entry = registry.get(view);
	if (!entry) {
		entry = {
			suggestRect: null,
			previewRefreshListener: null,
		};
		registry.set(view, entry);
	}
	return entry;
}

export function setPlacedSuggestRect(view: EditorView, rect: Rect | null): void {
	const entry = getOrCreateEntry(view);
	const prev = entry.suggestRect;
	const changed =
		(prev === null) !== (rect === null) ||
		(prev !== null &&
			rect !== null &&
			(Math.abs(prev.left - rect.left) > 1 ||
				Math.abs(prev.top - rect.top) > 1 ||
				Math.abs(prev.right - rect.right) > 1 ||
				Math.abs(prev.bottom - rect.bottom) > 1));

	entry.suggestRect = rect;
	if (changed && entry.previewRefreshListener) {
		entry.previewRefreshListener();
	}
}

export function getPlacedSuggestRect(view: EditorView): Rect | null {
	return registry.get(view)?.suggestRect ?? null;
}

export function registerPreviewRefreshListener(
	view: EditorView,
	listener: (() => void) | null,
): void {
	const entry = getOrCreateEntry(view);
	entry.previewRefreshListener = listener;
}
