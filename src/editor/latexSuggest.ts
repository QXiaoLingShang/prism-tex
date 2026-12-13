import {
	EditorSuggest,
	type App,
	type Editor,
	type EditorPosition,
	type EditorSuggestContext,
	type EditorSuggestTriggerInfo,
	type TFile,
} from "obsidian";
import type { EditorView } from "@codemirror/view";
import type { LatexCatalog, LatexEntry } from "../data/latexCatalog";
import {
	detectMathContext,
	matchCompletionTrigger,
	type CompletionTriggerMatch,
} from "../math/mathContext";
import {
	ensureMathJaxReady,
	isMathJaxReady,
	renderCachedPreview,
} from "../math/mathRenderer";
import { parseSnippetTemplate } from "../math/snippetParser";
import type { LatexEnhancerSettings } from "../settings";
import { applySnippetToView } from "./tabStops";

interface RenderedSuggestionItem {
	entry: LatexEntry;
	el: HTMLElement;
}

function getEditorView(editor: Editor): EditorView | undefined {
	// @ts-expect-error -- Obsidian exposes the CodeMirror 6 EditorView on `editor.cm` at runtime.
	const cm: unknown = editor.cm;
	if (cm && typeof cm === "object" && "dispatch" in cm && "state" in cm) {
		return cm as EditorView;
	}
	return undefined;
}

function appendHighlightedLabel(container: HTMLElement, label: string, query: string): void {
	if (!query) {
		container.setText(label);
		return;
	}
	const lowerLabel = label.toLowerCase();
	const lowerQuery = query.toLowerCase();
	const idx = lowerLabel.indexOf(lowerQuery);
	if (idx === -1) {
		container.setText(label);
		return;
	}

	if (idx > 0) {
		container.createSpan({ text: label.slice(0, idx) });
	}
	container.createSpan({
		cls: "latex-enhancer-suggest-match",
		text: label.slice(idx, idx + query.length),
	});
	if (idx + query.length < label.length) {
		container.createSpan({ text: label.slice(idx + query.length) });
	}
}

export class LatexSuggest extends EditorSuggest<LatexEntry> {
	private getSettings: () => LatexEnhancerSettings;
	private catalog: LatexCatalog;
	private pendingTrigger: CompletionTriggerMatch | null = null;
	private renderedItems: RenderedSuggestionItem[] = [];

	constructor(
		app: App,
		getSettings: () => LatexEnhancerSettings,
		catalog: LatexCatalog,
	) {
		super(app);
		this.getSettings = getSettings;
		this.catalog = catalog;
		this.limit = 25;

		this.setInstructions([
			{ command: "Tab / Enter", purpose: "补全并跳转占位符" },
			{ command: "↑ ↓", purpose: "切换候选项" },
			{ command: "鼠标点击", purpose: "直接选中插入" },
		]);

		this.scope.register([], "Tab", (evt: KeyboardEvent) => {
			if (!this.getSettings().tabToAccept || !this.isOpen()) {
				return true;
			}
			const active = this.findSelectedItem();
			if (!active) {
				return true;
			}
			evt.preventDefault();
			this.selectSuggestion(active.entry, evt);
			return false;
		});
	}

	isOpen(): boolean {
		return (
			this.renderedItems.length > 0 &&
			document.querySelector(".latex-enhancer-suggest-item") !== null
		);
	}

	private findSelectedItem(): RenderedSuggestionItem | undefined {
		for (const item of this.renderedItems) {
			if (
				item.el.classList.contains("is-selected") ||
				item.el.closest(".suggestion-item")?.classList.contains("is-selected")
			) {
				return item;
			}
		}
		return this.renderedItems[0];
	}

	onTrigger(
		cursor: EditorPosition,
		editor: Editor,
		_file: TFile | null,
	): EditorSuggestTriggerInfo | null {
		const settings = this.getSettings();
		if (!settings.enableAutocomplete) {
			this.pendingTrigger = null;
			return null;
		}

		const docText = editor.getValue();
		const cursorOffset = editor.posToOffset(cursor);
		const mathCtx = detectMathContext(docText, cursorOffset);
		if (!mathCtx) {
			this.pendingTrigger = null;
			return null;
		}

		const trigger = matchCompletionTrigger(
			docText,
			cursorOffset,
			mathCtx,
			settings.triggerOnBackslashOnly,
		);
		if (!trigger) {
			this.pendingTrigger = null;
			return null;
		}

		this.pendingTrigger = trigger;
		return {
			start: editor.offsetToPos(trigger.replaceFrom),
			end: editor.offsetToPos(trigger.replaceTo),
			query: trigger.query,
		};
	}

	getSuggestions(context: EditorSuggestContext): LatexEntry[] {
		this.renderedItems = [];
		this.limit = this.getSettings().maxSuggestions;
		void ensureMathJaxReady();

		const mode = this.pendingTrigger?.mode ?? "command";
		return this.catalog.search(mode, context.query, this.limit);
	}

	renderSuggestion(entry: LatexEntry, el: HTMLElement): void {
		el.empty();
		el.addClass("latex-enhancer-suggest-item");
		this.renderedItems.push({ entry, el });

		const leftEl = el.createDiv({ cls: "latex-enhancer-suggest-left" });
		const topRow = leftEl.createDiv({ cls: "latex-enhancer-suggest-top" });
		const labelEl = topRow.createSpan({ cls: "latex-enhancer-suggest-label" });
		appendHighlightedLabel(labelEl, entry.label, this.context?.query ?? "");

		topRow.createSpan({
			cls: "latex-enhancer-suggest-badge",
			text: entry.category,
		});

		leftEl.createDiv({
			cls: "latex-enhancer-suggest-desc",
			text: entry.description,
		});

		const previewEl = el.createDiv({ cls: "latex-enhancer-suggest-preview" });
		if (isMathJaxReady()) {
			try {
				previewEl.appendChild(renderCachedPreview(entry.preview, false));
			} catch {
				previewEl.setText(entry.preview);
			}
		} else {
			previewEl.setText("...");
			void ensureMathJaxReady().then(() => {
				if (previewEl.isConnected) {
					previewEl.empty();
					previewEl.appendChild(renderCachedPreview(entry.preview, false));
				}
			});
		}
	}

	selectSuggestion(entry: LatexEntry, evt: MouseEvent | KeyboardEvent): void {
		evt.preventDefault();
		const context = this.context;
		if (!context) {
			return;
		}

		this.catalog.recordUsage(entry.id);
		const { editor, start, end } = context;
		const replaceFrom = editor.posToOffset(start);
		const replaceTo = editor.posToOffset(end);
		const enableTabStops = this.getSettings().enableTabStops;

		const cmView = getEditorView(editor);
		if (cmView) {
			applySnippetToView(cmView, replaceFrom, replaceTo, entry.insert, enableTabStops);
			cmView.focus();
		} else {
			const parsed = parseSnippetTemplate(entry.insert);
			editor.replaceRange(parsed.text, start, end);
			const firstStop = parsed.stops[0];
			const anchorOffset = firstStop ? replaceFrom + firstStop.from : replaceFrom + parsed.text.length;
			const headOffset = firstStop ? replaceFrom + firstStop.to : anchorOffset;
			editor.setSelection(editor.offsetToPos(anchorOffset), editor.offsetToPos(headOffset));
			editor.focus();
		}

		this.renderedItems = [];
		this.close();
	}
}