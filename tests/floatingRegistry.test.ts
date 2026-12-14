import assert from "node:assert/strict";
import test from "node:test";
import type { EditorView } from "@codemirror/view";
import { previewPlacement, registerPopupPeek, suggestPlacement } from "../src/editor/floatingRegistry.ts";

test("Ctrl peek restores on release, chord, focus loss and disposal", () => {
	const win = new EventTarget();
	let pending: (() => void) | undefined;
	Object.assign(win, {
		setTimeout(fn: () => void) { pending = fn; return 1; },
		clearTimeout() { pending = undefined; },
	});
	const editor = new EventTarget();
	const view = { contentDOM: editor, dom: { ownerDocument: { defaultView: win } } };
	const classes = new Set<string>();
	const popup = {
		hasClass: (cls: string) => classes.has(cls),
		addClass: (cls: string) => classes.add(cls),
		removeClass: (cls: string) => classes.delete(cls),
	};
	const dispose = registerPopupPeek(view as unknown as EditorView, popup as unknown as HTMLElement);
	const down = (key: string) => editor.dispatchEvent(Object.assign(new Event("keydown"), { key }));
	const release = () => win.dispatchEvent(Object.assign(new Event("keyup"), { key: "Control" }));
	const hidden = () => classes.has("prismtex-peeking");
	function hold() {
		down("Control");
		assert.ok(!hidden());
		pending?.();
		assert.ok(hidden());
	}
	down("Control");
	down(" ");
	pending?.();
	assert.ok(!hidden());
	release();
	hold();
	release();
	assert.ok(!hidden());
	hold();
	down("i");
	assert.ok(!hidden());
	hold();
	win.dispatchEvent(new Event("blur"));
	assert.ok(!hidden());
	hold();
	dispose();
	assert.ok(!hidden());
	down("Control");
	assert.equal(pending, undefined);
});

test("preview placement changes refresh only their own editor and clear when hidden", () => {
	const first = {} as EditorView;
	const second = {} as EditorView;
	const rect = { left: 10, top: 10, right: 210, bottom: 80 };
	let changes = 0;
	previewPlacement.listen(first, () => changes++);
	previewPlacement.set(first, rect);
	previewPlacement.set(first, { ...rect });
	assert.equal(changes, 1);
	assert.equal(previewPlacement.get(second), null);
	assert.equal(suggestPlacement.get(first), null);
	previewPlacement.set(first, null);
	assert.equal(changes, 2);
	assert.equal(previewPlacement.get(first), null);
	previewPlacement.listen(first, null);
});
