import { editorConfig } from "../../../editor/config";
import type { EditorView } from "@codemirror/view";
import type { Rect } from "../../../ui/floating/geometry";
import type { MathRenderer } from "../../../ui/mathRenderer";
import { renderSuggestionDetail } from "./suggestDetail";
import { SuggestionLayout } from "./suggestLayout";
import { SuggestionList } from "./suggestList";
import { suggestConfigFacet, visibleMenu } from "../completionState";

export class SuggestionView {
	private readonly rootEl: HTMLElement;
	private readonly list: SuggestionList;
	private readonly layout: SuggestionLayout;
	private readonly detailPanelEl: HTMLElement;
	private lastOpen = false;
	private unbindDetailShortcut?: () => void;
	private detailOpen = false;
	private destroyed = false;
	private renderedPreview = false;

	constructor(
		private readonly view: EditorView,
		private readonly scheduleLayout: () => void,
		private readonly renderer: MathRenderer,
	) {
		const ownerDoc = this.view.dom.ownerDocument;
		this.rootEl = ownerDoc.body.createDiv({ cls: "prismtex-suggest-root is-hidden" });
		this.rootEl.addEventListener("mousedown", (evt) => {
			evt.preventDefault();
		});

		this.list = new SuggestionList(view, this.rootEl);
		this.detailPanelEl = this.rootEl.createDiv({ cls: "prismtex-suggest-detail-panel" });

		this.layout = new SuggestionLayout(view, this.rootEl, this.list, this.detailPanelEl);
	}

	destroy(): void {
		this.destroyed = true;
		this.unbindDetailShortcut?.();
		this.rootEl.remove();
	}

	sync(): void {
		const state = visibleMenu(this.view.state);
		const cfg = this.view.state.facet(editorConfig);
		const settings = cfg.getSettings();
		const messages = cfg.getMessages();

		if (!state || state.items.length === 0 || !this.view.dom.isConnected) {
			if (this.lastOpen) {
				this.lastOpen = false;
				this.unbindDetailShortcut?.();
				this.unbindDetailShortcut = undefined;
				this.layout.hide();
			}
			return;
		}

		if (!this.lastOpen) this.unbindDetailShortcut = this.view.state.facet(suggestConfigFacet).bindDetailShortcut?.(this.view);
		if (!this.lastOpen && !this.renderer.isReady()) {
			void this.renderer.ensureReady().then(ready => {
				if (ready && !this.destroyed && this.lastOpen && this.detailOpen) {
					this.renderedPreview = renderSuggestionDetail(this.view, this.detailPanelEl, this.renderer);
					this.scheduleLayout();
				}
			});
		}
		this.lastOpen = true;
		this.rootEl.removeClass("is-hidden");

		const detailOpen = state.detailOverride ?? settings.showDetailPanel;
		this.detailOpen = detailOpen;
		if (this.list.update(state, messages, detailOpen)) {
			this.detailPanelEl.toggleClass("is-hidden", !detailOpen);
			if (detailOpen) this.renderedPreview = renderSuggestionDetail(this.view, this.detailPanelEl, this.renderer);
		}
	}

	place(card: Rect | null) {
		if (!this.lastOpen) return null;
		this.layout.configureEditorTypography();
		const placement = this.layout.apply(this.detailOpen, card);
		return placement && { rect: placement.rect, hasPreview: placement.detail && this.renderedPreview };
	}
}
