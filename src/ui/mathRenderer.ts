import { finishRenderMath, loadMathJax, renderMath } from "obsidian";

let mathJaxReadyPromise: Promise<boolean> | null = null;
let mathJaxReady = false;
let flushScheduled = false;

export function isMathJaxReady(): boolean {
	return mathJaxReady;
}

/** Concurrent views share an attempt. A failed load can be retried on the next request. */
export function ensureMathJaxReady(): Promise<boolean> {
	if (!mathJaxReadyPromise) {
		mathJaxReadyPromise = Promise.resolve()
			.then(() => loadMathJax())
			.then(() => {
				mathJaxReady = true;
				return true;
			})
			.catch(() => {
				mathJaxReadyPromise = null;
				return false;
			});
	}
	return mathJaxReadyPromise;
}

export function scheduleFinishRenderMath(): void {
	if (flushScheduled) {
		return;
	}
	flushScheduled = true;
	queueMicrotask(() => {
		flushScheduled = false;
		void finishRenderMath();
	});
}

const previewCache = new Map<string, HTMLElement>();
const MAX_CACHE_SIZE = 300;

/**
 * Renders a LaTeX expression for suggestion items, caching the resulting DOM tree
 * so repeated filtering/scrolling stays instantaneous.
 */
export function renderCachedPreview(latex: string, display = false): HTMLElement {
	const key = `${display ? "D" : "I"}:${latex}`;
	const cached = previewCache.get(key);
	if (cached) {
		return cached.cloneNode(true) as HTMLElement;
	}

	const rendered = renderMath(latex, display);
	scheduleFinishRenderMath();

	if (previewCache.size >= MAX_CACHE_SIZE) {
		const first = previewCache.keys().next();
		if (!first.done) {
			previewCache.delete(first.value);
		}
	}
	previewCache.set(key, rendered.cloneNode(true) as HTMLElement);
	return rendered;
}

export function hasMathRenderError(el: HTMLElement): boolean {
	return el.querySelector('mjx-merror, [data-mml-node="merror"]') !== null;
}

export function clearPreviewCache(): void {
	previewCache.clear();
}
