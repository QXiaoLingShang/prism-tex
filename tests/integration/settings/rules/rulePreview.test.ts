// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { rulePreview } from "../../../../src/settings/rules/rulePreview.ts";
import { getMessages } from "../../../fixtures/locales.ts";
import { ensureMathJaxReady } from "../../../../src/ui/mathRenderer.ts";
import { renderMath } from "../../../support/obsidian.mock.ts";
import { find } from "../../../support/dom.helper.ts";

describe("Rule preview", () => {
	test("delayed math rendering ignores superseded and detached targets", async () => {
		const labels = getMessages("en").settings;
		const active = rulePreview(document.body, labels);
		const detached = rulePreview(document.createElement("div"), labels);
		active.show("old", "A");
		active.show("new", "B");
		detached.show("removed", "C");
		await ensureMathJaxReady();
		expect(renderMath).toHaveBeenCalledExactlyOnceWith("new", true);
		expect(find(".prismtex-rule-math").textContent).toBe("new");
		expect(find(".prismtex-rule-output code").textContent).toBe("B");
		active.show();
		expect(find(".prismtex-rule-math").textContent).toBe(labels.noMatch);
		expect(find(".prismtex-rule-output code").hidden).toBe(true);
	});
});
