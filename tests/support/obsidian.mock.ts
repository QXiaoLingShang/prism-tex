import { vi } from "vitest";

function unavailable(): never {
	throw new Error("Use the jsdom helper for Obsidian UI calls");
}

export const loadMathJax = vi.fn<() => Promise<void>>(unavailable);
export const renderMath = vi.fn<(latex: string, display: boolean) => HTMLElement>(unavailable);
export const finishRenderMath = vi.fn<() => Promise<void>>(unavailable);
export const Platform = { isMacOS: false };
export const Notice = vi.fn<(message: string) => void>();
export function setIcon(node: HTMLElement, name: string) {
	node.dataset.icon = name;
}

export const requireApiVersion = vi.fn((_version: string) => true);
export const getLanguage = () => "en";
export const moment = { locale: () => "en" };

interface Handler {
	modifiers: string[];
	key: string;
	run: (event: KeyboardEvent) => boolean | undefined;
}

export class Scope {
	handler?: Handler;
	register(modifiers: string[], key: string, run: Handler["run"]) {
		return this.handler = { modifiers, key, run };
	}
	unregister(handler: Handler) {
		if (this.handler === handler) this.handler = undefined;
	}
}

export class MarkdownView {
	scope = new Scope();
	editor: { cm: unknown };
	constructor(cm: unknown) { this.editor = { cm }; }
}

export class Plugin {
	constructor(readonly app: unknown, readonly manifest: unknown) {}
	loadData = vi.fn();
	saveData = vi.fn();
	addCommand = vi.fn();
	addSettingTab = vi.fn();
	registerEvent = vi.fn();
	registerEditorExtension = vi.fn();
}

export class PluginSettingTab {
	containerEl = document.createElement("div");
	update = vi.fn();
	refreshDomState = vi.fn();
	constructor(readonly app: unknown) {}
}

export class Modal {
	modalEl = document.body.createDiv();
	titleEl = this.modalEl.createDiv();
	contentEl = this.modalEl.createDiv();
	scope = new Scope();
	open() { this.onOpen(); }
	close() {
		this.onClose();
		this.modalEl.remove();
	}
	onOpen() {}
	onClose() {}
}

// Older hosts build settings imperatively. Record configured controls and invoke
// their actual change handlers without duplicating Obsidian's widget rendering.
class Control {
	value?: string | number | boolean;
	options = new Map<string, string>();
	limits?: number[];
	change?: (value: string | number | boolean) => Promise<void>;
	setValue(value: string | number | boolean) { this.value = value; return this; }
	addOption(key: string, label: string) { this.options.set(key, label); return this; }
	setLimits(...limits: number[]) { this.limits = limits; return this; }
	onChange(handler: Control["change"]) { this.change = handler; return this; }
}

class Button {
	constructor(private readonly element: HTMLButtonElement) {}
	setButtonText(text: string) { this.element.textContent = text; return this; }
	onClick(handler: () => void) { this.element.addEventListener("click", handler); return this; }
}

export class Setting {
	static rows = new Map<string, Control>();
	private name = "";
	constructor(private readonly container: HTMLElement) {}
	setName(name: string) { this.name = name; return this; }
	setHeading() { return this; }
	setDesc() { return this; }
	addButton(configure: (button: Button) => void) { configure(new Button(this.container.createEl("button"))); }
	private addControl(configure: (control: Control) => void) {
		const control = new Control();
		configure(control);
		Setting.rows.set(this.name, control);
	}
	addToggle(configure: (control: Control) => void) { this.addControl(configure); }
	addSlider(configure: (control: Control) => void) { this.addControl(configure); }
	addDropdown(configure: (control: Control) => void) { this.addControl(configure); }
}
