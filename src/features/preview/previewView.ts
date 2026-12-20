import type { EditorView } from "@codemirror/view";
import { Notice } from "obsidian";
import { popupsHidden } from "../../editor/popups";
import { editorConfig } from "../../editor/config";
import type { Messages } from "../../i18n/messages";
import type { Rect } from "../../ui/floating/geometry";
import type { MathRenderer } from "../../ui/mathRenderer";
import { createPreviewCard } from "./previewCard";
import { placePreview } from "./previewLayout";
import { inlinePreviewStateField } from "./previewState";

interface PreviewContent {
	latex: string;
	display: boolean;
	closed: boolean;
	messages: Messages;
}

export class PreviewView {
	private readonly card;
	private current?: PreviewContent;

	constructor(
		private readonly view: EditorView,
		private readonly scheduleLayout: () => void,
		private readonly renderer: MathRenderer,
	) {
		this.card = createPreviewCard(view.dom.ownerDocument, renderer, () => { void this.copy(); });
	}

	private async copy() {
		const content = this.current;
		if (!content) return;
		try {
			await navigator.clipboard.writeText(content.latex);
			new Notice(content.messages.noticeCopied);
		} catch {
			new Notice(content.messages.copyFailed);
		}
	}

	sync() {
		const { state, hasFocus } = this.view;
		const math = state.field(inlinePreviewStateField);
		if (!math || !hasFocus || popupsHidden(state) || this.current?.latex !== math.content.trim()) this.hide();
	}

	destroy() {
		this.current = undefined;
		this.card.root.remove();
	}

	hide() {
		this.current = undefined;
		this.card.root.addClass("is-hidden");
	}

	place(menu: Rect | null): Rect | null {
		const { state, hasFocus, dom } = this.view;
		const math = state.field(inlinePreviewStateField);
		if (!math || popupsHidden(state) || !hasFocus || !dom.isConnected) {
			this.hide();
			return null;
		}
		const messages = state.facet(editorConfig).getMessages();
		const latex = math.content.trim();
		const display = math.type === "display";
		const old = this.current;
		if (!old || old.latex !== latex || old.display !== display || old.closed !== math.closed ||
			old.messages !== messages) {
			this.current = { latex, display, closed: math.closed, messages };
			void this.render(this.current);
		}
		return placePreview(this.view, this.card.root, math, menu);
	}

	private async render(content: PreviewContent) {
		const ready = await this.renderer.ensureReady();
		if (content !== this.current) return;
		this.card.render(content.latex, content.display, content.closed, content.messages, ready);
		this.scheduleLayout();
	}
}
