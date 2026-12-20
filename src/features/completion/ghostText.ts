import { editorConfig } from "../../editor/config";
import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, type DecorationSet } from "@codemirror/view";
import type { CompletionTriggerMatch } from "../../math/completionRules";
import { hiddenFormula, popupsHidden } from "../../editor/popups";
import { typedFrom } from "../../editor/editing";
import { tabStopsField } from "../navigation/tabStopState";
import { quickInputAt } from "./quickInput";
import { composing } from "../../editor/composition";
import { planAt, completionField } from "./completionState";

class GhostTextWidget extends WidgetType {
	constructor(private readonly suffix: string) {
		super();
	}

	eq(other: GhostTextWidget): boolean {
		return other.suffix === this.suffix;
	}

	toDOM(): HTMLElement {
		return createSpan({
			cls: "prismtex-ghost-text",
			text: this.suffix,
			attr: { "aria-hidden": "true" },
		});
	}
}

const quickMark = Decoration.mark({ class: "prismtex-quick-ready" });

export const ghostText = EditorView.decorations.compute([
	completionField, typedFrom, tabStopsField, hiddenFormula, composing, "doc", "selection",
], (state): DecorationSet => {
	if (state.field(composing)) return Decoration.none;
	if (!state.facet(editorConfig).getSettings().enableGhostText) return Decoration.none;
	const suggestState = state.field(completionField);
	if (!suggestState.open) {
		const match = quickInputAt(state);
		return match ? Decoration.set(quickMark.range(match.trigger.replaceFrom, match.trigger.replaceTo)) : Decoration.none;
	}
	if (popupsHidden(state)) return Decoration.none;
	const ranked = suggestState.items[suggestState.selectedIndex];
	if (!ranked) {
		return Decoration.none;
	}
	const { replaceFrom, replaceTo, mode, query } = suggestState.trigger;
	const typedLen = replaceTo - replaceFrom;
	if (typedLen <= 0 || (mode === "command" && typedLen > query.length + 1)) {
		return Decoration.none;
	}
	const parsed = planAt(state, ranked.entry, suggestState.math, suggestState.trigger);
	return parsed ? buildGhostDecoration(parsed.display, suggestState.trigger) : Decoration.none;
});

function buildGhostDecoration(
	rawPreview: string,
	trigger: CompletionTriggerMatch,
): DecorationSet {
	if (rawPreview.includes("\n") || trigger.mode === "env") {
		return Decoration.none;
	}
	const typedQuery = trigger.mode === "command" ? "\\" + trigger.query : trigger.query;

	if (!typedQuery || !rawPreview.toLowerCase().startsWith(typedQuery.toLowerCase())) {
		return Decoration.none;
	}

	const suffix = rawPreview.slice(typedQuery.length);
	if (!suffix || suffix.includes("\n")) {
		return Decoration.none;
	}

	const builder = new RangeSetBuilder<Decoration>();
	builder.add(
		trigger.replaceTo,
		trigger.replaceTo,
		Decoration.widget({
			widget: new GhostTextWidget(suffix),
			side: 1,
		}),
	);
	return builder.finish();
}
