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
	view.contentDOM.addEventListener("keydown", onKeyDown, true);
	view.contentDOM.addEventListener("blur", restore);
	win.addEventListener("keyup", onKeyUp, true);
	win.addEventListener("blur", restore);
	return () => {
		restore();
		view.contentDOM.removeEventListener("keydown", onKeyDown, true);
		view.contentDOM.removeEventListener("blur", restore);
		win.removeEventListener("keyup", onKeyUp, true);
		win.removeEventListener("blur", restore);
	};
}
