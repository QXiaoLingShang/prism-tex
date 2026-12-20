import { StateEffect, type EditorState } from "@codemirror/state";
import { Decoration, EditorView, hoverTooltip, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { composing, setComposing } from "../../editor/composition";
import { editorConfig, settingsChanged } from "../../editor/config";
import { visibleMenu } from "../completion/completionState";
import { endEditingEffect } from "../../editor/editing";
import { mathAt, structureAt } from "../../editor/mathIndex";
import { activeStop } from "../navigation/tabStopState";

function diagnosticContext(state: EditorState) {
	const config = state.facet(editorConfig);
	if (!config.getSettings().enableStructureDiagnostics) return null;
	const { main, ranges } = state.selection;
	if (!main.empty || ranges.length !== 1 || state.field(composing)) return null;
	const math = mathAt(state, main.head);
	return math?.closed ? math : null;
}

export function structureDiagnostic(state: EditorState) {
	const math = diagnosticContext(state);
	if (!math) return null;
	const { issue, unclosed } = structureAt(state, math);
	if (!issue && !unclosed) return null;

	const offset = math.contentFrom;
	const pos = state.selection.main.head - offset;
	const slot = activeStop(state);
	const trigger = visibleMenu(state)?.trigger;
	// An auto-inserted closing brace can make an unfinished name look complete.
	function editing(span: { from: number; to: number }) {
		if (pos > span.from && pos < span.to) return true;
		if (trigger && trigger.replaceFrom < offset + span.to && trigger.replaceTo > offset + span.from) return true;
		return slot && slot.tabIndex !== 0 && (slot.start ?? slot.from) < offset + span.to &&
			slot.to > offset + span.from;
	}
	if (!issue) {
		// Avoid warning as soon as a group opens or while its closing tag is being completed.
		if (!unclosed || math.type !== "display" || trigger || (slot && slot.tabIndex !== 0)) return null;
		if (editing(unclosed) || !math.content.slice(unclosed.to).trim()) return null;
		const msg = state.facet(editorConfig).getMessages();
		const message = unclosed.name
			? msg.missingEnd.replace("{name}", unclosed.name)
			: msg.missingBrace;
		return { from: offset + unclosed.from, to: offset + unclosed.to, message };
	}
	if (editing(issue.close) || ("open" in issue && editing(issue.open))) return null;

	const msg = state.facet(editorConfig).getMessages();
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
			activeStop(state) !== activeStop(startState) ||
			visibleMenu(state) !== visibleMenu(startState) ||
			update.transactions.some(tr => tr.effects.some(e => e.is(settingsChanged)))) {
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
	hideOn: tr => tr.effects.some(e => e.is(endEditingEffect) || e.is(setComposing) || e.is(settingsChanged)) ||
		!!visibleMenu(tr.state),
});

export const structureDiagnostics = [diagnostics, explanation];
