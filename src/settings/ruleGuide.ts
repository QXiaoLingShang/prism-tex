import type { SettingsMessages } from "../i18n/messages";
import { DERIVATIVE } from "./settings";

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
	const toggle = row.createEl("button", {
		cls: "prismtex-help-toggle", text: "?",
		attr: { "aria-label": s.ruleHelp, title: s.ruleHelp, type: "button" },
	});
	const panel = root.createDiv("prismtex-rule-guide");
	function expand(open: boolean) {
		toggle.setAttribute("aria-expanded", String(open));
		panel.hidden = !open;
	}
	toggle.addEventListener("click", () => expand(panel.hidden));

	function select(page: RulePage) {
		const guide = ruleGuide(page, s);
		expand(false);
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
	return { row, select };
}
