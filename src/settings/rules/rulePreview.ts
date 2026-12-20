import type { SettingsMessages } from "../../i18n/messages";
import { hasMathRenderError, type MathRenderer } from "../../ui/mathRenderer";

export function rulePreview(root: HTMLElement, s: SettingsMessages, renderer: MathRenderer) {
	const panel = root.createDiv("prismtex-rule-preview");
	panel.createEl("strong", { text: s.previewLabel });
	const query = panel.createEl("input", { type: "text", placeholder: s.tryInput, attr: { "aria-label": s.tryInput } });
	query.spellcheck = false;
	const card = panel.createDiv("prismtex-rule-output");
	const formula = card.createDiv("prismtex-rule-math");
	const code = card.createEl("code");
	const binding = panel.createDiv("prismtex-rule-binding");
	const legend = panel.createDiv("prismtex-rule-legend");
	legend.createEl("code", { text: "$1 → $2" });
	legend.createSpan({ text: s.stopHint });
	legend.createEl("code", { text: "$0" });
	legend.createSpan({ text: s.exitHint });

	let last = "";
	function render(latex: string) {
		if (last !== latex || !panel.isConnected) return;
		try {
			const math = renderer.renderCachedPreview(latex, true);
			if (!hasMathRenderError(math)) formula.replaceChildren(math);
		} catch {
			// The draft may be incomplete. Leave the literal source visible.
		}
	}

	function show(latex = "", insert = "", empty = s.noMatch) {
		code.hidden = !insert;
		code.setText(insert);
		if (latex && last === latex && formula.hasChildNodes()) return;
		last = latex;
		formula.setText(latex || empty);
		formula.toggleClass("is-empty", !latex);
		if (!latex) return;
		if (renderer.isReady()) render(latex);
		else void renderer.ensureReady().then(ready => {
			if (ready) render(latex);
		});
	}

	return { query, show, legend, binding };
}
