import type { SettingsMessages } from "../i18n/messages";
import { ensureMathJaxReady, hasMathRenderError, isMathJaxReady, renderCachedPreview } from "../ui/mathRenderer";

export function rulePreview(root: HTMLElement, s: SettingsMessages) {
	const panel = root.createDiv("prismtex-rule-preview");
	panel.createEl("strong", { text: s.previewLabel });
	const query = panel.createEl("input", { type: "text", placeholder: s.tryInput, attr: { "aria-label": s.tryInput } });
	query.spellcheck = false;
	const card = panel.createDiv("prismtex-rule-output");
	const formula = card.createDiv("prismtex-rule-math");
	const code = card.createEl("code");
	const legend = panel.createDiv("prismtex-rule-legend");
	legend.createEl("code", { text: "$1 → $2" });
	legend.createSpan({ text: s.stopHint });
	legend.createEl("code", { text: "$0" });
	legend.createSpan({ text: s.exitHint });

	let last = "";
	function render(latex: string) {
		if (last !== latex || !panel.isConnected) return;
		try {
			const math = renderCachedPreview(latex, true);
			if (!hasMathRenderError(math)) formula.replaceChildren(math);
		} catch {
			// The draft may be incomplete. Leave the literal source visible.
		}
	}

	function show(latex = "", insert = "") {
		code.hidden = !insert;
		code.setText(insert);
		if (last === latex && formula.hasChildNodes()) return;
		last = latex;
		formula.setText(latex || s.noMatch);
		if (!latex) return;
		if (isMathJaxReady()) render(latex);
		else void ensureMathJaxReady().then(ready => {
			if (ready) render(latex);
		});
	}

	return { query, show };
}
