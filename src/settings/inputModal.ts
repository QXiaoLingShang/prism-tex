import { Modal, Setting, type App } from "obsidian";
import { LatexCatalog } from "../catalog/latexCatalog";
import type { CatalogInput } from "../catalog/types";
import type { SettingsMessages } from "../i18n/messages";
import { EXAMPLE_COMMANDS } from "./settings";
import { templateBuilder } from "./templateBuilder";

export class InputModal extends Modal {
	constructor(
		app: App,
		private readonly settings: CatalogInput,
		private readonly labels: SettingsMessages,
		private readonly save: (input: CatalogInput) => Promise<void>,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl: root, labels: s, settings } = this;
		root.addClass("prismtex-input-editor");
		root.createEl("h2", { text: s.headingCustom });
		const commands = this.area(s.customCommandsName, s.customCommandsDesc, settings.customCommands, 7);
		const examples = root.createEl("button", { text: s.addExamples });
		const builder = templateBuilder(root, s, commands, () => updateStatus(), () => update());
		const keys = this.area(s.shortcutsName, s.shortcutsDesc, settings.customShortcuts, 3);

		const preview = root.createDiv({ cls: "prismtex-input-preview" });
		const query = preview.createEl("input", { attr: { placeholder: s.tryInput, "aria-label": s.tryInput } });
		const result = preview.createEl("code");
		const status = root.createDiv({ cls: "prismtex-input-error", attr: { "aria-live": "polite" } });
		const apply = new Setting(root).controlEl.createEl("button", { cls: "mod-cta", text: s.applyInput });
		const messages = {
			invalid: s.inputInvalid, conflict: s.inputConflict, unknown: s.inputUnknown, placeholder: s.inputPlaceholder,
		};
		let saving = false;
		let catalog: LatexCatalog;
		let draft: CatalogInput;

		const previewInput = () => {
			const key = query.value.trim();
			const entry = key.startsWith("\\")
				? catalog.search("command", key.slice(1), 1)[0]
				: catalog.quickEntry(key);
			result.setText(key ? (entry ? entry.id + " → " + entry.insert : "—") : "");
		};

		const updateStatus = () => {
			commands.disabled = keys.disabled = saving;
			builder.panel.hidden = saving;
			examples.disabled = saving || !!commands.value.trim();
			const issue = catalog.issue;
			const label = issue?.field === "commands" ? s.customCommandsName : s.shortcutsName;
			const message = builder.message || (issue ? label + " #" + issue.line + " · " + messages[issue.code] : "");
			status.setText(message);
			apply.disabled = saving || !catalog.valid || !!builder.message;
		};

		const update = () => {
			draft = { customCommands: commands.value, customShortcuts: keys.value };
			catalog = new LatexCatalog(draft);
			updateStatus();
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
			updateStatus();
			void this.save(draft).then(() => this.close(), () => {
				saving = false;
				updateStatus();
				status.setText(s.saveFailed);
			});
		});
		update();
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
