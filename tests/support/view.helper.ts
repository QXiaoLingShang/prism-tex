import { MathRenderer } from "../../src/ui/mathRenderer.ts";
import { getMessages } from "../fixtures/locales.ts";
import { history } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach, vi } from "vitest";
import { LatexCatalog } from "../../src/catalog/latexCatalog.ts";
import { createEditorExtensions } from "../../src/plugin/editorExtensions.ts";
import { DEFAULT_SETTINGS } from "../../src/settings/schema.ts";
import "./dom.helper.ts";

const views = new Set<EditorView>();

afterEach(() => {
	for (const view of views) view.destroy();
	views.clear();
	Reflect.deleteProperty(Range.prototype, "getClientRects");
	Reflect.deleteProperty(Range.prototype, "getBoundingClientRect");
});

export function mountEditor() {
	vi.useFakeTimers();
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
	// jsdom has no layout engine. Give CodeMirror and the two overlays stable measurements.
	Object.defineProperty(Range.prototype, "getClientRects", { configurable: true, value: () => [] });
	Object.defineProperty(Range.prototype, "getBoundingClientRect", { configurable: true, value: () => new DOMRect() });
	const settings = { ...DEFAULT_SETTINGS };
	const unbind = vi.fn();
	const bind = vi.fn(() => unbind);
	const state = EditorState.create({
		doc: "$ $", selection: { anchor: 1 },
		extensions: [
			history(),
			createEditorExtensions({
				getSettings: () => settings, getMessages: () => getMessages("en"),
				renderer: new MathRenderer(), catalog: new LatexCatalog(), bindDetailShortcut: bind,
			}),
		],
	});
	const view = new EditorView({ state, parent: document.body });
	views.add(view);
	vi.spyOn(view, "hasFocus", "get").mockReturnValue(true);
	const scroller = vi.spyOn(view.scrollDOM, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 960, 680));
	const caret = vi.spyOn(view, "coordsAtPos").mockReturnValue(new DOMRect(100, 300, 1, 18));
	return {
		view, settings, bind, unbind, scroller, caret,
		type(text: string) {
			view.dispatch({ ...view.state.replaceSelection(text), userEvent: "input.type" });
		},
		destroy() {
			view.destroy();
			views.delete(view);
		},
	};
}
