import test from "node:test";
import assert from "node:assert/strict";
import { bindingConflict, matrixAction, matrixChord, validBinding } from "../src/settings/matrixShortcuts.ts";
import { DEFAULT_SETTINGS, readSettings } from "../src/settings/settings.ts";
import { gridKey } from "../src/editor/navigation/gridNavigation.ts";
import { tabStopsField } from "../src/editor/navigation/tabStopState.ts";
import { editor } from "./editor.ts";

test("old installs keep defaults and respect previously disabled navigation", () => {
	assert.deepEqual(readSettings(null), DEFAULT_SETTINGS);
	assert.equal(readSettings({enableTabStops: false}).enableMatrixShortcuts, false);
	assert.equal(readSettings({enableTabStops: false, enableMatrixShortcuts: true}).enableMatrixShortcuts, true);
});

test("bindings are distinct, individually removable and resolved at keydown", () => {
	const settings = readSettings(null);
	assert.equal(matrixAction(settings, "Enter"), "row");
	assert.equal(bindingConflict(settings, "matrixRowKey", "Ctrl+Enter"), "matrixExitKey");
	settings.matrixRowKey = "Shift+Enter";
	assert.equal(matrixAction(settings, "Enter"), undefined);
	assert.equal(matrixAction(settings, "Shift+Enter"), "row");
	settings.matrixRowKey = "";
	assert.equal(matrixAction(settings, ""), undefined);
	assert.equal(matrixAction(settings, "Alt+ArrowRight"), "column");
	settings.enableMatrixShortcuts = false;
	assert.equal(matrixAction(settings, "Ctrl+Enter"), undefined);
});

test("recorded chords reject typing, modifiers alone and reserved navigation", () => {
	for (const key of ["a", "Shift", "Tab", "Space", "ArrowUp", "Escape", "Shift+X", "Ctrl+I", "Ctrl+Ctrl+A"]) {
		assert.equal(validBinding(key), false, key);
	}
	for (const key of ["", "Enter", "Shift+Enter", "Ctrl+Alt+ArrowLeft", "Meta+Shift+K", "F4"]) {
		assert.equal(validBinding(key), true, key);
	}
	assert.equal(matrixChord({key:"f",ctrlKey:true,metaKey:false,altKey:true,shiftKey:false}), "Ctrl+Alt+F");
	const s = readSettings({matrixColumnKey:"Enter",matrixExitKey:"oops"});
	assert.equal(s.matrixColumnKey, "");
	assert.equal(s.matrixExitKey, "");
});

test("matrix editing and Tab navigation are independent", () => {
	const doc = "$\\begin{matrix}a & b\\end{matrix}$";
	const settings = readSettings({enableMatrixShortcuts: false});
	const e = editor(doc, doc.indexOf("&"), false, settings);
	assert.ok(!gridKey(e.view, "row"));
	assert.ok(gridKey(e.view, "next"));
	settings.enableTabStops = false;
	settings.enableMatrixShortcuts = true;
	assert.ok(gridKey(e.view, "row"));
	assert.equal(e.view.state.field(tabStopsField), null);
	assert.ok(!gridKey(e.view, "next"));
});
