// @vitest-environment jsdom
import { describe, expect, test, vi } from "vitest";
import { renderMath } from "../../support/obsidian.mock.ts";
import { find } from "../../support/dom.helper.ts";
import { mountEditor } from "../../support/view.helper.ts";

describe("Editor placements", () => {
	test("an editor resize or destroy cannot clear a different editor's preview", async () => {
		const first = mountEditor();
		const a = find(".prismtex-preview-card");
		const second = mountEditor();
		const b = Array.from(document.querySelectorAll(".prismtex-preview-card")).find(el => el !== a)!;
		first.type("a");
		second.type("b");
		await vi.advanceTimersByTimeAsync(48);
		expect(a.textContent).toContain("a");
		expect(b.textContent).toContain("b");
		first.scroller.mockReturnValue(new DOMRect());
		window.dispatchEvent(new Event("resize"));
		await vi.advanceTimersByTimeAsync(48);
		expect(a.classList.contains("is-hidden")).toBe(true);
		expect(b.classList.contains("is-hidden")).toBe(false);
		first.destroy();
		expect(a.isConnected).toBe(false);
		expect(b.isConnected).toBe(true);
	});

	test.each([true, false])("a clipped detail pane restores live math and resizing back hides it (avoid %s)", async avoid => {
		const e = mountEditor();
		e.settings.avoidMathBlocks = avoid;
		e.type("\\fra");
		const card = find(".prismtex-preview-card");
		const detail = find(".prismtex-suggest-detail-panel");
		await vi.advanceTimersByTimeAsync(48);
		expect(detail.classList.contains("is-hidden")).toBe(false);
		expect(card.classList.contains("is-hidden")).toBe(true);
		e.scroller.mockReturnValue(new DOMRect(0, 0, 320, 470));
		e.caret.mockReturnValue(new DOMRect(100, 222, 1, 18));
		window.dispatchEvent(new Event("resize"));
		await vi.advanceTimersByTimeAsync(80);
		expect(detail.classList.contains("is-hidden")).toBe(true);
		expect(find(".prismtex-suggest-root").classList.contains("is-hidden")).toBe(false);
		expect(card.classList.contains("is-hidden")).toBe(false);
		expect(find(".prismtex-preview-body").textContent).toBe("\\fra");
		e.scroller.mockReturnValue(new DOMRect(0, 0, 960, 680));
		window.dispatchEvent(new Event("resize"));
		await vi.advanceTimersByTimeAsync(48);
		expect(card.classList.contains("is-hidden")).toBe(true);
		expect(detail.classList.contains("is-hidden")).toBe(false);
	});

	test("surrounding math retains the live card even when the detail fits", async () => {
		const e = mountEditor();
		e.type("x+\\fra");
		await vi.advanceTimersByTimeAsync(48);
		expect(find(".prismtex-preview-card").classList.contains("is-hidden")).toBe(false);
		expect(find(".prismtex-suggest-detail-panel").classList.contains("is-hidden")).toBe(false);
	});

	test("a failed detail render cannot suppress the live card", async () => {
		const e = mountEditor();
		renderMath.mockImplementationOnce(() => { throw new Error("invalid detail"); });
		e.type("\\fra");
		await vi.advanceTimersByTimeAsync(48);
		expect(find(".prismtex-suggest-detail-panel").classList.contains("is-hidden")).toBe(false);
		expect(find(".prismtex-preview-card").classList.contains("is-hidden")).toBe(false);
		expect(find(".prismtex-preview-body").textContent).toBe("\\fra");
	});

	test("text after the command keeps the full preview", async () => {
		const e = mountEditor();
		e.view.dispatch({ changes: { from: 1, insert: "+y" }, selection: { anchor: 1 } });
		e.type("\\fra");
		await vi.advanceTimersByTimeAsync(48);
		expect(find(".prismtex-suggest-detail-panel").classList.contains("is-hidden")).toBe(false);
		expect(find(".prismtex-preview-body").textContent).toBe("\\fra+y");
	});
});
