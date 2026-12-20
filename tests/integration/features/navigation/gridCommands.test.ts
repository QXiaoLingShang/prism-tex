import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { EditorSelection } from "@codemirror/state";
import { inlinePreviewStateField } from "../../../../src/features/preview/previewState.ts";
import { refreshEditorSettings } from "../../../../src/plugin/editorExtensions.ts";
import { gridCommand, gridKey, resumeGridNavigation } from "../../../../src/features/navigation/gridNavigation.ts";
import { togglePopups } from "../../../../src/editor/popups.ts";
import { tabStopsField } from "../../../../src/features/navigation/tabStopState.ts";
import { testView, editing, tab, pressKey } from "../../../support/editor.helper.ts";
import { matrix } from "../../../fixtures/matrix.ts";

describe("Matrix commands", () => {
	test("quoted matrices keep Markdown prefixes out of cells and previews across row edits", () => {
		const before = "> [!note]\n> $$\n> ";
		const e = editing(before + "\n> $$", before.length);
		e.settings.previewBlockMath = true;
		e.type("bmat2x2");
		assert.ok(tab(e.view));
		e.type("a");
		assert.ok(tab(e.view));
		e.type("b");
		assert.ok(gridKey(e.view, "row"));
		e.type("c");
		assert.ok(tab(e.view));
		assert.ok(tab(e.view));
		e.type("d");
		const rows = ["\\begin{bmatrix}", "\ta & b \\\\", "\tc &  \\\\", "\td & ", "\\end{bmatrix}", "$$"];
		assert.equal(e.view.state.sliceDoc(), before + rows.join("\n> "));
		const preview = e.view.state.field(inlinePreviewStateField);
		assert.ok(preview && !preview.content.includes(">"));
		assert.ok(gridKey(e.view, "column"));
		assert.ok(gridKey(e.view, "row"));
		assert.ok(e.view.state.sliceDoc().split("\n").every(line => line.startsWith("> ")));
	});

	test("matrix navigation ends with Escape and resumes after explicit structural edits", () => {
		const e = editing("$$\n\n$$", 3);
		e.type("bmat2x3");
		assert.ok(tab(e.view));
		assert.ok(tab(e.view));
		assert.ok(pressKey(e.view, "Shift-Tab"));
		for (const action of ["row", "column"] as const) {
			pressKey(e.view, "Escape");
			assert.equal(e.view.state.field(tabStopsField), null);
			assert.equal(tab(e.view), false);
			assert.equal(pressKey(e.view, "Shift-Tab"), false);
			assert.ok(gridKey(e.view, action));
			assert.equal(e.view.state.field(tabStopsField)?.kind, "grid");
			assert.ok(tab(e.view));
		}
		e.view.dispatch({ selection: { anchor: e.view.state.doc.line(3).from }, userEvent: "select.pointer" });
		assert.equal(tab(e.view), false);
		assert.ok(resumeGridNavigation(e.view));
		assert.ok(tab(e.view));
		e.settings.enableTabStops = false;
		e.view.dispatch(refreshEditorSettings());
		assert.equal(resumeGridNavigation(e.view), false);
	});

	test("commands ignore editors without the plugin extensions", () => {
		const view = testView("$x$", 2, []);
		assert.equal(togglePopups(view, true), false);
		assert.equal(resumeGridNavigation(view, true), false);
	});

	test("no editor binding shadows native commands or consumes Enter in a matrix", () => {
		const doc = matrix;
		const e = editing(doc, doc.indexOf("&"));
		const before = e.view.state;
		for (const key of ["Ctrl-Space", "Enter", "Alt-ArrowRight", "Ctrl-Enter"]) {
			assert.equal(pressKey(e.view, key), false);
		}
		assert.equal(e.view.state, before);
		assert.ok(resumeGridNavigation(e.view));
		assert.equal(pressKey(e.view, "Enter"), false);
		assert.ok(tab(e.view));
		assert.equal(e.view.state.selection.main.head, doc.indexOf("\\end"));
		assert.equal(e.view.state.sliceDoc(), doc);
	});

	test("matrix command checks preserve the selection, document and active session", () => {
		const doc = matrix;
		for (const action of ["row", "column", "exit"] as const) {
			const command = gridCommand(action);
			const e = editing(doc, doc.indexOf("&"));
			assert.ok(resumeGridNavigation(e.view));
			const before = e.view.state;
			assert.ok(command(e.view, true));
			assert.equal(e.view.state, before);
			assert.ok(command(e.view, false));
			if (action === "exit") {
				assert.equal(e.view.state.doc, before.doc);
				assert.equal(e.view.state.selection.main.head, doc.indexOf("\\end") + "\\end{matrix}".length);
				assert.equal(e.view.state.field(tabStopsField), null);
			} else {
				assert.notEqual(e.view.state.doc, before.doc);
				assert.equal(e.view.state.field(tabStopsField)?.kind, "grid");
			}
		}
	});

	test("matrix commands reject unsupported targets and respect disabled navigation", () => {
		const doc = "$\\begin{matrix}a & b \\\\ c\\end{matrix}$";
		const e = editing(doc, doc.indexOf("&"));
		const before = e.view.state;
		for (const checking of [true, false]) {
			assert.ok(!gridCommand("column")(e.view, checking));
			assert.ok(!gridCommand("exit")(editing("$x$").view, checking));
			assert.ok(!gridCommand("row")(testView(doc, doc.indexOf("&"), []), checking));
		}
		assert.equal(e.view.state, before);
		e.settings.enableTabStops = false;
		assert.ok(gridCommand("row")(e.view, false));
		assert.equal(e.view.state.field(tabStopsField), null);
		assert.equal(tab(e.view), false);
	});

	test("matrix commands reject multiple selections, ranges and IME composition", () => {
		const doc = matrix;
		const pos = doc.indexOf("&");
		const e = editing(doc, pos);
		Object.assign(e.view, { composing: true });
		assert.ok(!gridCommand("row")(e.view, true));
		Object.assign(e.view, { composing: false });
		for (const selection of [EditorSelection.single(pos, pos + 1),
			EditorSelection.create([EditorSelection.cursor(pos), EditorSelection.cursor(pos + 2)])]) {
			e.view.dispatch({ selection });
			for (const action of ["row", "column", "exit"] as const) {
				assert.ok(!gridCommand(action)(e.view, true));
				assert.ok(!gridCommand(action)(e.view, false));
			}
			assert.equal(e.view.state.sliceDoc(), doc);
		}
	});
});
