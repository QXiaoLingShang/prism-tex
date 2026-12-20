// @vitest-environment jsdom
import { describe, expect, test, vi } from "vitest";
import { mountEditor } from "../../support/view.helper.ts";

describe("Idle structure diagnostics", () => {
	test("waits for idle input and removes the underline on correction", async () => {
		const e = mountEditor();
		const underline = () => e.view.dom.querySelector(".prismtex-structure-error");
		e.type("x}");
		await vi.advanceTimersByTimeAsync(500);
		e.type("y");
		await vi.advanceTimersByTimeAsync(599);
		expect(underline()).toBeNull();
		await vi.advanceTimersByTimeAsync(1);
		expect(underline()?.textContent).toBe("}");
		e.view.dispatch({ changes: { from: 2, to: 3 } });
		expect(underline()).toBeNull();
	});

	test("destroy cancels the pending diagnostic dispatch", async () => {
		const e = mountEditor();
		e.type("x}");
		const dispatch = vi.spyOn(e.view, "dispatch");
		e.destroy();
		await vi.advanceTimersByTimeAsync(700);
		expect(dispatch).not.toHaveBeenCalled();
	});
});
