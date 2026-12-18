import type { EditorView } from "@codemirror/view";
import type { Rect } from "./floatingLayout";

/** Only the higher-priority overlay publishes its bounds for the other to avoid. */
function createPlacementRegistry() {
	const rects = new WeakMap<EditorView, Rect>();
	const listeners = new WeakMap<EditorView, () => void>();
	return {
		get(view: EditorView): Rect | null {
			return rects.get(view) ?? null;
		},
		set(view: EditorView, rect: Rect | null): void {
			const prev = rects.get(view);
			if (rect) {
				rects.set(view, rect);
				if (prev && Math.abs(prev.left - rect.left) <= 1 &&
					Math.abs(prev.top - rect.top) <= 1 &&
					Math.abs(prev.right - rect.right) <= 1 &&
					Math.abs(prev.bottom - rect.bottom) <= 1) {
					return;
				}
			} else if (!rects.delete(view)) {
				return;
			}
			listeners.get(view)?.();
		},
		listen(view: EditorView, refresh: (() => void) | null): void {
			if (refresh) {
				listeners.set(view, refresh);
			} else {
				listeners.delete(view);
			}
		},
	};
}

export const suggestPlacement = createPlacementRegistry();
export const previewPlacement = createPlacementRegistry();
