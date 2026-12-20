// @vitest-environment jsdom
import { MathRenderer } from "../../../../src/ui/mathRenderer.ts";
import { describe, expect, test, vi } from "vitest";
import { InputModal } from "../../../../src/settings/rules/inputModal.ts";
import { DEFAULT_SETTINGS } from "../../../../src/settings/schema.ts";
import { getMessages } from "../../../fixtures/locales.ts";
import { host } from "../../../support/host.helper.ts";
import { fill, find } from "../../../support/dom.helper.ts";

const labels = getMessages("en").settings;

function openRules() {
	const save = vi.fn<ConstructorParameters<typeof InputModal>[3]>().mockResolvedValue(undefined);
	const modal = new InputModal(host().app, { ...DEFAULT_SETTINGS }, labels, save, new MathRenderer());
	modal.open();
	const commands = find<HTMLTextAreaElement>(".prismtex-rule-area textarea");
	const apply = find<HTMLButtonElement>(".prismtex-rule-footer .mod-cta");
	return { modal, commands, apply, save };
}

describe("Custom input dialog", () => {
	test("invalid overrides hide stale previews and a failed save can be retried", async () => {
		const { modal, commands, apply, save } = openRules();
		fill(commands, "# a\nfrac =");
		expect(apply.disabled).toBe(true);
		expect(find(".prismtex-input-error").textContent).toContain("#2");
		expect(find(".prismtex-rule-math").textContent).toBe(labels.noMatch);
		apply.click();
		expect(save).not.toHaveBeenCalled();
		fill(commands, "dv = D");
		expect(find(".prismtex-rule-math").textContent).toBe("D");
		save.mockRejectedValueOnce(new Error("disk full"));
		apply.click();
		expect(commands.disabled).toBe(true);
		await Promise.resolve();
		expect(find(".prismtex-input-error").textContent).toBe(labels.saveFailed);
		expect(apply.disabled).toBe(false);
		apply.click();
		await Promise.resolve();
		expect(save).toHaveBeenLastCalledWith({ customCommands: "dv = D", customShortcuts: "" });
		expect(modal.contentEl.childElementCount).toBe(0);
		expect(modal.modalEl.isConnected).toBe(false);
	});

	test("template numbering is explicit, invalid drafts are blocked and insertion resets the builder", () => {
		const { commands, apply } = openRules();
		find(".prismtex-rule-tabs button:last-child").click();
		const name = find<HTMLInputElement>(".prismtex-template input");
		const body = find<HTMLTextAreaElement>(".prismtex-template textarea");
		const mode = find<HTMLSelectElement>(".prismtex-template select");
		const add = find<HTMLButtonElement>(".prismtex-template .mod-cta");
		expect(document.activeElement).toBe(name);
		expect(apply.hidden).toBe(true);
		fill(name, "dv");
		mode.value = "zero";
		mode.dispatchEvent(new Event("change"));
		fill(body, "$0+$0");
		expect(add.disabled).toBe(true);
		fill(body, "\\frac{$0}{$1}$2");
		expect(find(".prismtex-rule-output code").textContent).toBe("\\frac{$1}{$2}$0");
		add.click();
		expect(commands.value).toContain("\\frac{$1}{$2}$0");
		expect(apply.disabled).toBe(false);
		expect(mode.value).toBe("native");
		expect(body.value).toBe("");
	});

	test("shortcut previews distinguish disabled and assigned targets", () => {
		openRules();
		find(".prismtex-rule-tabs button:nth-child(2)").click();
		const shortcuts = find<HTMLTextAreaElement>(".prismtex-rule-area:not([hidden]) textarea");
		fill(shortcuts, "ff = -");
		expect(find(".prismtex-rule-math").textContent).toBe(labels.disabledShortcut);
		fill(shortcuts, "qq = frac");
		expect(find(".prismtex-rule-binding").textContent).toContain("qq + Tab");
		expect(find(".prismtex-rule-output code").textContent).toContain("\\frac");
	});
});
