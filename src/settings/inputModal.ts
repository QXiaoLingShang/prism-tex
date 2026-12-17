import { Modal, setIcon, type App } from "obsidian";
import { commandAtLine } from "../catalog/customRules";
import { LatexCatalog } from "../catalog/latexCatalog";
import type { CatalogInput } from "../catalog/types";
import type { SettingsMessages } from "../i18n/messages";
import { ruleMessage } from "./ruleMessage";
import { rulePreview } from "./rulePreview";
import { EXAMPLE_COMMANDS } from "./settings";
import { templateBuilder } from "./templateBuilder";

function ruleArea(root: HTMLElement, label: string, value: string, placeholder: string) {
	const panel = root.createDiv("prismtex-rule-area");
	const lines = panel.createDiv({ cls: "prismtex-rule-lines", attr: { "aria-hidden": "true" } });
	const field = panel.createEl("textarea", { attr: { placeholder, "aria-label": label, wrap: "off" } });
	field.spellcheck = false;
	field.value = value;
	const refresh = () => {
		const count = field.value.split("\n").length;
		lines.setText(Array.from({ length: count }, (_, i) => i + 1).join("\n"));
		lines.scrollTop = field.scrollTop;
	};
	field.addEventListener("scroll", () => { lines.scrollTop = field.scrollTop; });
	field.addEventListener("input", refresh);
	refresh();
	return { panel, field, refresh };
}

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
		const { contentEl: root, titleEl, labels: s, settings } = this;
		this.modalEl.addClass("prismtex-rules-modal");
		root.addClass("prismtex-input-editor");
		const layout = root.createDiv("prismtex-rule-layout");
		const left = layout.createDiv("prismtex-rule-main");
		const tabs = left.createDiv("prismtex-rule-tabs");
		const tab = (label: string, icon: string) => {
			const button = tabs.createEl("button");
			setIcon(button.createSpan(), icon);
			button.createSpan({ text: label });
			return button;
		};
		const commandsTab = tab(s.customCommandsName, "terminal");
		const keysTab = tab(s.shortcutsName, "zap");
		const add = tab(s.addTemplate, "plus");
		const guide = left.createDiv("prismtex-rule-help");
		const help = guide.createSpan();
		const commands = ruleArea(left, s.customCommandsName, settings.customCommands, "\\dv = \\frac{d $1}{d $2}$0\n\\R = \\mathbb{R}");
		const shortcuts = ruleArea(left, s.shortcutsName, settings.customShortcuts, "qq = frac\nff = dfrac");
		const examples = guide.createEl("button", { text: s.addExamples, cls: "prismtex-examples" });
		const builder = templateBuilder(left, s, () => refresh(), rule => {
			const field = commands.field;
			if (rule) {
				field.value += (field.value && !field.value.endsWith("\n") ? "\n" : "") + rule;
				commands.refresh();
				update();
			}
			select(false);
			if (rule) {
				field.scrollTop = field.scrollHeight;
				field.scrollLeft = 0;
			}
		});
		const preview = rulePreview(layout, s);
		const footer = root.createDiv("prismtex-rule-footer");
		const status = footer.createDiv({ cls: "prismtex-input-error", attr: { "aria-live": "polite" } });
		const cancel = footer.createEl("button", { text: s.cancel });
		const apply = footer.createEl("button", { cls: "mod-cta", text: s.applyInput });
		let saving = false;
		let draft: CatalogInput = settings;
		let catalog = new LatexCatalog(draft);

		function showTarget() {
			if (!builder.panel.hidden) {
				preview.show(builder.draft.preview, builder.draft.template);
				return;
			}
			const entry = catalog.previewEntry(preview.query.value.trim());
			preview.show(entry?.preview, entry?.insert);
		}

		function refresh() {
			const building = !builder.panel.hidden;
			const issue = catalog.issue;
			const label = issue?.field === "commands" ? s.customCommandsName : s.shortcutsName;
			const message = issue ? label + " #" + issue.line + " · " + ruleMessage(s, issue.code) : "";
			status.setText(building ? builder.draft.message : message);
			cancel.hidden = apply.hidden = preview.query.hidden = building;
			footer.hidden = building && !builder.draft.message;
			examples.hidden = commands.panel.hidden || !!commands.field.value.trim();
			commands.field.disabled = shortcuts.field.disabled = add.disabled = examples.disabled = saving;
			cancel.disabled = saving;
			apply.disabled = saving || building || !catalog.valid;
			showTarget();
		}

		function followLine() {
			const field = commands.panel.hidden ? shortcuts.field : commands.field;
			const start = field.value.lastIndexOf("\n", field.selectionStart - 1) + 1;
			const name = field === commands.field
				? commandAtLine(field.value, field.value.slice(0, field.selectionStart).split("\n").length)
				: /^[ \t]*([^#\s=]+)[ \t]*=/.exec(field.value.slice(start))?.[1];
			if (name) preview.query.value = field === commands.field ? "\\" + name : name;
			else if (!field.value.trim()) preview.query.value = "ff";
		}

		function update() {
			draft = { customCommands: commands.field.value, customShortcuts: shortcuts.field.value };
			catalog = new LatexCatalog(draft);
			refresh();
		}

		function select(keys: boolean, building = false) {
			titleEl.setText(building ? s.addTemplate : s.ruleTitle);
			builder.panel.hidden = !building;
			tabs.hidden = guide.hidden = building;
			commands.panel.hidden = keys || building;
			shortcuts.panel.hidden = !keys || building;
			commandsTab.setAttribute("aria-pressed", String(!keys));
			keysTab.setAttribute("aria-pressed", String(keys));
			help.setText(keys ? s.shortcutsDesc : s.customCommandsDesc);
			if (building) builder.name.focus();
			else {
				(keys ? shortcuts : commands).field.focus();
				followLine();
			}
			refresh();
		}

		commandsTab.addEventListener("click", () => select(false));
		keysTab.addEventListener("click", () => select(true));
		add.addEventListener("click", () => select(false, true));
		examples.addEventListener("click", () => {
			commands.field.value = EXAMPLE_COMMANDS;
			const start = EXAMPLE_COMMANDS.lastIndexOf("\n") + 1;
			commands.field.setSelectionRange(start, start);
			commands.refresh();
			followLine();
			update();
			commands.field.focus();
		});
		preview.query.addEventListener("input", showTarget);
		for (const { field } of [commands, shortcuts]) {
			field.addEventListener("input", () => { followLine(); update(); });
			const trackCursor = () => { followLine(); showTarget(); };
			field.addEventListener("click", trackCursor);
			field.addEventListener("keyup", event => {
				if (event.key.startsWith("Arrow") || event.key === "Home" || event.key === "End") trackCursor();
			});
		}
		cancel.addEventListener("click", () => this.close());
		apply.addEventListener("click", () => {
			if (apply.disabled) return;
			saving = true;
			refresh();
			void this.save(draft).then(() => this.close(), () => {
				saving = false;
				refresh();
				status.setText(s.saveFailed);
			});
		});
		select(catalog.issue?.field === "shortcuts");
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
