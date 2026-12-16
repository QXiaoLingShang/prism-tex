import {
	Facet,
	StateEffect,
	StateField,
	type EditorState,
	type Extension,
	type Transaction,
} from "@codemirror/state";
import {
	ViewPlugin,
	type EditorView,
	type PluginValue,
	type ViewUpdate,
} from "@codemirror/view";
import { Notice, renderMath, setIcon } from "obsidian";
import { detailCoversFormula } from "../completion/suggestState";
import { mathAt, mathIndex } from "../mathIndex";
import { getMessages } from "../../i18n/messages";
import type { MathContext } from "../../math/mathParser";
import {
	ensureMathJaxReady,
	hasMathRenderError,
	scheduleFinishRenderMath,
} from "../../ui/mathRenderer";
import type { PrismTexSettings, ResolvedLocale } from "../../settings/settings";
import {
	getEditorViewportRect,
	getNativeBlockPreview,
	measureRangeRect,
	placeFloatingRect,
} from "../../ui/floatingLayout";
import {
	previewPlacement,
	registerPopupPeek,
	suggestPlacement,
} from "../../ui/floatingRegistry";

export const refreshPreviewEffect = StateEffect.define<null>();

export interface PreviewEnvConfig {
	getSettings: () => PrismTexSettings;
	getLocale: () => ResolvedLocale;
}

const previewConfigFacet = Facet.define<PreviewEnvConfig, PreviewEnvConfig>({
	combine: (values) => values[values.length - 1]!,
});

function computeActiveMathContext(state: EditorState): MathContext | null {
	const settings = state.facet(previewConfigFacet).getSettings();
	if (!settings.enableInlinePreview || state.selection.ranges.length !== 1) {
		return null;
	}

	const { from, to } = state.selection.main;
	const mathCtx = mathAt(state, to);
	if (!mathCtx || from < mathCtx.contentFrom || to > mathCtx.contentTo) {
		return null;
	}
	if (mathCtx.type === "display" && !settings.previewBlockMath) {
		return null;
	}
	if (!mathCtx.closed && !settings.previewUnclosedMath) {
		return null;
	}
	if (mathCtx.content.trim().length === 0) {
		return null;
	}
	return mathCtx;
}

export const inlinePreviewStateField = StateField.define<MathContext | null>({
	create: computeActiveMathContext,
	update(prev, tr: Transaction) {
		// Preview follows the formula, independently of completion and snippet sessions.
		if (tr.docChanged || tr.effects.some(e => e.is(refreshPreviewEffect))) {
			return computeActiveMathContext(tr.state);
		}
		if (!tr.selection) {
			return prev;
		}
		const { main, ranges } = tr.selection;
		if (prev?.closed && ranges.length === 1 && main.from >= prev.contentFrom && main.to <= prev.contentTo) {
			return prev;
		}
		return computeActiveMathContext(tr.state);
	},
});

class InlinePreviewOverlayPlugin implements PluginValue {
	private cardEl: HTMLElement;
	private titleEl: HTMLElement;
	private statusEl: HTMLElement;
	private copyBtn: HTMLButtonElement;
	private bodyEl: HTMLElement;

	private currentLatex = "";
	private loadFailed = false;
	private currentDisplay = false;
	private currentClosed = true;
	private currentLocale: ResolvedLocale | null = null;
	private isVisible = false;
	private rafId: number | null = null;
	private destroyed = false;
	private ownerWin: Window;
	private unregisterPeek: () => void;

	private onViewportChange = (): void => {
		this.scheduleLayout();
	};

