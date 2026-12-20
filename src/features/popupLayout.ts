import { ViewPlugin, type EditorView, type ViewUpdate } from "@codemirror/view";
import type { MathRenderer } from "../ui/mathRenderer";
import { editorConfig } from "../editor/config";
import { detailCoversFormula } from "./completion/completionState";
import { SuggestionView } from "./completion/suggestion/suggestView";
import { PreviewView } from "./preview/previewView";
import { inlinePreviewStateField } from "./preview/previewState";

/** One frame per editor. Each overlay sees only the bounds placed before it in this frame. */
class PopupLayout {
	private readonly preview: PreviewView;
	private readonly suggestions: SuggestionView;
	private readonly owner: Window;
	private frame: number | null = null;

	constructor(private readonly view: EditorView, renderer: MathRenderer) {
		this.owner = view.dom.ownerDocument.defaultView ?? window;
		this.preview = new PreviewView(view, this.schedule, renderer);
		this.suggestions = new SuggestionView(view, this.schedule, renderer);
		view.scrollDOM.addEventListener("scroll", this.schedule, { passive: true });
		this.owner.addEventListener("resize", this.schedule, { passive: true });
		this.sync();
	}

	update(update: ViewUpdate) {
		if (update.docChanged || update.selectionSet || update.focusChanged || update.viewportChanged ||
			update.geometryChanged || update.transactions.some(tr => tr.effects.length)) this.sync();
	}

	private sync() {
		this.suggestions.sync();
		this.preview.sync();
		this.schedule();
	}

	// Both panels need the size after setting a width. requestMeasure's write phase forbids layout reads.
	private schedule = () => {
		if (this.frame !== null) return;
		this.frame = this.owner.requestAnimationFrame(() => {
			this.frame = null;
			this.place();
		});
	};

	private place() {
		const { state } = this.view;
		const math = state.field(inlinePreviewStateField);
		const standalone = math && detailCoversFormula(state, math);
		if (!standalone && state.facet(editorConfig).getSettings().avoidMathBlocks) {
			this.suggestions.place(this.preview.place(null));
			return;
		}
		const menu = this.suggestions.place(null);
		if (standalone && menu?.hasPreview) this.preview.hide();
		else this.preview.place(menu?.rect ?? null);
	}

	destroy() {
		if (this.frame !== null) this.owner.cancelAnimationFrame(this.frame);
		this.owner.removeEventListener("resize", this.schedule);
		this.view.scrollDOM.removeEventListener("scroll", this.schedule);
		this.suggestions.destroy();
		this.preview.destroy();
	}
}

export function popupLayout(renderer: MathRenderer) {
	return ViewPlugin.define(view => new PopupLayout(view, renderer));
}
