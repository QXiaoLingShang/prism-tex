// @vitest-environment jsdom
import { MathRenderer } from "../../../../src/ui/mathRenderer.ts";
import { describe, expect, test } from "vitest";
import { rulePreview } from "../../../../src/settings/rules/rulePreview.ts";
import { getMessages } from "../../../fixtures/locales.ts";
import { renderMath } from "../../../support/obsidian.mock.ts";
import { find } from "../../../support/dom.helper.ts";

describe("Rule preview", () => {
	test("delayed math rendering ignores superseded and detached targets", async () => {
		const renderer = new MathRenderer();
		const labels = getMessages("en").settings;
		const active = rulePreview(document.body, labels, renderer);
		const detached = rulePreview(document.createElement("div"), labels, renderer);
		active.show("old", "A");
		active.show("new", "B");
		detached.show("removed", "C");
		await renderer.ensureReady();
		expect(renderMath).toHaveBeenCalledExactlyOnceWith("new", true);
		expect(find(".prismtex-rule-math").textContent).toBe("new");
		expect(find(".prismtex-rule-output code").textContent).toBe("B");
		active.show();
		expect(find(".prismtex-rule-math").textContent).toBe(labels.noMatch);
		expect(find(".prismtex-rule-output code").hidden).toBe(true);
	});
});
