import { StateEffect, type EditorState } from "@codemirror/state";
import { Decoration, EditorView, hoverTooltip, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { getMessages } from "../i18n/messages";
import { composing, refreshSuggestEffect, setComposing, suggestConfigFacet, visibleMenu } from "./completion/suggestState";
import { endEditingEffect } from "./editing";
import { mathAt, structureAt } from "./mathIndex";
import { tabStopsField } from "./navigation/tabStopState";

function diagnosticContext(state: EditorState) {
	const config = state.facet(suggestConfigFacet);
	if (!config.getSettings().enableStructureDiagnostics) return null;
	const { main, ranges } = state.selection;
	if (!main.empty || ranges.length !== 1 || state.field(composing)) return null;
	const math = mathAt(state, main.head);
	return math?.closed ? math : null;
}

export function structureDiagnostic(state: EditorState) {
	const math = diagnosticContext(state);
	if (!math) return null;
	const { issue } = structureAt(state, math);
	if (!issue) return null;

	const offset = math.contentFrom;
	const pos = state.selection.main.head - offset;
	const session = state.field(tabStopsField);
	const slot = session?.stops[session.activeIndex];
	const trigger = visibleMenu(state)?.trigger;
	// An auto-inserted closing brace can make an unfinished name look complete.
	function editing(span: { from: number; to: number }) {
		if (pos > span.from && pos < span.to) return true;
		if (trigger && trigger.replaceFrom < offset + span.to && trigger.replaceTo > offset + span.from) return true;
		return slot && slot.tabIndex !== 0 && (slot.start ?? slot.from) < offset + span.to &&
			slot.to > offset + span.from;
	}
	if (editing(issue.close) || ("open" in issue && editing(issue.open))) return null;

	const msg = getMessages(state.facet(suggestConfigFacet).getLocale());
	const from = offset + issue.close.from;
	const to = offset + issue.close.to;
	switch (issue.kind) {
		case "extraBrace": return { from, to, message: msg.extraBrace };
		case "extraEnd": return { from, to, message: msg.extraEnd.replace("{name}", issue.close.name) };
		case "nesting": return { from, to, message: msg.unclosedInner.replace("{name}", issue.open.name) };
		case "mismatch": {
			const line = state.doc.lineAt(offset + issue.open.from).number;
			const message = msg.environmentMismatch.replace("{name}", issue.open.name).replace("{line}", String(line));
			return { from: to - 1 - issue.close.name.length, to: to - 1, message };
		}
	}
}

const showIssue = StateEffect.define<NonNullable<ReturnType<typeof structureDiagnostic>>>();
const mark = Decoration.mark({ class: "prismtex-structure-error" });

const diagnostics = ViewPlugin.fromClass(class {
	decorations = Decoration.none;
	current: ReturnType<typeof structureDiagnostic> = null;
	private timer?: number;

	constructor(private readonly view: EditorView) {
		this.refresh();
	}

	update(update: ViewUpdate) {
		const { state, startState } = update;
		if (update.docChanged || update.selectionSet || update.focusChanged ||
			state.field(composing) !== startState.field(composing) ||
			state.field(tabStopsField) !== startState.field(tabStopsField) ||
			visibleMenu(state) !== visibleMenu(startState) ||
			update.transactions.some(tr => tr.effects.some(e => e.is(refreshSuggestEffect)))) {
			this.refresh(!update.docChanged);
			return;
		}
		for (const tr of update.transactions) {
			for (const effect of tr.effects) {
				if (!effect.is(showIssue)) continue;
				this.current = effect.value;
				this.decorations = Decoration.set([mark.range(this.current.from, this.current.to)]);
			}
		}
	}

	private refresh(unchangedDocument = false) {
		window.clearTimeout(this.timer);
		const math = this.view.hasFocus && diagnosticContext(this.view.state);
		// A selection-only move within the same formula can reuse the cached conflict.
		if (unchangedDocument && math && this.current &&
			this.current.from >= math.contentFrom && this.current.to <= math.contentTo) {
			const next = structureDiagnostic(this.view.state);
			if (next && next.message === this.current.message &&
				next.from === this.current.from && next.to === this.current.to) return;
		}
		this.decorations = Decoration.none;
		this.current = null;
		if (!math) return;
		this.timer = window.setTimeout(() => {
			if (!this.view.hasFocus) return;
			const issue = structureDiagnostic(this.view.state);
			if (issue) this.view.dispatch({ effects: showIssue.of(issue) });
		}, 600);
	}

	destroy() {
		window.clearTimeout(this.timer);
	}
}, { decorations: plugin => plugin.decorations });

const explanation = hoverTooltip((view, pos, side) => {
	const plugin = view.plugin(diagnostics);
	if (!plugin?.decorations.size || !plugin.current) return null;
	const { from, to, message } = plugin.current;
	const char = side < 0 ? pos - 1 : pos;
	if (char < from || char >= to) return null;
	return {
		pos: from, end: to,
		create: () => ({ dom: createDiv({ cls: "prismtex-structure-tip", text: message }) }),
	};
}, {
	hideOnChange: true,
	hideOn: tr => tr.effects.some(e => e.is(endEditingEffect) || e.is(setComposing) || e.is(refreshSuggestEffect)) ||
		!!visibleMenu(tr.state),
});

// CodeMirror keeps the composing DOM node alive even after its decoration is removed.
const compositionClass = EditorView.editorAttributes.from(composing, active => ({
	class: active ? "prismtex-composing" : "",
}));

export const structureDiagnostics = [diagnostics, explanation, compositionClass];
