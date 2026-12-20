import { Modal, Scope, setIcon, type App } from "obsidian";
import { commandAtLine } from "../../catalog/custom/rules";
import { LatexCatalog } from "../../catalog/latexCatalog";
import type { CatalogInput } from "../../catalog/types";
import type { SettingsMessages } from "../../i18n/messages";
import { createRuleHelp, type RulePage } from "./ruleGuide";
import { ruleMessage } from "./ruleMessage";
import type { MathRenderer } from "../../ui/mathRenderer";
import { rulePreview } from "./rulePreview";
import { DERIVATIVE, EXAMPLE_COMMANDS, type PrismTexSettings } from "../schema";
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
	private dismissHelp?: () => boolean;

	constructor(
		app: App,
		private readonly settings: CatalogInput & Pick<PrismTexSettings, "enableQuickInput">,
		private readonly labels: SettingsMessages,
		private readonly save: (input: CatalogInput) => Promise<void>,
		private readonly renderer: MathRenderer,
	) {
		super(app);
		// Dismiss visible help before the modal handles Escape.
		this.scope = new Scope(this.scope);
		this.scope.register([], "Escape", event => {
			if (!event.isComposing && !event.repeat && !this.dismissHelp?.()) this.close();
			return false;
		});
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
		const guide = createRuleHelp(left, s);
		this.dismissHelp = guide.dismiss;
		const commands = ruleArea(left, s.customCommandsName, settings.customCommands, "\\dv = " + DERIVATIVE + "\n\\R = \\mathbb{R}");
		const shortcuts = ruleArea(left, s.shortcutsName, settings.customShortcuts, "qq = frac\nff = dfrac");
		const examples = guide.row.createEl("button", { text: s.addExamples, cls: "prismtex-examples" });
		const builder = templateBuilder(left, s, () => refresh(), rule => {
			const field = commands.field;
			if (rule) {
				field.value += (field.value && !field.value.endsWith("\n") ? "\n" : "") + rule;
				commands.refresh();
				update();
			}
			select("commands");
			if (rule) {
				field.scrollTop = field.scrollHeight;
				field.scrollLeft = 0;
			}
		});
		const preview = rulePreview(layout, s, this.renderer);
		const footer = root.createDiv("prismtex-rule-footer");
		const status = footer.createDiv({ cls: "prismtex-input-error", attr: { "aria-live": "polite" } });
		const cancel = footer.createEl("button", { text: s.cancel });
		const apply = footer.createEl("button", { cls: "mod-cta", text: s.applyInput });
		let saving = false;
		let page: RulePage = "commands";
		let draft: CatalogInput = { customCommands: commands.field.value, customShortcuts: shortcuts.field.value };
		let catalog = new LatexCatalog(draft);

		function showTarget() {
			if (page === "template") {
				preview.show(builder.draft.preview, builder.draft.template, s.emptyTemplate);
				return;
			}
			const key = preview.query.value.trim();
			const entry = catalog.previewEntry(key);
			const shortcut = page === "shortcuts" && !key.startsWith("\\");
			preview.binding.hidden = !shortcut || (!entry && settings.enableQuickInput);
			if (shortcut) {
				preview.binding.setText(settings.enableQuickInput
					? key + " + Tab → " + (entry?.label ?? "")
					: s.quickInputOff);
			}
			preview.show(entry?.preview, entry?.insert, catalog.isShortcutDisabled(key) ? s.disabledShortcut : s.noMatch);
		}

		function refresh() {
			const building = page === "template";
			const issue = catalog.issue;
			const label = issue?.field === "commands" ? s.customCommandsName : s.shortcutsName;
			const message = issue ? label + " #" + issue.line + " · " + ruleMessage(s, issue.code) : "";
			status.setText(building ? builder.draft.message : message);
			cancel.hidden = apply.hidden = preview.query.hidden = building;
			footer.hidden = building && !builder.draft.message;
			examples.hidden = page !== "commands" || !!commands.field.value.trim();
			commands.field.disabled = shortcuts.field.disabled = add.disabled = examples.disabled = saving;
			cancel.disabled = saving;
			apply.disabled = saving || building || !catalog.valid;
			showTarget();
		}

		function followLine() {
			const field = page === "shortcuts" ? shortcuts.field : commands.field;
			if (!field.value.trim()) {
				preview.query.value = page === "commands" ? "\\frac" : "ff";
				return;
			}
			const line = field.value.slice(0, field.selectionStart).split("\n").length;
			if (catalog.issue?.field === page && catalog.issue.line === line) {
				// Do not present an old built-in binding as the result of a broken override.
				preview.query.value = "";
			} else if (page === "commands") {
				const name = commandAtLine(field.value, line);
				preview.query.value = name ? "\\" + name : "";
			} else {
				const source = field.value.split("\n")[line - 1] ?? "";
				preview.query.value = /^\s*([^#\s=]+)\s*=/.exec(source)?.[1] ?? "";
			}
		}

		function update() {
			draft = { customCommands: commands.field.value, customShortcuts: shortcuts.field.value };
			catalog = new LatexCatalog(draft);
			if (page !== "template") followLine();
			refresh();
		}

		function select(next: RulePage) {
			page = next;
			const keys = page === "shortcuts";
			const building = page === "template";
			titleEl.setText(building ? s.addTemplate : s.ruleTitle);
			builder.panel.hidden = !building;
			tabs.hidden = building;
			add.hidden = page !== "commands";
			preview.legend.hidden = keys;
			preview.binding.hidden = true;
			commands.panel.hidden = keys || building;
			shortcuts.panel.hidden = !keys || building;
			commandsTab.setAttribute("aria-pressed", String(!keys));
			keysTab.setAttribute("aria-pressed", String(keys));
			guide.select(page);
			if (building) builder.name.focus();
			else {
				(keys ? shortcuts : commands).field.focus();
				followLine();
			}
			refresh();
		}

		commandsTab.addEventListener("click", () => select("commands"));
		keysTab.addEventListener("click", () => select("shortcuts"));
		add.addEventListener("click", () => select("template"));
		examples.addEventListener("click", () => {
			commands.field.value = EXAMPLE_COMMANDS;
			const start = EXAMPLE_COMMANDS.lastIndexOf("\n") + 1;
			commands.field.setSelectionRange(start, start);
			commands.refresh();
			update();
			commands.field.focus();
		});
		preview.query.addEventListener("input", showTarget);
		for (const { field } of [commands, shortcuts]) {
			field.addEventListener("input", update);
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
		select(catalog.issue?.field === "shortcuts" ? "shortcuts" : "commands");
	}

	onClose(): void {
		this.dismissHelp = undefined;
		this.contentEl.empty();
	}
}
