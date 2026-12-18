import type { EditorView } from "@codemirror/view";
import { Platform, setIcon } from "obsidian";
import type { RankedLatexEntry } from "../../catalog/latexCatalog";
import type { LatexCategory } from "../../catalog/types";
import { getEntryDescription, getMessages } from "../../i18n/messages";
import type { ResolvedLocale } from "../../settings/settings";
import { acceptSuggestEntry } from "./completionActions";
import {
	selectIndexEffect, suggestConfigFacet, toggleDetailEffect, vscodeSuggestField, type SuggestState,
} from "./suggestState";

function getKindMeta(category: LatexCategory): { symbol: string; cls: string } {
	switch (category) {
		case "structure":
			return { symbol: "⌘", cls: "is-struct" };
		case "greek":
			return { symbol: "α", cls: "is-greek" };
		case "operator":
			return { symbol: "∑", cls: "is-operator" };
		case "relation":
			return { symbol: "≈", cls: "is-relation" };
		case "function":
			return { symbol: "ƒ", cls: "is-function" };
		case "accent":
			return { symbol: "x̂", cls: "is-accent" };
		case "arrow":
			return { symbol: "→", cls: "is-arrow" };
		case "environment":
			return { symbol: "{}", cls: "is-env" };
		case "custom":
			return { symbol: "★", cls: "is-custom" };
	}
}

/**
 * Renders `label` with character-by-character match highlights (VS Code `HighlightedLabel` style),
 * grouping consecutive matched characters into minimal `<span>` nodes.
 */
function appendMatchedLabel(
	container: HTMLElement,
	label: string,
	matchIndices: number[],
): void {
	if (matchIndices.length === 0) {
		container.setText(label);
		return;
	}

	const matchedSet = new Set(matchIndices);
	let cursor = 0;
	let inMatch = matchedSet.has(0);

	for (let i = 1; i <= label.length; i++) {
		const nextMatch = i < label.length ? matchedSet.has(i) : !inMatch;
		if (nextMatch !== inMatch || i === label.length) {
			const chunk = label.slice(cursor, i);
			if (chunk) {
				if (inMatch) {
					container.createSpan({ cls: "prismtex-suggest-match", text: chunk });
				} else {
					container.createSpan({ text: chunk });
				}
			}
			cursor = i;
			inMatch = nextMatch;
		}
	}
}

export class SuggestionList {
	readonly panelEl: HTMLElement;
	readonly statusBarEl: HTMLElement;
	private readonly listEl: HTMLElement;
	private readonly statusLeftEl: HTMLElement;
	private readonly statusRightBtn: HTMLButtonElement;
	private rowEls: HTMLElement[] = [];
	private lastItemsRef: RankedLatexEntry[] = [];
	private lastQuery = "";
	private lastLocale: ResolvedLocale | null = null;
	private lastSelectedIndex = -1;
	private lastDetailOpen: boolean | null = null;
	private lastPointer = { x: -1, y: -1 };

