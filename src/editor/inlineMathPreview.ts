import {
	Facet,
	StateEffect,
	StateField,
	type EditorState,
	type Extension,
	type Transaction,
} from "@codemirror/state";
import { showTooltip, type EditorView, type Tooltip, type TooltipView, type ViewUpdate } from "@codemirror/view";
import { Notice, renderMath, setIcon } from "obsidian";
import { detectMathContext, type MathContext } from "../math/mathContext";
import {
	ensureMathJaxReady,
	hasMathRenderError,
	scheduleFinishRenderMath,
} from "../math/mathRenderer";
import type { LatexEnhancerSettings } from "../settings";

export const refreshPreviewEffect = StateEffect.define<null>();

const previewSettingsGetterFacet = Facet.define<
	() => LatexEnhancerSettings,
	() => LatexEnhancerSettings
>({
	combine: (values) => values[values.length - 1]!,
});

interface PreviewState {
	mathCtx: MathContext;
	above: boolean;
	tooltip: Tooltip;
}

class MathPreviewTooltipView implements TooltipView {
	dom: HTMLElement;
	private statusEl: HTMLElement;
	private bodyEl: HTMLElement;
	private currentLatex = "";
	private currentDisplay = false;
	private currentClosed = true;
	private destroyed = false;

	constructor(view: EditorView) {
		this.dom = document.createElement("div");
		this.dom.className = "latex-enhancer-preview-card";
		this.dom.addEventListener("mousedown", (evt) => {
			// Keep cursor focus inside the Markdown editor when interacting with the card.
			evt.preventDefault();
		});

		const headerEl = this.dom.createDiv({ cls: "latex-enhancer-preview-header" });
		const titleGroup = headerEl.createDiv({ cls: "latex-enhancer-preview-title-group" });
		titleGroup.createSpan({ cls: "latex-enhancer-preview-title", text: "公式实时预览" });
		this.statusEl = titleGroup.createSpan({ cls: "latex-enhancer-preview-status" });

		const copyBtn = headerEl.createEl("button", {
			cls: "latex-enhancer-preview-copy clickable-icon",
			attr: { type: "button", "aria-label": "复制 LaTeX 源码", title: "复制 LaTeX 源码" },
		});
		setIcon(copyBtn, "copy");
		copyBtn.addEventListener("click", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			if (this.currentLatex) {
				void navigator.clipboard.writeText(this.currentLatex).then(() => {
					new Notice("已复制 LaTeX 公式源码");
				});
			}
		});

		this.bodyEl = this.dom.createDiv({ cls: "latex-enhancer-preview-body" });
		this.syncFromState(view.state);
	}

	update(viewUpdate: ViewUpdate): void {
		this.syncFromState(viewUpdate.state);
	}

	destroy(): void {
		this.destroyed = true;
	}

	private syncFromState(state: EditorState): void {
		const preview = state.field(inlinePreviewStateField, false);
		if (!preview) {
			return;
		}
		const { mathCtx } = preview;
		const latex = mathCtx.content.trim();
		const isDisplay = mathCtx.type === "display";

		if (
			latex === this.currentLatex &&
			isDisplay === this.currentDisplay &&
			mathCtx.closed === this.currentClosed
		) {
			return;
		}

		this.currentLatex = latex;
		this.currentDisplay = isDisplay;
		this.currentClosed = mathCtx.closed;

		void this.renderContent(latex, isDisplay, mathCtx.closed);
	}

	private async renderContent(latex: string, isDisplay: boolean, closed: boolean): Promise<void> {
		await ensureMathJaxReady();
		if (
			this.destroyed ||
			latex !== this.currentLatex ||
			isDisplay !== this.currentDisplay ||
			closed !== this.currentClosed
		) {
			return;
		}

		this.bodyEl.empty();
		this.dom.removeClass("is-error");
		this.statusEl.empty();

		if (!closed) {
			this.statusEl.setText("输入中");
			this.statusEl.addClass("is-unclosed");
		} else {
			this.statusEl.removeClass("is-unclosed");
		}

		try {
			const rendered = renderMath(latex, isDisplay);
			scheduleFinishRenderMath();
			this.bodyEl.appendChild(rendered);

			if (hasMathRenderError(rendered)) {
				this.dom.addClass("is-error");
				this.statusEl.setText("语法待完善");
			}
		} catch {
			this.dom.addClass("is-error");
			this.statusEl.setText("渲染失败");
			this.bodyEl.createSpan({
				cls: "latex-enhancer-preview-error-text",
				text: latex,
			});
		}
	}
}

function computePreviewState(
	state: EditorState,
	prev: PreviewState | null,
): PreviewState | null {
	const settings = state.facet(previewSettingsGetterFacet)();
	if (!settings.enableInlinePreview) {
		return null;
	}

	const sel = state.selection.main;
	if (!sel.empty) {
		// Still preview if selection stays within a single math expression? Prefer cursor head.
	}
	const head = sel.head;
	const mathCtx = detectMathContext(state.doc.toString(), head);
	if (!mathCtx) {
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

	const above = settings.previewPosition === "above";

	// Reuse the Tooltip object identity while inside the same formula so CM6 updates in-place without flicker.
	if (
		prev &&
		prev.mathCtx.from === mathCtx.from &&
		prev.mathCtx.type === mathCtx.type &&
		prev.above === above
	) {
		return {
			mathCtx,
			above,
			tooltip: prev.tooltip,
		};
	}

	const tooltip: Tooltip = {
		pos: mathCtx.from,
		end: mathCtx.to,
		above,
		strictSide: false,
		create: (view) => new MathPreviewTooltipView(view),
	};

	return {
		mathCtx,
		above,
		tooltip,
	};
}

export const inlinePreviewStateField = StateField.define<PreviewState | null>({
	create(state) {
		return computePreviewState(state, null);
	},
	update(prev, tr: Transaction) {
		const forceRefresh = tr.effects.some((e) => e.is(refreshPreviewEffect));
		if (!forceRefresh && !tr.docChanged && !tr.selection) {
			return prev;
		}
		return computePreviewState(tr.state, forceRefresh ? null : prev);
	},
	provide: (field) => showTooltip.from(field, (value) => value?.tooltip ?? null),
});

export function createInlineMathPreviewExtension(
	getSettings: () => LatexEnhancerSettings,
): Extension {
	return [
		previewSettingsGetterFacet.of(getSettings),
		inlinePreviewStateField,
	];
}