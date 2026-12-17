import { Modal, Setting, type App } from "obsidian";
import type { ShortcutIssue } from "../catalog/bindings";
import type { CommandIssue } from "../catalog/customCommands";
import { LatexCatalog } from "../catalog/latexCatalog";
import { ruleChanges, type CustomRule } from "../catalog/customRules";
import type { SettingsMessages } from "../i18n/messages";
import { EXAMPLE_COMMANDS, type InputSettings } from "./settings";
import { templateBuilder, templateIssue } from "./templateBuilder";
import { inputDraft, originalInput } from "./settingsWriter";

function describe(rule?: CustomRule): string {
	if (!rule) return "—";
	return "\\" + rule.name + " → " + JSON.stringify(rule.insert) + (rule.description ? " · " + rule.description : "");
}

function issueMessage(issue: CommandIssue | ShortcutIssue, s: SettingsMessages): string {
	switch (issue.code) {
		case "duplicate": return s.inputDuplicate + " #" + issue.previousLine;
		case "unknown": return s.inputUnknown;
		case "conflict": return s.inputConflict;
		case "reserved": return s.inputReserved;
		case "menu-only": return s.inputMenuOnly;
		case "invalid": return s.inputInvalid;
		default: return templateIssue(issue.code, s);
	}
}

export class InputModal extends Modal {
	constructor(
		app: App,
		private readonly settings: InputSettings,
		private readonly labels: SettingsMessages,
		private readonly save: (input: InputSettings) => Promise<void>,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl: root, labels: s, settings } = this;
		root.addClass("prismtex-input-editor");
		root.createEl("h2", { text: s.headingCustom });
		const legacy = settings.inputFormat === "legacy";
		if (legacy) root.createEl("p", { text: s.migration });
		const commands = this.area(s.customCommandsName, s.customCommandsDesc, settings.customCommands, 7);
		const examples = root.createEl("button", { text: s.addExamples });
		const builder = templateBuilder(root, s, commands, () => update());
		const keys = this.area(s.shortcutsName, s.shortcutsDesc, settings.customShortcuts, 3);

		const preview = root.createDiv({ cls: "prismtex-input-preview" });
		const query = preview.createEl("input", { attr: { placeholder: s.tryInput, "aria-label": s.tryInput } });
		const result = preview.createEl("code");
		const changes = root.createDiv({ cls: "prismtex-input-changes" });
		const status = root.createDiv({ attr: { "aria-live": "polite" } });
		const actions = new Setting(root);
		const original = originalInput(settings);
		let restoring = false;
		let saving = false;
		let catalog: LatexCatalog;
		let draft: InputSettings;

		const previewInput = () => {
			const key = query.value.trim();
			const entry = key.startsWith("\\")
				? catalog.search("command", key.slice(1), 1)[0]
				: catalog.quickEntry(key);
			result.setText(key ? (entry ? entry.id + " → " + entry.insert : "—") : "");
		};

		if (original && !legacy) actions.addButton(button => button.setButtonText(s.restoreInput).onClick(() => {
			if (saving) return;
			restoring = !restoring;
			button.setButtonText(restoring ? s.cancelInput : s.restoreInput);
			update();
		}));
		const apply = actions.controlEl.createEl("button", { cls: "mod-cta" });

		const update = () => {
			// A textarea normalizes CRLF even when untouched. Keep the saved spelling.
			const raw = commands.value === settings.customCommands.replace(/\r\n?/g, "\n")
				? settings.customCommands : commands.value;
			draft = restoring && original ? original : inputDraft(settings, raw, keys.value);
			catalog = new LatexCatalog(draft);
			commands.disabled = keys.disabled = restoring || saving;
			builder.panel.hidden = restoring || saving;
			examples.disabled = restoring || saving || commands.value.trim().length > 0;
			apply.setText(restoring ? s.confirmRestore : s.applyInput);
			apply.disabled = saving || (!restoring && (!catalog.valid || builder.pending()));
			changes.empty();
			if (restoring) changes.createEl("pre", { text: draft.customCommands || "—" });
			if (legacy) {
				for (const { line, oldRule, newRule } of ruleChanges(settings.customCommands, raw)) {
					changes.createEl("pre", { text: "#" + line + "  − " + describe(oldRule) + "\n    + " + describe(newRule) });
				}
			}
			this.diagnostics(status, catalog);
			if (!restoring && builder.pending()) {
				status.createDiv({ text: s.pendingTemplate, cls: "prismtex-input-info" });
			}
			previewInput();
		};

		examples.addEventListener("click", () => {
			commands.value = EXAMPLE_COMMANDS;
			update();
		});
		query.addEventListener("input", previewInput);
		commands.addEventListener("input", update);
		keys.addEventListener("input", update);
		apply.addEventListener("click", () => {
			if (apply.disabled) return;
			saving = true;
			update();
			void this.save(draft).then(() => this.close(), () => {
				saving = false;
				update();
				status.createDiv({ text: s.saveFailed, cls: "prismtex-input-error" });
			});
		});
		update();
	}

	private diagnostics(status: HTMLElement, catalog: LatexCatalog) {
		const s = this.labels;
		status.empty();
		for (const { line, target } of catalog.overrides) {
			status.createDiv({ text: s.customCommandsName + " #" + line + " · " + s.overrideTarget + " " + target,
				cls: "prismtex-input-info" });
		}
		const groups = [[s.customCommandsName, catalog.issues], [s.shortcutsName, catalog.shortcutIssues]] as const;
		for (const [label, issues] of groups) {
			for (const issue of issues) {
				status.createDiv({ text: label + " #" + issue.line + " · " + issueMessage(issue, s),
					cls: issue.code === "menu-only" ? "prismtex-input-info" : "prismtex-input-error" });
			}
		}
	}

	private area(label: string, help: string, value: string, rows: number) {
		const group = this.contentEl.createEl("label");
		group.createEl("strong", { text: label });
		group.createDiv({ cls: "setting-item-description", text: help });
		const field = group.createEl("textarea", { cls: "prismtex-custom-textarea" });
		field.rows = rows;
		field.spellcheck = false;
		field.value = value;
		return field;
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
