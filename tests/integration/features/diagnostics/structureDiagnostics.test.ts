import { setComposing } from "../../../../src/editor/composition.ts";
import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { EditorSelection } from "@codemirror/state";
import { refreshEditorSettings } from "../../../../src/plugin/editorExtensions.ts";
import { visibleMenu } from "../../../../src/features/completion/completionState.ts";
import { setTabStopsEffect } from "../../../../src/features/navigation/tabStopState.ts";
import { EditorView } from "@codemirror/view";
import { structureDiagnostic } from "../../../../src/features/diagnostics/structureDiagnostics.ts";
import { editing, highlighted } from "../../../support/editor.helper.ts";

describe("Structure diagnostics", () => {
	test("display math marks missing closers at their opening tokens across lines", () => {
		const doc = "Intro\n> $$\n> \\begin{align*}\n> x &= \\frac{a}{b\n> $$";
		const at = doc.indexOf("b\n") + 1;
		const { view } = editing(doc, at);
		assert.deepEqual(structureDiagnostic(view.state), {
			from: at - 2, to: at - 1, message: "Missing closing brace }.",
		});
		view.dispatch({ changes: { from: at, insert: "}" } });
		const from = doc.indexOf("\\begin");
		assert.deepEqual(structureDiagnostic(view.state), {
			from, to: from + "\\begin{align*}".length, message: "Missing \\end{align*}.",
		});
		view.dispatch({ changes: { from: at + 1, insert: "\n> \\end{align*}" } });
		assert.equal(structureDiagnostic(view.state), null);
	});

	test("defer incomplete block warnings during input and keep inline behavior unchanged", () => {
		for (const marked of [
			"$\\frac{a}{b¦$", "$\\begin{matrix}x¦$", "$$\n{x¦", "$$\n\\begin{matrix}¦\n$$",
			"$$\n\\begin{mat¦rix}\nx\n$$", "$$\n\\frac{a}{¦\n$$", "$$\n% {¦\n$$",
		]) {
			const { view } = editing(marked.replace("¦", ""), marked.indexOf("¦"));
			assert.equal(structureDiagnostic(view.state), null, marked);
		}
		const block = "$$\n\\begin{matrix}x\n$$";
		const e = editing(block, block.indexOf("x\n") + 1);
		assert.ok(structureDiagnostic(e.view.state));
		e.type("\\end{m");
		assert.ok(visibleMenu(e.view.state));
		assert.equal(structureDiagnostic(e.view.state), null);
	});

	test("localize the first conflict in document coordinates, even in quoted blocks", () => {
		const doc = "Intro\n> $$\n> \\begin{align*}\n> x & = y\n> \\end {aligned}}\n> $$";
		const { view } = editing(doc, doc.indexOf("x"));
		const from = doc.indexOf("aligned");
		assert.deepEqual(structureDiagnostic(view.state), {
			from, to: from + 7, message: "Does not match \\begin{align*} on line 3.",
		});
		view.dispatch({ changes: { from, to: from + 7, insert: "align*" } });
		assert.equal(structureDiagnostic(view.state)?.message, "Extra closing brace.");
		view.dispatch({ changes: { from: from + 7, to: from + 8 } });
		assert.equal(structureDiagnostic(view.state), null);
	});

	test("a placeholder or open menu defers missing closers without blocking later warnings", () => {
		const doc = "$$\n\\begin{matrix}x\n$$";
		const at = doc.indexOf("x\n") + 1;
		const e = editing(doc, at);
		e.view.dispatch({ effects: setTabStopsEffect.of({
			kind: "snippet", parent: null, boundsFrom: 3, boundsTo: at, activeIndex: 0,
			stops: [{ from: at, to: at, tabIndex: 1 }],
		}) });
		assert.equal(structureDiagnostic(e.view.state), null);
		e.view.dispatch({ effects: setTabStopsEffect.of(null) });
		assert.ok(structureDiagnostic(e.view.state));
		e.type("\\fra");
		assert.ok(visibleMenu(e.view.state));
		assert.equal(structureDiagnostic(e.view.state), null);
	});

	test("a partial tag with an automatic brace stays quiet until the caret leaves either name", () => {
		const doc = "$\\begin{pmatrix}x\\end{p}$";
		const { view } = editing(doc, doc.lastIndexOf("}"));
		assert.equal(structureDiagnostic(view.state), null);
		view.dispatch({ selection: { anchor: doc.length - 1 } });
		assert.equal(structureDiagnostic(view.state)?.from, doc.lastIndexOf("p"));
		view.dispatch({ selection: { anchor: doc.indexOf("matrix") } });
		assert.equal(structureDiagnostic(view.state), null);
		view.dispatch({ selection: { anchor: doc.indexOf("x\\") } });
		assert.ok(structureDiagnostic(view.state));
		view.dispatch({ effects: setComposing.of(true) });
		assert.equal(structureDiagnostic(view.state), null);
		view.dispatch({ effects: setComposing.of(false) });
		assert.ok(structureDiagnostic(view.state));
		view.dispatch({ selection: { anchor: 1, head: 5 } });
		assert.equal(structureDiagnostic(view.state), null);
		view.dispatch({ selection: EditorSelection.create([EditorSelection.cursor(1), EditorSelection.cursor(5)]) });
		assert.equal(structureDiagnostic(view.state), null);
	});

	test("diagnostics respect unfinished math, completion and the active placeholder", () => {
		for (const marked of ["$x}¦", "$$\nx}¦", "`$x}¦$`", "$x}$ and $b¦$", "$x}$ text¦"]) {
			const { view } = editing(marked.replace("¦", ""), marked.indexOf("¦"));
			assert.equal(structureDiagnostic(view.state), null, marked);
		}
		const e = editing("$x} $", 4);
		assert.ok(structureDiagnostic(e.view.state));
		e.type("\\fra");
		assert.ok(visibleMenu(e.view.state));
		assert.equal(structureDiagnostic(e.view.state)?.message, "Extra closing brace.");
		const prefix = "$\\begin{matrix}x";
		const partial = editing(prefix + "}$", prefix.length);
		partial.type("\\end{m");
		assert.ok(visibleMenu(partial.view.state));
		assert.equal(structureDiagnostic(partial.view.state), null);
		const { view } = editing("$x}$", 3);
		view.dispatch({ effects: setTabStopsEffect.of({
			kind: "snippet", parent: null, boundsFrom: 1, boundsTo: 3, activeIndex: 0,
			stops: [{ start: 1, from: 3, to: 3, tabIndex: 1 }],
		}) });
		assert.equal(structureDiagnostic(view.state), null);
		view.dispatch({ effects: setTabStopsEffect.of(null) });
		assert.ok(structureDiagnostic(view.state));
	});

	test("IME composition hides an existing underline even when the browser retains the marked node", () => {
		const { view } = editing("$x}$", 3);
		const suppressed = () => view.state.facet(EditorView.editorAttributes)
			.some(attrs => typeof attrs !== "function" && attrs.class === "prismtex-composing");
		assert.ok(structureDiagnostic(view.state));
		view.dispatch({ effects: setComposing.of(true) });
		assert.ok(suppressed());
		assert.equal(structureDiagnostic(view.state), null);
		view.dispatch({ effects: setComposing.of(false) });
		assert.ok(!suppressed());
		assert.ok(structureDiagnostic(view.state));
	});

	test("the diagnostics toggle is independent of preview, pairing and end completion", () => {
		const e = editing("$[x]}$", 2);
		e.settings.enableInlinePreview = false;
		e.view.dispatch(refreshEditorSettings());
		assert.ok(structureDiagnostic(e.view.state));
		e.settings.enableStructureDiagnostics = false;
		e.view.dispatch(refreshEditorSettings());
		assert.equal(structureDiagnostic(e.view.state), null);
		assert.deepEqual(highlighted(e.view), ["[", "]"]);
		e.settings.enableStructureDiagnostics = true;
		e.view.dispatch(refreshEditorSettings());
		assert.ok(structureDiagnostic(e.view.state));
		const other = editing("$\\begin{matrix}x$", 16);
		other.settings.enableStructureDiagnostics = false;
		other.type("\\end{");
		assert.equal(visibleMenu(other.view.state)?.items[0]?.entry.label, "\\end{matrix}");
	});
});
