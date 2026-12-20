import { editorConfig } from "../../../editor/config";
import type { EditorView } from "@codemirror/view";
import { setIcon } from "obsidian";
import { gridExample } from "../../../catalog/gridEntries";
import { hasMathRenderError, type MathRenderer } from "../../../ui/mathRenderer";
import { planAt, suggestConfigFacet, toggleDetailEffect, completionField } from "../completionState";

export function renderSuggestionDetail(view: EditorView, panel: HTMLElement, renderer: MathRenderer): boolean {
	const state = view.state.field(completionField, false);
	const cfg = view.state.facet(editorConfig);
	const messages = cfg.getMessages();

	panel.empty();
	panel.scrollTop = 0;
	if (!state || !state.open) {
		return false;
	}
	const ranked = state.items[state.selectedIndex];
	if (!ranked) {
		return false;
	}
	const { entry } = ranked;
	const inline = state.math.type === "inline";
	const parsed = planAt(view.state, entry, state.math, state.trigger);
	if (!parsed) return false;

	// VS Code SuggestDetailsWidget anatomy: header (.type + close) + scrollable docs
	const headerEl = panel.createDiv({ cls: "prismtex-detail-header" });
	headerEl.createSpan({
		cls: "prismtex-detail-type",
		text: state.trigger.closing ? entry.description + " … " + parsed.display : parsed.display,
	});

	if (!state.trigger.closing && cfg.getSettings().enableQuickInput) {
		const shortcut = view.state.facet(suggestConfigFacet).catalog.shortcutsFor(entry, inline).join(" / ");
		const example = entry.grid && entry.category === "environment" ? gridExample(entry.grid) : "";
		const hint = shortcut || (example && "↳ " + example);
		if (hint) headerEl.createSpan({ cls: "prismtex-quick-hint", text: hint + " + Tab" });
	}

	const closeBtn = headerEl.createEl("button", {
		cls: "prismtex-detail-close clickable-icon",
		attr: { type: "button", "aria-label": "Close" },
	});
	setIcon(closeBtn, "x");
	closeBtn.addEventListener("click", (evt) => {
		evt.preventDefault();
		evt.stopPropagation();
		view.dispatch({ effects: toggleDetailEffect.of(null) });
	});

	// An isolated closing tag is not a renderable MathJax expression.
	if (state.trigger.closing) return false;
	const docsEl = panel.createDiv({ cls: "prismtex-detail-docs" });

	const sized = entry.id.startsWith("grid-");
	docsEl.toggleClass("is-grid", sized);
	const mathBox = docsEl.createDiv({ cls: "prismtex-detail-math" });
	let rendered = false;
	if (renderer.isReady() && entry.preview.trim()) {
		try {
			const math = renderer.renderCachedPreview(entry.preview, entry.blockOnly || entry.mode === "env");
			mathBox.appendChild(math);
			rendered = !hasMathRenderError(math);
		} catch {
			mathBox.setText(entry.preview);
		}
	} else {
		mathBox.setText(entry.preview);
	}

	if (sized) {
		return rendered;
	}

	const infoRow = docsEl.createDiv({ cls: "prismtex-detail-info-row" });
	infoRow.createSpan({
		cls: "prismtex-detail-desc",
		text: messages.description(entry),
	});
	infoRow.createSpan({
		cls: "prismtex-detail-category",
		text: messages.categories[entry.category],
	});

	if (entry.aliases && entry.aliases.length > 0) {
		const aliasLine = docsEl.createDiv({ cls: "prismtex-detail-aliases" });
		aliasLine.setText(`${messages.suggestAliasesLabel}: ${entry.aliases.join(", ")}`);
	}
	return rendered;
}