	constructor(private readonly view: EditorView) {
		const ownerDoc = this.view.dom.ownerDocument;
		this.ownerWin = ownerDoc.defaultView ?? window;
		this.cardEl = ownerDoc.body.createDiv({ cls: "prismtex-preview-card is-hidden" });
		this.unregisterPeek = registerPopupPeek(view, this.cardEl);
		this.cardEl.addEventListener("mousedown", (evt) => {
			evt.preventDefault();
		});

		const headerEl = this.cardEl.createDiv({ cls: "prismtex-preview-header" });
		const titleGroup = headerEl.createDiv({ cls: "prismtex-preview-title-group" });
		titleGroup.createSpan({ cls: "prismtex-preview-brand", text: "PrismTeX" });
		this.titleEl = titleGroup.createSpan({ cls: "prismtex-preview-title" });
		this.statusEl = titleGroup.createSpan({ cls: "prismtex-preview-status" });

		this.copyBtn = headerEl.createEl("button", {
			cls: "prismtex-preview-copy clickable-icon",
			attr: { type: "button" },
		});
		setIcon(this.copyBtn, "copy");
		this.copyBtn.addEventListener("click", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			if (this.currentLatex) {
				const msg = getMessages(this.view.state.facet(previewConfigFacet).getLocale());
				void navigator.clipboard.writeText(this.currentLatex).then(() => {
					new Notice(msg.noticeCopied);
				});
			}
		});

		this.bodyEl = this.cardEl.createDiv({ cls: "prismtex-preview-body" });

		this.view.scrollDOM.addEventListener("scroll", this.onViewportChange, { passive: true });
		this.ownerWin.addEventListener("resize", this.onViewportChange, { passive: true });
		suggestPlacement.listen(this.view, () => {
			this.scheduleLayout();
		});

