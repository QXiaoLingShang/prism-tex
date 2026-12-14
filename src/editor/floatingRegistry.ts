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

/** Hold Ctrl alone to read behind an overlay without closing the completion session. */
export function registerPopupPeek(view: EditorView, popup: HTMLElement): () => void {
	const win = view.dom.ownerDocument.defaultView ?? window;
	let timer: number | undefined;
	function restore(): void {
		if (timer === undefined) {
			return;
		}
		win.clearTimeout(timer);
		timer = undefined;
		popup.removeClass("prismtex-peeking");
	}
	function onKeyDown(event: KeyboardEvent): void {
		if (event.key !== "Control" || event.altKey || event.shiftKey || event.metaKey) {
			restore();
			return;
		}
		if (event.repeat || timer !== undefined || popup.hasClass("is-hidden")) {
			return;
		}
		timer = win.setTimeout(() => popup.addClass("prismtex-peeking"), 200);
	}
	function onKeyUp(event: KeyboardEvent): void {
		if (event.key === "Control") {
			restore();
		}
	}
	const capture = { capture: true };
	view.contentDOM.addEventListener("keydown", onKeyDown, capture);
	view.contentDOM.addEventListener("blur", restore);
	win.addEventListener("keyup", onKeyUp, capture);
	win.addEventListener("blur", restore);
	return () => {
		restore();
		view.contentDOM.removeEventListener("keydown", onKeyDown, capture);
		view.contentDOM.removeEventListener("blur", restore);
		win.removeEventListener("keyup", onKeyUp, capture);
		win.removeEventListener("blur", restore);
	};
}
