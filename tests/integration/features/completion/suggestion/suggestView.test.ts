// @vitest-environment jsdom
import { describe, expect, test, vi } from "vitest";
import { redo, undo } from "@codemirror/commands";
import { suggestPlacement } from "../../../../../src/ui/floatingRegistry.ts";
import { tabStopsField } from "../../../../../src/features/navigation/tabStopState.ts";
import { visibleMenu } from "../../../../../src/features/completion/completionState.ts";
import { find } from "../../../../support/dom.helper.ts";
import { mountEditor } from "../../../../support/view.helper.ts";

describe("Suggestion list and detail pane", () => {
	test("highlights the match, exposes a decorative suffix and toggles details without editing", () => {
		const e = mountEditor();
		e.type("\\fra");
		const row = find(".prismtex-suggest-row.focused");
		expect(find(".prismtex-suggest-label", row).textContent).toBe("\\frac{}{}");
		expect(find(".prismtex-suggest-match", row).textContent).toContain("fra");
		const ghost = find(".prismtex-ghost-text");
		expect(ghost.getAttribute("aria-hidden")).toBe("true");
		expect(ghost.textContent).toContain("c");
		expect(find(".prismtex-detail-desc").textContent).toBe("Fraction");
		expect(find(".prismtex-quick-hint").textContent).toContain("ff");
		const panel = find(".prismtex-suggest-detail-panel");
		find(".prismtex-detail-close").click();
		expect(panel.classList.contains("is-hidden")).toBe(true);
		find(".prismtex-status-action").click();
		expect(panel.classList.contains("is-hidden")).toBe(false);
		expect(e.view.state.sliceDoc()).toBe("$\\fra $");
		expect(e.bind).toHaveBeenCalledTimes(1);
	});

	test("click acceptance is one undoable edit and releases the temporary shortcut", () => {
		const e = mountEditor();
		e.type("\\fra");
		const before = e.view.state.selection;
		find(".prismtex-suggest-row.focused").click();
		expect(e.view.state.sliceDoc()).toBe("$\\frac{}{} $");
		expect(e.view.state.selection.main.head).toBe(7);
		expect(e.unbind).toHaveBeenCalledTimes(1);
		expect(visibleMenu(e.view.state)).toBeFalsy();
		expect(undo(e.view)).toBe(true);
		expect(e.view.state.sliceDoc()).toBe("$\\fra $");
		expect(e.view.state.selection.eq(before)).toBe(true);
		expect(e.view.state.field(tabStopsField)).toBeNull();
		expect(redo(e.view)).toBe(true);
		expect(e.view.state.sliceDoc()).toBe("$\\frac{}{} $");
	});

	test("pointer selection updates focus and the status bar accepts the chosen row", () => {
		const e = mountEditor();
		e.type("\\f");
		const row = find(".prismtex-suggest-row:not(.focused)");
		row.dispatchEvent(new MouseEvent("mousemove", { clientX: 10, clientY: 20 }));
		expect(row.classList.contains("focused")).toBe(true);
		const label = find(".prismtex-suggest-label", row).textContent;
		find(".prismtex-status-hint").click();
		expect(e.view.state.sliceDoc()).toContain(label?.split("{")[0]);
		expect(e.unbind).toHaveBeenCalledOnce();
	});

	test("closing tags show surrounding context without trying to render a standalone end tag", () => {
		const e = mountEditor();
		e.type("\\begin{matrix}x\\end{");
		expect(find(".prismtex-detail-type").textContent).toContain("matrix");
		expect(document.querySelector(".prismtex-detail-docs")).toBeNull();
		expect(document.querySelector(".prismtex-quick-hint")).toBeNull();
	});

	test("a clipped editor or offscreen caret must not leave the menu visible", async () => {
		const e = mountEditor();
		e.type("\\fra");
		const root = find(".prismtex-suggest-root");
		e.scroller.mockReturnValue(new DOMRect(0, 0, 30, 500));
		await vi.advanceTimersByTimeAsync(32);
		expect(root.classList.contains("is-hidden")).toBe(true);
		e.scroller.mockReturnValue(new DOMRect(0, 0, 800, 200));
		window.dispatchEvent(new Event("resize"));
		await vi.advanceTimersByTimeAsync(32);
		expect(root.classList.contains("is-hidden")).toBe(true);
		expect(suggestPlacement.get(e.view)).toBeNull();
	});

	test("layout follows the caret, clears stale placement and cancels pending work on destroy", async () => {
		const e = mountEditor();
		e.type("\\fra");
		await vi.advanceTimersByTimeAsync(32);
		const root = find(".prismtex-suggest-root");
		const list = find(".prismtex-suggest-list-panel");
		const detail = find(".prismtex-suggest-detail-panel");
		expect(root.classList.contains("is-hidden")).toBe(false);
		expect(parseFloat(list.style.top)).toBeGreaterThan(318);
		expect(parseFloat(detail.style.left)).toBeGreaterThan(parseFloat(list.style.left));
		expect(suggestPlacement.get(e.view)?.right).toBeGreaterThan(parseFloat(detail.style.left));
		e.caret.mockReturnValue(null);
		window.dispatchEvent(new Event("resize"));
		await vi.advanceTimersByTimeAsync(32);
		expect(root.classList.contains("is-hidden")).toBe(true);
		expect(suggestPlacement.get(e.view)).toBeNull();
		e.view.scrollDOM.dispatchEvent(new Event("scroll"));
		e.destroy();
		await vi.advanceTimersByTimeAsync(32);
		expect(root.isConnected).toBe(false);
		expect(e.unbind).toHaveBeenCalledOnce();
	});
});