		this.sync();
	}

	update(update: ViewUpdate): void {
		if (
			update.docChanged ||
			update.selectionSet ||
			update.focusChanged ||
			update.viewportChanged ||
			update.geometryChanged ||
			update.transactions.some((tr) => tr.effects.length > 0)
		) {
			this.sync();
		}
	}

	destroy(): void {
		this.destroyed = true;
		this.unregisterPeek();
		if (this.rafId !== null) {
			this.ownerWin.cancelAnimationFrame(this.rafId);
		}
		this.view.scrollDOM.removeEventListener("scroll", this.onViewportChange);
		this.ownerWin.removeEventListener("resize", this.onViewportChange);
		suggestPlacement.listen(this.view, null);
		previewPlacement.set(this.view, null);
		this.cardEl.remove();
	}

	private sync(): void {
		const mathCtx = this.view.state.field(inlinePreviewStateField, false);
		const cfg = this.view.state.facet(previewConfigFacet);
		const locale = cfg.getLocale();

		if (!mathCtx || !this.view.hasFocus || !this.view.dom.isConnected) {
			this.hide();
			return;
		}

		// The detail pane already previews a standalone command. Keep the
		// live card for surrounding math and restore it when completion closes.
		if (detailCoversFormula(this.view.state, mathCtx)) {
			this.hide();
			return;
		}

		const latex = mathCtx.content.trim();
		const isDisplay = mathCtx.type === "display";

		if (
			(this.loadFailed && !this.isVisible) ||
			latex !== this.currentLatex ||
			isDisplay !== this.currentDisplay ||
			mathCtx.closed !== this.currentClosed ||
			locale !== this.currentLocale
		) {
			this.currentLatex = latex;
			this.currentDisplay = isDisplay;
			this.currentClosed = mathCtx.closed;
			this.currentLocale = locale;
			void this.renderContent(latex, isDisplay, mathCtx.closed, locale);
		}

		this.isVisible = true;
		this.scheduleLayout();
	}

	private hideCard(): void {
		this.cardEl.addClass("is-hidden");
		previewPlacement.set(this.view, null);
	}

	private hide(): void {
		this.isVisible = false;
		this.hideCard();
	}

	private async renderContent(
		latex: string,
		isDisplay: boolean,
		closed: boolean,
		locale: ResolvedLocale,
	): Promise<void> {
		const msg = getMessages(locale);
		this.titleEl.setText(msg.previewTitle);
		this.copyBtn.setAttribute("aria-label", msg.previewCopyTitle);
		this.copyBtn.setAttribute("title", msg.previewCopyTitle);

		const ready = await ensureMathJaxReady();
		if (
			this.destroyed ||
			latex !== this.currentLatex ||
			isDisplay !== this.currentDisplay ||
			closed !== this.currentClosed ||
			locale !== this.currentLocale
		) {
			return;
		}

		this.bodyEl.empty();
		this.cardEl.removeClass("is-error");
		this.statusEl.empty();

		this.loadFailed = !ready;
		if (!ready) {
			this.cardEl.addClass("is-error");
			this.statusEl.setText(msg.previewRenderError);
			this.bodyEl.setText(latex);
			this.scheduleLayout();
			return;
		}

		if (!closed) {
			this.statusEl.setText(msg.previewTyping);
			this.statusEl.addClass("is-unclosed");
		} else {
			this.statusEl.removeClass("is-unclosed");
		}

		try {
			const rendered = renderMath(latex, isDisplay);
			scheduleFinishRenderMath();
			this.bodyEl.appendChild(rendered);

			if (hasMathRenderError(rendered)) {
				this.cardEl.addClass("is-error");
				this.statusEl.setText(msg.previewSyntaxPending);
			}
		} catch {
			this.cardEl.addClass("is-error");
			this.statusEl.setText(msg.previewRenderError);
			this.bodyEl.createSpan({
				cls: "prismtex-preview-error-text",
				text: latex,
			});
		}

		this.scheduleLayout();
	}

	private scheduleLayout(): void {
		if (this.rafId !== null) {
			return;
		}
		this.rafId = this.ownerWin.requestAnimationFrame(() => {
			this.rafId = null;
			this.applyLayout();
		});
	}

	private applyLayout(): void {
		if (this.destroyed || !this.isVisible) {
			return;
		}
		const mathCtx = this.view.state.field(inlinePreviewStateField, false);
		if (!mathCtx) {
			this.hide();
			return;
		}

		const scrollerRect = this.view.scrollDOM.getBoundingClientRect();
		if (scrollerRect.width < 40 || scrollerRect.height < 40) {
			this.hideCard();
			return;
		}

		const rangeRect = measureRangeRect(
			this.view, mathCtx.from, mathCtx.closed ? mathCtx.to : mathCtx.contentTo,
		);
		if (!rangeRect) {
			this.hideCard();
			return;
		}

		if (rangeRect.bottom < scrollerRect.top || rangeRect.top > scrollerRect.bottom) {
			this.hideCard();
			return;
		}

		const settings = this.view.state.facet(previewConfigFacet).getSettings();
		const native = settings.suppressDuplicateBlockPreview || settings.avoidMathBlocks
			? getNativeBlockPreview(this.view, mathCtx)
			: null;
		if (native && settings.suppressDuplicateBlockPreview) {
			this.hideCard();
			return;
		}

		this.cardEl.removeClass("is-hidden");

		const viewport = getEditorViewportRect(this.view, 10);
		const obstacle = settings.avoidMathBlocks ? native : suggestPlacement.get(this.view);
		const obstacles = obstacle ? [obstacle] : [];

		const availableWidth = viewport.right - viewport.left;
		if (availableWidth < 160) {
			this.hideCard();
			return;
		}
		this.cardEl.style.maxWidth = Math.min(520, availableWidth) + "px";
		this.cardEl.style.removeProperty("max-height");
		const measuredWidth = this.cardEl.offsetWidth;
		const measuredHeight = Math.min(260, this.cardEl.offsetHeight);
		const cursor = this.view.coordsAtPos(this.view.state.selection.main.head);
		const minHeight = Math.min(80, measuredHeight);
		const placement = placeFloatingRect({
			anchor: rangeRect,
			desiredWidth: measuredWidth,
			desiredHeight: measuredHeight,
			minHeight,
			viewport,
			obstacles,
			preferredSide: settings.previewPosition,
			horizontalAlign: "center",
			targetCenterX: cursor ? (cursor.left + cursor.right) / 2 : undefined,
			gap: 8,
			obstaclePadding: 8,
		});

		// Re-evaluate on the next layout, including when suggestions close.
		if (placement.height < minHeight) {
			this.hideCard();
			return;
		}
		this.cardEl.style.left = `${placement.left}px`;
		this.cardEl.style.top = `${placement.top}px`;
		this.cardEl.style.maxHeight = `${placement.maxHeight}px`;
		previewPlacement.set(this.view, settings.avoidMathBlocks ? this.cardEl.getBoundingClientRect() : null);
	}
}

export function createInlineMathPreviewExtension(config: PreviewEnvConfig): Extension {
	return [
		mathIndex,
		previewConfigFacet.of(config),
		inlinePreviewStateField,
		ViewPlugin.fromClass(InlinePreviewOverlayPlugin),
	];
}
