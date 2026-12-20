import { literalRule } from "../../catalog/custom/rules";
import type { SettingsMessages } from "../../i18n/messages";
import { parseSnippetTemplate } from "../../math/snippetParser";
import { convertZeroBased } from "../../math/zeroBasedTemplate";
import { ZERO_BASED_DERIVATIVE } from "./ruleGuide";
import { DERIVATIVE } from "../schema";
import { ruleMessage } from "./ruleMessage";

export function templateBuilder(
	root: HTMLElement, s: SettingsMessages, onChange: () => void, append: (rule: string) => void,
) {
	const panel = root.createDiv("prismtex-template");
	const fields = panel.createDiv("prismtex-template-fields");
	const trigger = fields.createEl("label", { text: s.trigger });
	const name = trigger.createEl("input", { type: "text", placeholder: "dv" });
	const numbering = fields.createEl("label", { text: s.numbering });
	const mode = numbering.createEl("select", { cls: "dropdown" });
	mode.createEl("option", { value: "native", text: s.nativeNumbering });
	mode.createEl("option", { value: "zero", text: s.zeroNumbering });
	const body = panel.createEl("label", { text: s.templateBody }).createEl("textarea", {
		attr: { placeholder: DERIVATIVE },
	});
	body.spellcheck = name.spellcheck = false;
	const actions = panel.createDiv("prismtex-template-actions");
	const cancel = actions.createEl("button", { text: s.cancel });
	const add = actions.createEl("button", { text: s.addTemplate, cls: "mod-cta" });

	function read() {
		const value = body.value;
		const converted = mode.value === "zero" ? convertZeroBased(value)
			: { template: value, parsed: parseSnippetTemplate(value) };
		if ("error" in converted) return { message: ruleMessage(s, converted.error) };
		const { parsed, template } = converted;
		if (parsed.error) return { message: ruleMessage(s, parsed.error) };
		const rule = literalRule(name.value, template);
		const message = name.value && value && !rule ? s.inputInvalid : "";
		return { rule, message, template, preview: parsed.preview };
	}

	let draft = read();
	function refresh() {
		body.placeholder = mode.value === "zero" ? ZERO_BASED_DERIVATIVE : DERIVATIVE;
		draft = read();
		add.disabled = !draft.rule;
		onChange();
	}

	function finish(rule: string) {
		name.value = body.value = "";
		mode.value = "native";
		body.placeholder = DERIVATIVE;
		draft = read();
		add.disabled = true;
		append(rule);
	}

	add.disabled = true;
	name.addEventListener("input", refresh);
	body.addEventListener("input", refresh);
	mode.addEventListener("change", refresh);
	cancel.addEventListener("click", () => finish(""));
	add.addEventListener("click", () => {
		if (draft.rule) finish(draft.rule);
	});
	return { panel, name, get draft() { return draft; } };
}
