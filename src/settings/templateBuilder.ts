import { literalRule } from "../catalog/customRules";
import type { SettingsMessages } from "../i18n/messages";
import { convertZeroBased, type TemplateIssue } from "../math/zeroBasedTemplate";
import { parseSnippetTemplate } from "../math/snippetParser";

export function templateIssue(issue: TemplateIssue, s: SettingsMessages): string {
	switch (issue) {
		case "nested-placeholder": return s.nestedField;
		case "choice-placeholder": return s.choiceField;
		case "repeated-index": return s.repeatedField;
		case "unsupported-variable": return s.variableField;
		default: return s.inputPlaceholder;
	}
}

export function templateBuilder(
	root: HTMLElement, s: SettingsMessages, commands: HTMLTextAreaElement, update: () => void,
) {
	const panel = root.createEl("details");
	panel.createEl("summary", { text: s.addTemplate });
	const name = panel.createEl("input", { attr: { placeholder: s.trigger, "aria-label": s.trigger } });
	const mode = panel.createEl("select", { attr: { "aria-label": s.numbering } });
	mode.createEl("option", { value: "native", text: s.nativeNumbering });
	mode.createEl("option", { value: "zero", text: s.zeroNumbering });
	const body = panel.createEl("textarea", { cls: "prismtex-custom-textarea",
		attr: { placeholder: s.templateBody, "aria-label": s.templateBody } });
	body.rows = 3;
	body.spellcheck = false;
	const preview = panel.createEl("pre", { cls: "prismtex-template-preview" });
	const error = panel.createDiv({ cls: "prismtex-input-error", attr: { "aria-live": "polite" } });
	const add = panel.createEl("button", { text: s.addTemplate });
	const pending = () => !!(name.value || body.value);
	let rule: string | null = null;

	function refresh() {
		const value = body.value;
		const converted = mode.value === "zero" ? convertZeroBased(value)
			: { template: value, parsed: parseSnippetTemplate(value) };
		const issue = "error" in converted ? converted.error : converted.parsed.error;
		rule = !issue && "template" in converted ? literalRule(name.value, converted.template) : null;
		add.disabled = !rule;
		preview.hidden = !value || !!issue;
		preview.setText("template" in converted && !issue
			? converted.template + "\n→ " + converted.parsed.display : "");
		error.setText(issue ? templateIssue(issue, s) : name.value && value && !rule ? s.inputInvalid : "");
	}

	// Editing the body only changes its preview. Rebuild the draft catalog
	// when a rule is added or the pending state changes.
	let wasPending = false;
	function changed() {
		refresh();
		if (wasPending === pending()) return;
		wasPending = pending();
		update();
	}

	name.addEventListener("input", changed);
	body.addEventListener("input", changed);
	mode.addEventListener("change", changed);
	add.addEventListener("click", () => {
		if (!rule) return;
		const prefix = commands.value && !commands.value.endsWith("\n") ? "\n" : "";
		commands.value += prefix + rule;
		name.value = body.value = "";
		mode.value = "native";
		panel.open = false;
		changed();
		commands.scrollTop = commands.scrollHeight;
	});
	refresh();
	return { panel, pending };
}
