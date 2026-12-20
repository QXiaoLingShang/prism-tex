// @vitest-environment jsdom
import { describe, expect, test, vi } from "vitest";
import { getMessages } from "../../../fixtures/locales.ts";
import { find } from "../../../support/dom.helper.ts";
import { mountEditor } from "../../../support/view.helper.ts";
import { Notice, renderMath } from "../../../support/obsidian.mock.ts";

describe("Inline preview overlay", () => {
	test("renders only the latest source and copies it only on a user click", async () => {
		const e = mountEditor();
		const writeText = vi.fn().mockResolvedValue(undefined);
		vi.stubGlobal("navigator", { clipboard: { writeText } });
		e.settings.avoidMathBlocks = true;
		e.type("x");
		e.type("+1");
		await vi.advanceTimersByTimeAsync(32);
		expect(renderMath).toHaveBeenCalledExactlyOnceWith("x+1", false);
		expect(find(".prismtex-preview-body").textContent).toBe("x+1");
		expect(find(".prismtex-preview-card").classList.contains("is-hidden")).toBe(false);
		expect(writeText).not.toHaveBeenCalled();
		find(".prismtex-preview-copy").click();
		await Promise.resolve();
		expect(writeText).toHaveBeenCalledExactlyOnceWith("x+1");
		expect(Notice).toHaveBeenCalledWith(getMessages("en").noticeCopied);
		e.destroy();
		expect(document.querySelector(".prismtex-preview-card")).toBeNull();
	});

	test("a renderer exception leaves readable source and a later valid edit recovers", async () => {
		const e = mountEditor();
		renderMath.mockImplementationOnce(() => { throw new Error("broken formula"); });
		e.type("x");
		await vi.advanceTimersByTimeAsync(32);
		const card = find(".prismtex-preview-card");
		expect(card.classList.contains("is-error")).toBe(true);
		expect(find(".prismtex-preview-error-text").textContent).toBe("x");
		e.type("y");
		await vi.advanceTimersByTimeAsync(32);
		expect(card.classList.contains("is-error")).toBe(false);
		expect(find(".prismtex-preview-body").textContent).toBe("xy");
		e.scroller.mockReturnValue(new DOMRect());
		window.dispatchEvent(new Event("resize"));
		await vi.advanceTimersByTimeAsync(32);
		expect(card.classList.contains("is-hidden")).toBe(true);
	});

	test("destroy before the render promise resolves prevents late rendering", async () => {
		const e = mountEditor();
		e.type("a");
		e.destroy();
		await vi.advanceTimersByTimeAsync(1000);
		expect(renderMath).not.toHaveBeenCalled();
		expect(document.querySelector(".prismtex-preview-card")).toBeNull();
	});

	test("clipboard rejection shows a localized failure without changing the document", async () => {
		const e = mountEditor();
		vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
		e.type("x");
		await vi.advanceTimersByTimeAsync(48);
		find(".prismtex-preview-copy").click();
		await Promise.resolve();
		expect(Notice).toHaveBeenCalledWith(getMessages("en").copyFailed);
		expect(e.view.state.sliceDoc()).toBe("$x $");
	});
});
