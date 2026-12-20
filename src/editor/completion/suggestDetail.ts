import type { EditorView } from "@codemirror/view";
import { setIcon } from "obsidian";
import { getEntryDescription, getMessages, translateCategory } from "../../i18n/messages";
import { gridExample } from "../../catalog/gridEntries";
import { isMathJaxReady, renderCachedPreview } from "../../ui/mathRenderer";
import { planAt, suggestConfigFacet, toggleDetailEffect, vscodeSuggestField } from "./suggestState";

export function renderSuggestionDetail(view: EditorView, panel: HTMLElement): void {
	const state = view.state.field(vscodeSuggestField, false);
	const cfg = view.state.facet(suggestConfigFacet);
	const locale = cfg.getLocale();
	const msg = getMessages(locale);

	panel.empty();
	panel.scrollTop = 0;
	if (!state || !state.open) {
		return;
	}
	const ranked = state.items[state.selectedIndex];
	if (!ranked) {
		return;
	}
	const { entry } = ranked;
	const inline = state.math.type === "inline";
	const parsed = planAt(view.state, entry, state.math, state.trigger);
	if (!parsed) return;

	// VS Code SuggestDetailsWidget anatomy: header (.type + close) + scrollable docs
	const headerEl = panel.createDiv({ cls: "prismtex-detail-header" });
	headerEl.createSpan({
		cls: "prismtex-detail-type",
		text: state.trigger.closing ? entry.description + " … " + parsed.display : parsed.display,
	});

	if (!state.trigger.closing && cfg.getSettings().enableQuickInput) {
		const shortcut = cfg.catalog.shortcutsFor(entry, inline).join(" / ");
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
	if (state.trigger.closing) return;
	const docsEl = panel.createDiv({ cls: "prismtex-detail-docs" });

	const sized = entry.id.startsWith("grid-");
	docsEl.toggleClass("is-grid", sized);
	const mathBox = docsEl.createDiv({ cls: "prismtex-detail-math" });
	if (isMathJaxReady()) {
		try {
			mathBox.appendChild(renderCachedPreview(entry.preview, entry.blockOnly || entry.mode === "env"));
		} catch {
			mathBox.setText(entry.preview);
		}
	} else {
		mathBox.setText(entry.preview);
	}

	if (sized) {
		return;
	}

	const infoRow = docsEl.createDiv({ cls: "prismtex-detail-info-row" });
	infoRow.createSpan({
		cls: "prismtex-detail-desc",
		text: getEntryDescription(entry, locale),
	});
	infoRow.createSpan({
		cls: "prismtex-detail-category",
		text: translateCategory(entry.category, locale),
	});

	if (entry.aliases && entry.aliases.length > 0) {
		const aliasLine = docsEl.createDiv({ cls: "prismtex-detail-aliases" });
		aliasLine.setText(`${msg.suggestAliasesLabel}: ${entry.aliases.join(", ")}`);
	}
}
