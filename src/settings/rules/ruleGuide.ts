import type { SettingsMessages } from "../../i18n/messages";
import { DERIVATIVE } from "../schema";

export type RulePage = "commands" | "shortcuts" | "template";

export const ZERO_BASED_DERIVATIVE = "\\frac{d $0}{d $1}$2";

export function ruleGuide(page: RulePage, s: SettingsMessages): {
	caption: string;
	intro: string;
	examples: [string, string][];
	note: string;
} {
	switch (page) {
		case "commands":
			return {
				caption: s.customCommandsDesc,
				intro: s.commandHelp,
				examples: [["\\dv = " + DERIVATIVE, s.fieldHelp]],
				note: s.descriptionHelp,
			};
		case "shortcuts":
			return {
				caption: s.shortcutsDesc,
				intro: s.shortcutHelp,
				examples: [["qq = frac", s.bindBuiltin], ["dd = dv", s.bindCustom], ["ff = -", s.disableBinding]],
				note: "",
			};
		case "template":
			return {
				caption: s.templateGuide,
				intro: s.templateHelp,
				examples: [[DERIVATIVE, s.defaultHelp], [ZERO_BASED_DERIVATIVE, s.zeroHelp]],
				note: "",
			};
	}
}

export function createRuleHelp(root: HTMLElement, s: SettingsMessages) {
	const row = root.createDiv("prismtex-rule-help");
	const caption = row.createSpan();
	const tip = row.createDiv("prismtex-rule-tip");
	let index = 1;
	while (root.ownerDocument.getElementById("prismtex-rule-guide-" + index)) index++;
	const id = "prismtex-rule-guide-" + index;
	const trigger = tip.createEl("button", {
		cls: "prismtex-help-toggle", text: "?",
		attr: { "aria-label": s.ruleHelp, "aria-describedby": id, type: "button" },
	});
	const panel = tip.createDiv({ cls: "prismtex-rule-guide", attr: { id, role: "tooltip" } });
	function dismiss(): boolean {
		if (!panel.getClientRects().length) return false;
		tip.addClass("is-dismissed");
		return true;
	}
	tip.addEventListener("mouseenter", () => tip.removeClass("is-dismissed"));
	trigger.addEventListener("focus", () => tip.removeClass("is-dismissed"));

	function select(page: RulePage) {
		const guide = ruleGuide(page, s);
		caption.setText(guide.caption);
		panel.empty();
		panel.createDiv({ text: guide.intro });
		for (const [source, effect] of guide.examples) {
			const example = panel.createDiv("prismtex-guide-example");
			example.createEl("code", { text: source });
			example.createSpan({ text: effect });
		}
		if (guide.note) panel.createDiv({ text: guide.note });
	}
	return { row, select, dismiss };
}
