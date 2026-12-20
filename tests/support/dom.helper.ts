import { afterEach, beforeEach, vi } from "vitest";
import { clearPreviewCache } from "../../src/ui/mathRenderer.ts";
import { finishRenderMath, loadMathJax, renderMath } from "./obsidian.mock.ts";

type Options = string | {
	cls?: string;
	text?: string;
	type?: string;
	value?: string;
	placeholder?: string;
	attr?: Record<string, string>;
};

function element(tag: string, options: Options = {}) {
	const node = document.createElement(tag);
	const { cls, text, attr, ...attributes } = typeof options === "string" ? { cls: options } : options;
	if (cls) node.className = cls;
	if (text) node.textContent = text;
	for (const [key, value] of Object.entries({ ...attributes, ...attr })) node.setAttribute(key, value);
	return node;
}

// Install the Obsidian DOM extensions only inside a jsdom test file.
beforeEach(() => {
	const methods = {
		createEl(this: HTMLElement, tag: string, options?: Options) {
			return this.appendChild(element(tag, options));
		},
		createDiv(this: HTMLElement, options?: Options) { return this.appendChild(element("div", options)); },
		createSpan(this: HTMLElement, options?: Options) { return this.appendChild(element("span", options)); },
		setText(this: HTMLElement, text: string) { this.textContent = text; },
		empty(this: HTMLElement) { this.replaceChildren(); },
		addClass(this: HTMLElement, name: string) { this.classList.add(name); },
		removeClass(this: HTMLElement, name: string) { this.classList.remove(name); },
		toggleClass(this: HTMLElement, name: string, value: boolean) { this.classList.toggle(name, value); },
		scrollIntoView: vi.fn(),
	};
	for (const [key, value] of Object.entries(methods)) {
		Object.defineProperty(HTMLElement.prototype, key, { configurable: true, value });
	}
	vi.stubGlobal("createEl", element);
	vi.stubGlobal("createSpan", (options?: Options) => element("span", options));
	vi.stubGlobal("createDiv", (options?: Options) => element("div", options));
	loadMathJax.mockResolvedValue(undefined);
	renderMath.mockImplementation((latex, display) => {
		const node = element("span", { text: latex });
		node.dataset.mode = display ? "display" : "inline";
		return node;
	});
	finishRenderMath.mockResolvedValue(undefined);
	return () => {
		for (const key of Object.keys(methods)) Reflect.deleteProperty(HTMLElement.prototype, key);
	};
});

afterEach(() => {
	clearPreviewCache();
	document.body.replaceChildren();
	vi.unstubAllGlobals();
	vi.resetAllMocks();
	vi.useRealTimers();
});

export function find<T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = document): T {
	const node = root.querySelector<T>(selector);
	if (!node) throw new Error("Missing element " + selector);
	return node;
}

export function fill(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
	field.value = value;
	field.dispatchEvent(new Event("input", { bubbles: true }));
}