	constructor(private readonly view: EditorView, root: HTMLElement) {
		this.panelEl = root.createDiv({ cls: "prismtex-suggest-list-panel" });
		this.listEl = this.panelEl.createDiv({ cls: "prismtex-suggest-list" });
		this.statusBarEl = this.panelEl.createDiv({ cls: "prismtex-suggest-status-bar" });
		this.statusLeftEl = this.statusBarEl.createDiv({ cls: "prismtex-status-left" });
		this.statusRightBtn = this.statusBarEl.createEl("button", {
			cls: "prismtex-status-action",
			attr: { type: "button" },
		});
		this.statusRightBtn.addEventListener("click", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			this.view.dispatch({ effects: toggleDetailEffect.of(null) });
		});
	}

	/** Returns true when the detail panel also needs to be refreshed. */
	update(state: Extract<SuggestState, { open: true }>, locale: ResolvedLocale, detailOpen: boolean): boolean {
		const query = state.trigger.query;

		if (
			state.items !== this.lastItemsRef ||
			query !== this.lastQuery ||
			locale !== this.lastLocale
		) {
			this.lastItemsRef = state.items;
			this.lastQuery = query;
			this.lastLocale = locale;
			this.rebuildList(state.items, locale);
			this.lastSelectedIndex = -1;
		}

		if (state.selectedIndex !== this.lastSelectedIndex || detailOpen !== this.lastDetailOpen) {
			this.updateSelectionHighlight(state.selectedIndex);
			this.lastSelectedIndex = state.selectedIndex;
			this.lastDetailOpen = detailOpen;
			this.panelEl.toggleClass("docs-side", detailOpen);
			this.updateStatusBar(getMessages(locale), state.selectedIndex, state.items.length, detailOpen);
			return true;
		}
		return false;
	}

	private updateStatusBar(
		msg: ReturnType<typeof getMessages>,
		selectedIndex: number,
		total: number,
		detailOpen: boolean,
	): void {
		this.statusLeftEl.empty();
		const { tabToAccept, enterToAccept } = this.view.state.facet(suggestConfigFacet).getSettings();
		const keys = [tabToAccept && "Tab", enterToAccept && "Enter"].filter(Boolean).join(" / ");
		const hint = keys ? msg.suggestFooterAccept.replace("Tab / Enter", keys) : msg.suggestFooterClick;
		const acceptHint = this.statusLeftEl.createSpan({
			cls: "prismtex-status-hint",
			text: `${hint} · ${selectedIndex + 1}/${total}`,
		});
		acceptHint.addEventListener("click", (evt) => {
			evt.preventDefault();
			evt.stopPropagation();
			acceptSuggestEntry(this.view);
		});

		const chord = Platform.isMacOS ? "Cmd+I" : "Ctrl+I";
		this.statusRightBtn.setText(chord);
		this.statusRightBtn.setAttribute("title", msg.suggestToggleDetail + " (" + chord + ")");
		this.statusRightBtn.toggleClass("is-active", detailOpen);
	}

	private rebuildList(items: RankedLatexEntry[], locale: ResolvedLocale): void {
		this.listEl.empty();
		this.rowEls = [];

		items.forEach(({ entry, matchIndices }, idx) => {
			const row = this.listEl.createDiv({ cls: "prismtex-suggest-row" });
			const left = row.createDiv({ cls: "prismtex-suggest-row-left" });
			const kind = getKindMeta(entry.category);

			left.createSpan({
				cls: `prismtex-kind-icon ${kind.cls}`,
				text: kind.symbol,
			});

			const labelEl = left.createSpan({ cls: "prismtex-suggest-label" });
			appendMatchedLabel(labelEl, entry.label, matchIndices);

			const right = row.createDiv({ cls: "prismtex-suggest-row-right" });
			right.createSpan({
				cls: "prismtex-suggest-details-label",
				text: getEntryDescription(entry, locale),
			});

			const readMoreBtn = right.createEl("button", {
				cls: "prismtex-read-more clickable-icon",
				attr: { type: "button", tabindex: "-1" },
			});
			setIcon(readMoreBtn, "chevron-right");
			readMoreBtn.addEventListener("click", (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
				this.view.dispatch({ effects: toggleDetailEffect.of(null) });
			});

			row.addEventListener("mousemove", (evt) => {
				if (evt.clientX === this.lastPointer.x && evt.clientY === this.lastPointer.y) {
					return;
				}
				this.lastPointer = { x: evt.clientX, y: evt.clientY };
				const currentState = this.view.state.field(vscodeSuggestField, false);
				if (currentState && currentState.selectedIndex !== idx) {
					this.view.dispatch({ effects: selectIndexEffect.of(idx) });
				}
			});

			row.addEventListener("click", (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
				acceptSuggestEntry(this.view, idx);
			});

			this.rowEls.push(row);
		});
	}

	private updateSelectionHighlight(selectedIndex: number): void {
		this.rowEls.forEach((row, idx) => {
			const isSelected = idx === selectedIndex;
			row.toggleClass("focused", isSelected);
			if (isSelected) {
				row.scrollIntoView({ block: "nearest" });
			}
		});
	}
}
