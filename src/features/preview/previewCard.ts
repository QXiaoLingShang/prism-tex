import { setIcon } from "obsidian";
import type { Messages } from "../../i18n/messages";
import { hasMathRenderError, type MathRenderer } from "../../ui/mathRenderer";

export function createPreviewCard(ownerDoc: Document, renderer: MathRenderer, onCopy: () => void) {
	const root = ownerDoc.body.createDiv({ cls: "prismtex-preview-card is-hidden" });
	root.addEventListener("mousedown", (evt) => {
		evt.preventDefault();
	});

	const headerEl = root.createDiv({ cls: "prismtex-preview-header" });
	const titleGroup = headerEl.createDiv({ cls: "prismtex-preview-title-group" });
	titleGroup.createSpan({ cls: "prismtex-preview-brand", text: "PrismTeX" });
	const title = titleGroup.createSpan({ cls: "prismtex-preview-title" });
	const status = titleGroup.createSpan({ cls: "prismtex-preview-status" });

	const copy = headerEl.createEl("button", {
		cls: "prismtex-preview-copy clickable-icon",
		attr: { type: "button" },
	});
	setIcon(copy, "copy");
	copy.addEventListener("click", (evt) => {
		evt.preventDefault();
		evt.stopPropagation();
		onCopy();
	});
	const body = root.createDiv({ cls: "prismtex-preview-body" });

	function render(latex: string, isDisplay: boolean, closed: boolean, msg: Messages, ready: boolean) {
		title.setText(msg.previewTitle);
		copy.setAttribute("aria-label", msg.previewCopyTitle);
		copy.setAttribute("title", msg.previewCopyTitle);
		body.empty();
		root.removeClass("is-error");
		status.empty();
		status.toggleClass("is-unclosed", !closed && ready);

		if (!ready) {
			root.addClass("is-error");
			status.setText(msg.previewRenderError);
			body.setText(latex);
			return;
		}

		if (!closed) {
			status.setText(msg.previewTyping);
		}

		try {
			const rendered = renderer.render(latex, isDisplay);
			body.appendChild(rendered);

			if (hasMathRenderError(rendered)) {
				root.addClass("is-error");
				status.setText(msg.previewSyntaxPending);
			}
		} catch {
			root.addClass("is-error");
			status.setText(msg.previewRenderError);
			body.createSpan({
				cls: "prismtex-preview-error-text",
				text: latex,
			});
		}
	}

	return { root, render };
}
