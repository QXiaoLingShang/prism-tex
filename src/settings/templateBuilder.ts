import { literalRule } from "../catalog/customRules";
import type { SettingsMessages } from "../i18n/messages";
import { convertZeroBased } from "../math/zeroBasedTemplate";
import { parseSnippetTemplate } from "../math/snippetParser";

export function templateBuilder(
	root: HTMLElement, s: SettingsMessages, commands: HTMLTextAreaElement, updateStatus: () => void, update: () => void,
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
	const add = panel.createEl("button", { text: s.addTemplate });
	let message = "";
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
		if (issue) message = s.inputPlaceholder;
		else if (name.value && value && !rule) message = s.inputInvalid;
		else message = name.value || value ? s.pendingTemplate : "";
	}

	function changed() {
		refresh();
		updateStatus();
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
		refresh();
		update();
		commands.scrollTop = commands.scrollHeight;
	});
	refresh();
	return { panel, get message() { return message; } };
}
