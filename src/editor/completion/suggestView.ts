import type { Extension } from "@codemirror/state";
import { EditorView, ViewPlugin, type PluginValue, type ViewUpdate } from "@codemirror/view";
import { previewPlacement, registerPopupPeek } from "../../ui/floatingRegistry";
import { ensureMathJaxReady, isMathJaxReady } from "../../ui/mathRenderer";
import { endEditingEffect, typedFrom } from "../editing";
import { mathIndex } from "../mathIndex";
import { completionKeys } from "./completionActions";
import { ghostText } from "./ghostText";
import { renderSuggestionDetail } from "./suggestDetail";
import { SuggestionLayout } from "./suggestLayout";
import { SuggestionList } from "./suggestList";
import { suggestConfigFacet, vscodeSuggestField, type SuggestEnvConfig } from "./suggestState";

class VscodeSuggestViewPlugin implements PluginValue {
	private readonly rootEl: HTMLElement;
	private readonly list: SuggestionList;
	private readonly layout: SuggestionLayout;
	private readonly detailPanelEl: HTMLElement;
	private lastOpen = false;
	private unbindDetailShortcut?: () => void;
	private detailOpen = false;
	private rafId: number | null = null;
	private destroyed = false;
	private readonly ownerWin: Window;
	private readonly unregisterPeek: () => void;

	private onViewportChange = (): void => {
		this.scheduleLayout();
	};

	constructor(private readonly view: EditorView) {
		const ownerDoc = this.view.dom.ownerDocument;
		this.ownerWin = ownerDoc.defaultView ?? window;
		this.rootEl = ownerDoc.body.createDiv({ cls: "prismtex-suggest-root is-hidden" });
		this.unregisterPeek = registerPopupPeek(view, this.rootEl);
		previewPlacement.listen(view, () => this.scheduleLayout());
		this.rootEl.addEventListener("mousedown", (evt) => {
			evt.preventDefault();
		});

		this.list = new SuggestionList(view, this.rootEl);
		this.detailPanelEl = this.rootEl.createDiv({ cls: "prismtex-suggest-detail-panel" });

		this.layout = new SuggestionLayout(view, this.rootEl, this.list, this.detailPanelEl);
		this.view.scrollDOM.addEventListener("scroll", this.onViewportChange, { passive: true });
		this.ownerWin.addEventListener("resize", this.onViewportChange, { passive: true });

		this.sync();
	}

	update(update: ViewUpdate): void {
		if (
			update.docChanged ||
			update.selectionSet ||
			update.viewportChanged ||
			update.geometryChanged ||
			update.transactions.some((tr) => tr.effects.length > 0)
		) {
			this.sync();
		}
	}

	destroy(): void {
		this.destroyed = true;
		this.unbindDetailShortcut?.();
		this.unregisterPeek();
		previewPlacement.listen(this.view, null);
		if (this.rafId !== null) {
			this.ownerWin.cancelAnimationFrame(this.rafId);
		}
		this.view.scrollDOM.removeEventListener("scroll", this.onViewportChange);
		this.ownerWin.removeEventListener("resize", this.onViewportChange);
		this.layout.hide();
		this.view.dom.removeClass("prismtex-hide-ghost");
		this.rootEl.remove();
	}

	private sync(): void {
		const state = this.view.state.field(vscodeSuggestField, false);
		const cfg = this.view.state.facet(suggestConfigFacet);
		const settings = cfg.getSettings();
		const locale = cfg.getLocale();
		this.view.dom.toggleClass("prismtex-hide-ghost", !settings.enableGhostText);

		if (!state || !state.open || state.items.length === 0 || !this.view.dom.isConnected) {
			if (this.lastOpen) {
				this.lastOpen = false;
				this.unbindDetailShortcut?.();
				this.unbindDetailShortcut = undefined;
				this.layout.hide();
			}
			return;
		}

		this.layout.configureEditorTypography();
		if (!this.lastOpen) this.unbindDetailShortcut = cfg.bindDetailShortcut?.(this.view);
		if (!this.lastOpen && !isMathJaxReady()) {
			void ensureMathJaxReady().then(ready => {
				if (ready && !this.destroyed && this.lastOpen && this.detailOpen) {
					renderSuggestionDetail(this.view, this.detailPanelEl);
					this.scheduleLayout();
				}
			});
		}
		this.lastOpen = true;
		this.rootEl.removeClass("is-hidden");

		const detailOpen = state.detailOverride ?? settings.showDetailPanel;
		this.detailOpen = detailOpen;
		if (this.list.update(state, locale, detailOpen)) {
			this.detailPanelEl.toggleClass("is-hidden", !detailOpen);
			if (detailOpen) renderSuggestionDetail(this.view, this.detailPanelEl);
		}

		this.scheduleLayout();
	}

	private scheduleLayout(): void {
		if (this.rafId !== null) {
			return;
		}
		this.rafId = this.ownerWin.requestAnimationFrame(() => {
			this.rafId = null;
			if (!this.destroyed && this.lastOpen) this.layout.apply(this.detailOpen);
		});
	}
}

export function createVscodeSuggestExtension(config: SuggestEnvConfig): Extension {
	return [
		mathIndex,
		suggestConfigFacet.of(config),
		EditorView.focusChangeEffect?.of((_state, focused) => focused ? null : endEditingEffect.of(null)) ?? [],
		typedFrom,
		vscodeSuggestField,
		ghostText,
		ViewPlugin.fromClass(VscodeSuggestViewPlugin),
		completionKeys(),
	];
}
