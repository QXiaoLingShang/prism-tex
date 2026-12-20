import { finishRenderMath, loadMathJax, renderMath } from "obsidian";

const MAX_CACHE_SIZE = 300;

/** Shared by one plugin's editor views and rule dialogs. A failed load is retryable. */
export class MathRenderer {
	private loading?: Promise<boolean>;
	private ready = false;
	private flushScheduled = false;
	private readonly cache = new Map<string, HTMLElement>();

	isReady(): boolean {
		return this.ready;
	}

	ensureReady(): Promise<boolean> {
		this.loading ??= Promise.resolve()
			.then(() => loadMathJax())
			.then(() => {
				this.ready = true;
				return true;
			})
			.catch(() => {
				this.loading = undefined;
				return false;
			});
		return this.loading;
	}

	render(latex: string, display: boolean): HTMLElement {
		const rendered = renderMath(latex, display);
		if (!this.flushScheduled) {
			this.flushScheduled = true;
			queueMicrotask(() => {
				this.flushScheduled = false;
				void finishRenderMath();
			});
		}
		return rendered;
	}

	/** Cache candidate examples only. Never keep live document text. */
	renderCachedPreview(latex: string, display = false): HTMLElement {
		const key = (display ? "D:" : "I:") + latex;
		const cached = this.cache.get(key);
		if (cached) return cached.cloneNode(true) as HTMLElement;
		const rendered = this.render(latex, display);
		if (this.cache.size >= MAX_CACHE_SIZE) {
			const oldest = this.cache.keys().next();
			if (!oldest.done) this.cache.delete(oldest.value);
		}
		this.cache.set(key, rendered.cloneNode(true) as HTMLElement);
		return rendered;
	}

	clearPreviewCache(): void {
		this.cache.clear();
	}
}

export function hasMathRenderError(el: HTMLElement): boolean {
	return el.querySelector('mjx-merror, [data-mml-node="merror"]') !== null;
}
