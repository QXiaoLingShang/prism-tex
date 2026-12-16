import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, type DecorationSet } from "@codemirror/view";
import { completionTemplate, type CompletionTriggerMatch } from "../../math/completionRules";
import { formatSnippetDisplay } from "../../math/snippetParser";
import { vscodeSuggestField } from "./suggestState";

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

export const ghostText = EditorView.decorations.compute([vscodeSuggestField], (state): DecorationSet => {
	const suggestState = state.field(vscodeSuggestField);
	if (!suggestState.open) {
		return Decoration.none;
	}
	const ranked = suggestState.items[suggestState.selectedIndex];
	if (!ranked) {
		return Decoration.none;
	}
	const { replaceFrom, replaceTo, mode, query } = suggestState.trigger;
	const typedLen = replaceTo - replaceFrom;
	if (typedLen <= 0 || (mode === "command" && typedLen > query.length + 1)) {
		return Decoration.none;
	}
	const suffix = state.sliceDoc(replaceTo, state.doc.lineAt(replaceTo).to);
	const template = completionTemplate(ranked.entry, suggestState.math.type === "inline", suffix);
	return buildGhostDecoration(template, suggestState.trigger);
});

function buildGhostDecoration(
	template: string,
	trigger: CompletionTriggerMatch,
): DecorationSet {
	if (template.includes("\n") || trigger.mode === "env") {
		return Decoration.none;
	}
	const rawPreview = formatSnippetDisplay(template);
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
