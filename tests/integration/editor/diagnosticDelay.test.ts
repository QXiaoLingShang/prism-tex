// @vitest-environment jsdom
import { describe, expect, test, vi } from "vitest";
import { mountEditor } from "../../support/view.helper.ts";

describe("Idle structure diagnostics", () => {
	test("a multiline block clears its missing-end marker on correction and on leaving the block", async () => {
		const e = mountEditor();
		const doc = "$$\n\\begin{matrix}\nx & y\n$$\nText";
		const cursor = doc.indexOf("y") + 1;
		const underline = () => e.view.dom.querySelector(".prismtex-structure-error");
		e.view.dispatch({ changes: { from: 0, to: e.view.state.doc.length, insert: doc }, selection: { anchor: cursor } });
		await vi.advanceTimersByTimeAsync(599);
		expect(underline()).toBeNull();
		await vi.advanceTimersByTimeAsync(1);
		expect(underline()?.textContent).toBe("\\begin{matrix}");
		e.view.dispatch({ selection: { anchor: doc.length } });
		expect(underline()).toBeNull();
		e.view.dispatch({ selection: { anchor: cursor } });
		await vi.advanceTimersByTimeAsync(600);
		expect(underline()?.textContent).toBe("\\begin{matrix}");
		e.type("\n\\end{matrix}");
		expect(underline()).toBeNull();
		await vi.advanceTimersByTimeAsync(600);
		expect(underline()).toBeNull();
	});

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
