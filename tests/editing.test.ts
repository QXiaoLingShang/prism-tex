import test from "node:test";
import assert from "node:assert/strict";
import { EditorSelection, EditorState, type TransactionSpec } from "@codemirror/state";
import { LatexCatalog } from "../src/catalog/latexCatalog.ts";
import { DEFAULT_SETTINGS } from "../src/settings/settings.ts";
import { endEditingEffect } from "../src/editor/editing.ts";
import {
	inlinePreviewStateField, refreshPreviewEffect,
} from "../src/editor/preview/previewState.ts";
import { createEditorExtensions, refreshEditorSettings } from "../src/editor/extensions.ts";
import { gridCommand, gridKey, resumeGridNavigation } from "../src/editor/navigation/gridNavigation.ts";
import { togglePopups, popupsHidden } from "../src/editor/popups.ts";
import { acceptSuggestEntry, quickInputAt, triggerSuggestOnView, toggleSuggestDetail } from "../src/editor/completion/completionActions.ts";
import {
	dismissSuggestEffect, manualTriggerSuggestEffect, refreshSuggestEffect, vscodeSuggestField, detailCoversFormula, visibleMenu, setComposing,
} from "../src/editor/completion/suggestState.ts";
import { jumpToNextTabStop } from "../src/editor/navigation/tabStops.ts";
import { setTabStopsEffect, tabStopsField } from "../src/editor/navigation/tabStopState.ts";
import { EditorView, keymap } from "@codemirror/view";
import { testView } from "./editor.ts";
import { structureDiagnostic } from "../src/editor/structureDiagnostics.ts";

function editing(doc = "$ $", head = 1) {
	const settings = { ...DEFAULT_SETTINGS };
	const cfg = {
		getSettings: () => settings,
		getLocale: () => "en" as const,
		catalog: new LatexCatalog(),
	};
	const view = testView(doc, head, [
		EditorState.allowMultipleSelections.of(true),
		createEditorExtensions(cfg),
	]);
	return {
		view, settings,
		type(text: string) {
			view.dispatch({ ...view.state.replaceSelection(text), userEvent: "input.type" });
		},
		check(menu: boolean, preview: boolean) {
			assert.equal(view.state.field(vscodeSuggestField).open, menu, "completion");
			assert.equal(!!view.state.field(inlinePreviewStateField), preview, "preview");
		},
	};
}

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

function highlighted(view: EditorView): string[] {
	const spans: string[] = [];
	for (const set of view.state.facet(EditorView.decorations)) {
		if (typeof set === "function") continue;
		set.between(0, view.state.doc.length, (from, to, decoration) => {
			if (decoration.spec.class === "prismtex-matching-pair") spans.push(view.state.sliceDoc(from, to));
		});
	}
	return spans;
}

test("the caret highlights only one nested pair, including both ends of a multiline environment", () => {
	const doc = "note\n$$\n\\begin{aligned}\n\\frac{\\sqrt{xy}}{[z]}\n\\end{aligned}\n$$";
	const e = editing(doc, doc.indexOf("xy"));
	assert.deepEqual(highlighted(e.view), ["{", "}"]);
	for (const token of ["\\begin", "\\end", "aligned"]) {
		e.view.dispatch({ selection: { anchor: doc.indexOf(token) + 2 } });
		assert.deepEqual(highlighted(e.view), ["\\begin{aligned}", "\\end{aligned}"]);
	}
	const anchor = doc.indexOf("xy") + 1;
	e.view.dispatch({ selection: { anchor } });
	assert.deepEqual(highlighted(e.view), []);
	e.view.dispatch({ selection: { anchor: doc.indexOf("[") } });
	assert.deepEqual(highlighted(e.view), ["[", "]"]);
	assert.equal(e.view.state.sliceDoc(), doc);
});

test("caret filtering keeps command interiors, spaced tags and invisible delimiters", () => {
	assert.deepEqual(highlighted(editing("$(a)", 3).view), ["(", ")"]);
	for (const [open, close] of [
		["\\begin   {matrix}", "\\end\n{matrix}"], ["\\langle", "\\rangle"],
		["\\left  .", "\\right|"], ["\\left\\langle", "\\right\\rangle"],
	] as const) {
		const doc = "$$\n" + open + " abc " + close + "\n$$";
		const { view } = editing(doc, 3);
		for (const token of [open, close]) {
			for (let i = 0; i <= token.length; i++) {
				view.dispatch({ selection: { anchor: doc.indexOf(token) + i } });
				assert.deepEqual(highlighted(view), [open, close], token + " at " + i);
			}
		}
		view.dispatch({ selection: { anchor: doc.indexOf("abc") + 1 } });
		assert.deepEqual(highlighted(view), []);
	}
});

test("matching pairs stay quiet for selections, IME composition, code and deleted partners", () => {
	const e = editing("$\\left( x \\right)$", 5);
	assert.deepEqual(highlighted(e.view), ["\\left(", "\\right)"]);
	e.view.dispatch({ effects: setComposing.of(true) });
	assert.deepEqual(highlighted(e.view), []);
	e.view.dispatch({ effects: setComposing.of(false) });
	assert.equal(highlighted(e.view).length, 2);
	e.view.dispatch({ selection: { anchor: 5, head: 8 } });
	assert.deepEqual(highlighted(e.view), []);
	e.view.dispatch({ selection: EditorSelection.create([EditorSelection.cursor(5), EditorSelection.cursor(8)]) });
	assert.deepEqual(highlighted(e.view), []);
	e.view.dispatch({ selection: { anchor: 5 }, changes: { from: 10, to: 17 } });
	assert.deepEqual(highlighted(e.view), []);
	assert.deepEqual(highlighted(editing("~~~\n$(x)$\n~~~", 6).view), []);
	assert.deepEqual(highlighted(editing("plain (x)", 7).view), []);
});

test("entering or selecting a finished command previews it without starting completion", () => {
	const doc = "$\\frac{a+b}{c}+\\alpha$";
	const e = editing(doc, 4);
	e.check(false, true);
	for (const userEvent of ["select.pointer", "select", undefined]) {
		for (const [anchor, head] of [[3, 3], [6, 6], [2, 9], [9, 2], [0, 8], [9, 9]] as const) {
			e.view.dispatch({ selection: { anchor, head }, userEvent });
			e.view.dispatch({ effects: [refreshSuggestEffect.of(null), refreshPreviewEffect.of(null)] });
			e.check(false, anchor !== 0);
		}
	}
	e.type("z");
	e.check(false, true);
});

test("selection closes an existing menu, typing starts a fresh search", () => {
	const e = editing();
	e.type("\\fra");
	e.check(true, true);
	e.view.dispatch({ selection: { anchor: 2, head: 5 }, userEvent: "select.pointer" });
	e.check(false, true);
	e.view.dispatch({ effects: manualTriggerSuggestEffect.of(null) });
	e.check(false, true);
	e.type("sqrt");
	e.check(true, true);
	assert.equal(e.view.state.field(vscodeSuggestField).items[0]?.entry.id, "sqrt");
});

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

test("exiting the final Tab stop keeps the preview inside math", () => {
	const e = editing();
	e.type("\\fra");
	assert.ok(acceptSuggestEntry(e.view));
	e.check(false, true);
	e.type("x");
	assert.ok(jumpToNextTabStop(e.view));
	e.check(false, true);
	e.type("y");
	assert.ok(jumpToNextTabStop(e.view));
	e.check(false, true);
	assert.equal(e.view.state.doc.toString(), "$\\frac{x}{y} $");
});

test("blur, keyboard ranges and multiple selections discard old stops and completion", () => {
	for (const spec of [
		{ effects: endEditingEffect.of(null) },
		{ selection: { anchor: 7, head: 6 }, userEvent: "select" },
		{ selection: EditorSelection.create([EditorSelection.cursor(2), EditorSelection.cursor(7)]) },
	]) {
		const e = editing();
		e.type("\\fra");
		acceptSuggestEntry(e.view);
		e.type("x");
		assert.ok(e.view.state.field(tabStopsField));
		e.view.dispatch(spec);
		e.check(false, e.view.state.selection.ranges.length === 1);
		assert.equal(e.view.state.field(tabStopsField), null);
	}
});

test("history, paste, drop and unrelated changes do not restart a search", () => {
	for (const userEvent of ["undo", "redo", "input.paste", "input.drop"]) {
		const e = editing();
		e.view.dispatch({ changes: { from: 1, insert: "\\fr" }, selection: { anchor: 4 }, userEvent });
		e.check(false, true);
	}
	const e = editing("x $\\frac{a}{b}$", 6);
	e.view.dispatch({ changes: { from: 0, insert: "abc" } });
	e.check(false, true);
});

test("backspace refines active suggestions but does not summon one during revision", () => {
	const e = editing();
	e.type("\\frac");
	e.view.dispatch({ changes: { from: 5, to: 6 }, userEvent: "delete.backward" });
	e.check(true, true);
	e.view.dispatch({ selection: { anchor: 4 }, userEvent: "select" });
	e.check(false, true);
	e.view.dispatch({ changes: { from: 4, to: 5 }, userEvent: "delete.forward" });
	e.check(false, true);
});

test("manual completion opens between adjacent dollars without editing the empty formula", () => {
	for (const [prefix, suffix] of [["", ""], ["text ", " end"], ["$x$ and ", " plus $y$"]] as const) {
		const doc = prefix + "$$" + suffix;
		const e = editing(doc, prefix.length + 1);
		e.settings.enableAutocomplete = false;
		assert.ok(triggerSuggestOnView(e.view, true));
		e.check(false, false);
		assert.ok(triggerSuggestOnView(e.view));
		assert.equal(visibleMenu(e.view.state)?.math.type, "inline");
		assert.ok(pressKey(e.view, "Escape"));
		assert.equal(e.view.state.sliceDoc(), doc);
		assert.equal(e.view.state.selection.main.head, prefix.length + 1);
		assert.ok(triggerSuggestOnView(e.view));
		e.type("f");
		e.type("ra");
		assert.equal(visibleMenu(e.view.state)?.trigger.query, "fra");
		assert.ok(pressKey(e.view, "Enter"));
		assert.equal(e.view.state.sliceDoc(), prefix + "$\\frac{}{}$" + suffix);
		assert.equal(e.view.state.selection.main.head, prefix.length + 7);
	}
});

test("manual completion leaves paired display delimiters, escapes and code alone", () => {
	for (const marked of [
		"$x$|$y$",
		"$|$x$$", "$|$\nx\n$$", "$$\nx\n$|$", "$|$$", "\\$|$", "code `$|$`", "~~~\n$|$\n~~~",
	]) {
		const e = editing(marked.replace("|", ""), marked.indexOf("|"));
		assert.equal(triggerSuggestOnView(e.view), false, marked);
		assert.equal(visibleMenu(e.view.state), null, marked);
	}
});

test("manual completion keeps filtering the same token with automatic suggestions disabled", () => {
	for (const prefix of ["\\f", ""]) {
		const e = editing("$x+" + prefix + "$", 3 + prefix.length);
		e.settings.enableAutocomplete = false;
		assert.ok(triggerSuggestOnView(e.view));
		const query = () => {
			const menu = visibleMenu(e.view.state);
			assert.ok(menu?.manual);
			return menu.trigger.query;
		};
		if (!prefix) e.type("f");
		assert.equal(query(), "f");
		e.type("r");
		assert.equal(query(), "fr");
		const { head } = e.view.state.selection.main;
		e.view.dispatch({ changes: { from: head - 1, to: head }, userEvent: "delete.backward" });
		assert.equal(query(), "f");
		e.type("ra");
		assert.equal(query(), "fra");
		assert.ok(tab(e.view));
		assert.equal(e.view.state.sliceDoc(), "$x+\\frac{}{}$");
		e.check(false, true);
	}
});

test("manual completion ends at a token boundary or dismissal", () => {
	for (const end of [" ", "+", "\\s", "Escape"]) {
		const e = editing("$\\f$", 3);
		e.settings.enableAutocomplete = false;
		assert.ok(triggerSuggestOnView(e.view));
		if (end === "Escape") assert.ok(pressKey(e.view, end));
		else e.type(end);
		e.type("r");
		e.check(false, true);
	}
});

test("manual completion replaces the whole command without duplicating its arguments", () => {
	for (const [doc, result] of [["$\\fra$", "$\\frac{}{}$"], ["$\\frac{a}{b}$", "$\\frac{a}{b}$"]]) {
		const e = editing(doc, 4);
		e.check(false, true);
		e.view.dispatch({ effects: manualTriggerSuggestEffect.of(null) });
		e.check(true, true);
		assert.ok(acceptSuggestEntry(e.view));
		assert.equal(e.view.state.doc.toString(), result);
		e.check(false, true);
	}
});

test("moving within a slot keeps Tab usable, crossing a delimiter exits navigation", () => {
	const e = editing();
	e.type("\\fra");
	acceptSuggestEntry(e.view);
	e.type("abc");
	e.view.dispatch({ selection: { anchor: 8 }, userEvent: "select" });
	e.check(false, true);
	assert.ok(e.view.state.field(tabStopsField));
	e.view.dispatch({ selection: { anchor: 5 }, userEvent: "select" });
	assert.equal(e.view.state.field(tabStopsField), null);
});

test("editing an existing name does not suggest over its trailing letters", () => {
	const e = editing("$\\fac{a}{b}$", 3);
	e.type("r");
	e.check(false, true);
	assert.equal(e.view.state.doc.toString(), "$\\frac{a}{b}$");
});

test("preview follows the current formula and hides for selections spanning formulas", () => {
	const e = editing("A $x+1$ and $y^2$ end", 0);
	for (const [anchor, head, expected] of [
		[4, 4, "x+1"], [6, 3, "x+1"], [14, 14, "y^2"], [3, 14, null],
		[14, 3, null], [16, 13, "y^2"], [17, 17, null],
	] as const) {
		e.view.dispatch({ selection: { anchor, head }, userEvent: "select.pointer" });
		e.check(false, expected !== null);
		assert.equal(e.view.state.field(inlinePreviewStateField)?.content ?? null, expected);
	}
});

test("closing completion leaves the current formula available for preview", () => {
	const e = editing("$x+ $", 3);
	e.type("\\fra");
	e.check(true, true);
	e.view.dispatch({ effects: dismissSuggestEffect.of(e.view.state.selection.main.head) });
	e.check(false, true);
	assert.equal(e.view.state.field(inlinePreviewStateField)?.content, "x+\\fra ");
});

test("toggling preview settings recomputes the current formula without typing", () => {
	const e = editing("$x$", 2);
	for (const enable of [false, true]) {
		e.settings.enableInlinePreview = enable;
		e.view.dispatch({ effects: refreshPreviewEffect.of(null) });
		e.check(false, enable);
	}
	const block = editing("$$\nx+y\n$$", 4);
	block.check(false, false);
	block.settings.previewBlockMath = true;
	block.view.dispatch({ effects: refreshPreviewEffect.of(null) });
	block.check(false, true);
	const partial = editing("$x+y", 4);
	partial.view.dispatch({ selection: { anchor: 2 } });
	assert.equal(partial.view.state.field(inlinePreviewStateField)?.content, "x");
	partial.settings.previewUnclosedMath = false;
	partial.view.dispatch({ effects: refreshPreviewEffect.of(null) });
	partial.check(false, false);
});

test("edits away from the caret update the formula and its position", () => {
	const e = editing("ab $x+y$", 5);
	e.view.dispatch({ changes: { from: 6, to: 7, insert: "z" } });
	assert.equal(e.view.state.field(inlinePreviewStateField)?.content, "x+z");
	e.view.dispatch({ changes: { from: 0, insert: "123" } });
	assert.equal(e.view.state.field(inlinePreviewStateField)?.from, 6);
	e.view.dispatch({ changes: { from: 7, to: 10, insert: " " } });
	e.check(false, false);
});


function tab(view: EditorView): boolean {
	return pressKey(view, "Tab");
}

test("menu and shortcodes preserve spaced and adjacent arguments", () => {
	for (const input of ["\\frac", "frac", "ff"]) {
		for (const space of ["", " ", "\t"]) {
			const e = editing("$" + space + "{a}{b}$");
			e.type(input);
			assert.ok(tab(e.view), input);
			assert.equal(e.view.state.sliceDoc(), "$\\frac" + space + "{a}{b}$");
			e.check(false, true);
			assert.equal(e.view.state.field(tabStopsField), null);
		}
	}
});

test("acceptance inserts the snippet and closes the menu in one transaction", () => {
	const e = editing();
	e.type("\\fra");
	const dispatch = e.view.dispatch.bind(e.view);
	let count = 0;
	Object.assign(e.view, { dispatch(spec: TransactionSpec) {
		assert.equal(spec.userEvent, "input.complete");
		count++;
		dispatch(spec);
	} });
	assert.ok(tab(e.view));
	assert.equal(count, 1);
	e.check(false, true);
	assert.ok(e.view.state.field(tabStopsField));
});

test("end completion closes only the innermost open environment and keeps the outer tag", () => {
	for (const suffix of ["", "}"]) {
		const before = "$$\n\\begin{aligned}\nx &= \\begin{pmatrix}a & b\n";
		const after = "\n\\end{aligned}\n$$";
		const e = editing(before + suffix + after, before.length);
		e.type("\\end{");
		assert.equal(visibleMenu(e.view.state)?.items[0]?.entry.label, "\\end{pmatrix}");
		e.type("pm");
		assert.equal(visibleMenu(e.view.state)?.items.length, 1);
		assert.ok(tab(e.view));
		const expected = before + "\\end{pmatrix}";
		assert.equal(e.view.state.sliceDoc(), expected + after);
		assert.equal(e.view.state.selection.main.head, expected.length);
		assert.equal(e.view.state.field(tabStopsField), null);
		assert.deepEqual(highlighted(e.view), ["\\begin{pmatrix}", "\\end{pmatrix}"]);
	}
});

test("same-name ancestors reserve exactly their own closing tags", () => {
	const prefix = "$$\\begin{matrix}\\begin{matrix}x";
	const close = "\\end{matrix}";
	for (const after of [close, close + "\\begin{matrix}x" + close]) {
		const e = editing(prefix + after + "$$", prefix.length);
		e.type("\\end{ma");
		assert.ok(tab(e.view));
		assert.equal(e.view.state.sliceDoc(), prefix + close + after + "$$");
	}
	const full = editing(prefix + close + close + "$$", prefix.length);
	full.type("\\end{");
	assert.equal(visibleMenu(full.view.state), null);
});

test("textstyle keeps its contents in math mode", () => {
	const prefix = "$\\textstyle{\\begin{matrix}x";
	const e = editing(prefix + "}$", prefix.length);
	e.type("\\end{m");
	assert.ok(tab(e.view));
	assert.equal(e.view.state.sliceDoc(), prefix + "\\end{matrix}}$");
});

test("verbatim examples do not supply environment names or accept end tags", () => {
	for (const before of ["\\verb+\\begin{matrix}+ x", "\\begin{matrix}\\verb+x ", "\\text{\\begin{matrix}}"]) {
		const prefix = "$$" + before;
		const e = editing(prefix + "$$", prefix.length);
		e.type("\\end{");
		assert.equal(visibleMenu(e.view.state), null);
	}
});

test("manual end completion supports starred names, comments and adjacent complete environments", () => {
	const prefix = "$$\n\\begin{align*}\n% \\end{align*}\n\\begin{matrix}x\\end{matrix}\n\\end{al";
	const suffix = "\n\\begin{align*}y\\end{align*}\n$$";
	const e = editing(prefix + suffix, prefix.length);
	e.settings.enableAutocomplete = false;
	e.type("i");
	assert.equal(visibleMenu(e.view.state), null);
	assert.ok(triggerSuggestOnView(e.view));
	assert.equal(visibleMenu(e.view.state)?.items[0]?.entry.insert, "\\end{align*}");
	assert.ok(pressKey(e.view, "Enter"));
	assert.equal(e.view.state.sliceDoc(), prefix + "ign*}" + suffix);
});

test("end completion rejects duplicates, unrelated prefixes, literal text and invalid nesting", () => {
	for (const marked of [
		"|", "\\begin{matrix}|\\end{matrix}", "\\begin{matrix}|atrix}",
		"\\begin{matrix}\\end{matrix}|", "\\begin{matrix}\\end{cases}|",
		"\\begin{matrix}% |", "% \\begin{matrix}\n|", "\\\\begin{matrix}|",
		"\\begin{matrix}\\|", "\\begin{matrix}\\begin{cases}|\\end{cases}\\end{matrix}",
	]) {
		const doc = "$$\n" + marked + "\n$$";
		const e = editing(doc.replace("|", ""), doc.indexOf("|"));
		e.type("\\end{");
		assert.equal(visibleMenu(e.view.state), null, marked);
	}
	const prefix = "$\\begin{pmatrix}x";
	const e = editing(prefix + "$", prefix.length);
	e.type("\\end{b");
	assert.equal(visibleMenu(e.view.state), null);
});

test("end completion keeps the surrounding group's brace and Escape leaves the source untouched", () => {
	const prefix = "$\\boxed{\\begin{matrix}x";
	const e = editing(prefix + "}}$", prefix.length);
	e.type("\\end{m");
	assert.ok(pressKey(e.view, "Escape"));
	assert.equal(e.view.state.sliceDoc(), prefix + "\\end{m}}$");
	assert.ok(triggerSuggestOnView(e.view));
	assert.ok(tab(e.view));
	assert.equal(e.view.state.sliceDoc(), prefix + "\\end{matrix}}$");
	assert.equal(e.view.state.selection.main.head, e.view.state.doc.length - 2);
});

test("end completion preserves outer groups with and without automatic braces", () => {
	for (const [before, after, suffix] of [
		["\\boxed{", "}", "}"], ["\\boxed{", "}}", "}"], ["\\boxed{", " }\n}", "\n}"],
		["\\frac{\\boxed{", "}}{y}", "}}{y}"], ["\\frac{", "}}{y}", "}{y}"],
		["\\boxed{", "}+\\{x\\} % }\n", "}+\\{x\\} % }\n"], ["", " }", ""],
	] as const) {
		const prefix = "$$\n" + before + "\\begin{matrix}x";
		const e = editing(prefix + after + "\n$$", prefix.length);
		e.type("\\end{m");
		assert.ok(tab(e.view), prefix + after);
		const end = prefix + "\\end{matrix}";
		assert.equal(e.view.state.sliceDoc(), end + suffix + "\n$$");
		assert.equal(e.view.state.selection.main.head, end.length);
	}
});

test("end completion respects literal arguments and whitespace around existing tags", () => {
	for (const [before, after] of [
		["\\text{abc ", "}"], ["\\text{a {b ", "}}"], ["\\operatorname{", "}"],
		["", "\\end\n{matrix}"], ["", "\\end {matrix}"],
	] as const) {
		const prefix = "$$\n\\begin{matrix}" + before;
		const e = editing(prefix + after + "\n$$", prefix.length);
		e.type("\\end{");
		assert.equal(visibleMenu(e.view.state), null);
		triggerSuggestOnView(e.view);
		assert.equal(visibleMenu(e.view.state), null);
	}
});

test("quoted code fences isolate completion, highlighting, diagnostics and preview", () => {
	for (const quote of ["> ", "> > ", ">> "]) {
		for (const fence of ["~~~", "```"]) {
			const prefix = quote + fence + "latex\n" + quote + "$\\begin{matrix}x";
			const e = editing(prefix + "}()$\n" + quote + fence, prefix.length);
			e.type("\\end{");
			e.check(false, false);
			assert.equal(triggerSuggestOnView(e.view), false);
			assert.equal(structureDiagnostic(e.view.state), null);
			e.view.dispatch({ selection: { anchor: prefix.length + 6 } });
			assert.deepEqual(highlighted(e.view), []);
		}
	}
});

test("end completion works inline and never reads the next formula", () => {
	const prefix = "$\\begin{pmatrix}x";
	const suffix = "$ then $\\end{pmatrix}$";
	const e = editing(prefix + suffix, prefix.length);
	e.type("\\end{p");
	assert.ok(tab(e.view));
	assert.equal(e.view.state.sliceDoc(), prefix + "\\end{pmatrix}" + suffix);
});

test("automatic and manual completion leave existing environments and sizes untouched", () => {
	for (const marked of ["\\begin{bma|rix}x\\end{bmatrix}", "\\begin{bma|}x\\end{bmat}", "\\bmat|3"]) {
		const doc = "$" + marked + "$";
		const e = editing(doc.replace("|", ""), doc.indexOf("|"));
		e.type(marked.includes("begin") ? "t" : "2");
		const before = e.view.state.sliceDoc();
		e.check(false, true);
		e.view.dispatch({ effects: manualTriggerSuggestEffect.of(null) });
		assert.equal(acceptSuggestEntry(e.view), false);
		assert.equal(e.view.state.sliceDoc(), before);
	}
});

test("a fresh environment inside an existing matrix may still expand", () => {
	const doc = "$\\begin{matrix}\\begin{}\\end{matrix}$";
	const e = editing(doc, doc.indexOf("{}") + 1);
	e.type("bmat2");
	assert.ok(acceptSuggestEntry(e.view));
	assert.match(e.view.state.sliceDoc(), /\\end\{bmatrix\}\\end\{matrix\}/);
});

test("command completion ignores comments and resumes after escaped percent or a newline", () => {
	for (const prefix of ["x % ", "x \\% ", "x % note\n"]) {
		const e = editing("$$\n\n$$", 3);
		e.type(prefix + "\\fra");
		e.check(prefix !== "x % ", false);
	}
});

test("settings refresh preserves a manually opened menu and preview independence", () => {
	const e = editing("$\\fra$", 5);
	e.settings.enableAutocomplete = false;
	e.view.dispatch({ effects: manualTriggerSuggestEffect.of(null) });
	e.view.dispatch(refreshEditorSettings());
	e.check(true, true);
	const math = e.view.state.field(inlinePreviewStateField)!;
	assert.equal(detailCoversFormula(e.view.state, math), true);
	e.view.dispatch({ selection: { anchor: 2, head: 4 } });
	e.check(false, true);
	assert.equal(detailCoversFormula(e.view.state, math), false);
});

test("hiding markers updates decorations without discarding navigation", () => {
	const e = editing();
	e.type("\\fra");
	assert.ok(tab(e.view));
	const pendingDots = () => {
		let count = 0;
		for (const set of e.view.state.facet(EditorView.decorations)) {
			if (typeof set !== "function") set.between(0, e.view.state.doc.length, (from, to) => {
				if (from === to) count++;
			});
		}
		return count;
	};
	assert.equal(pendingDots(), 1);
	e.settings.showTabStops = false;
	e.view.dispatch(refreshEditorSettings());
	assert.equal(pendingDots(), 0);
	assert.ok(tab(e.view));
	assert.equal(e.view.state.selection.main.head, 9);
	e.settings.enableTabStops = false;
	e.view.dispatch(refreshEditorSettings());
	assert.equal(e.view.state.field(tabStopsField), null);
});

test("manual searches survive composition without covering the live preview", () => {
	const e = editing("$\\f$", 3);
	e.settings.enableAutocomplete = false;
	assert.ok(triggerSuggestOnView(e.view));
	e.view.dispatch({ effects: setComposing.of(true) });
	e.view.dispatch({ ...e.view.state.replaceSelection("ra"), userEvent: "input.type.compose" });
	assert.equal(visibleMenu(e.view.state), null);
	assert.equal(detailCoversFormula(e.view.state, e.view.state.field(inlinePreviewStateField)!), false);
	e.view.dispatch({ effects: setComposing.of(false) });
	assert.equal(visibleMenu(e.view.state)?.trigger.query, "fra");
	assert.ok(tab(e.view));
	assert.equal(e.view.state.sliceDoc(), "$\\frac{}{}$");
});

test("the first IME keystroke cannot expand a short code before CodeMirror reports composing", () => {
	const e = editing();
	e.type("ff");
	e.view.dispatch({ effects: setComposing.of(true) });
	assert.equal(pressKey(e.view, "Escape"), false);
	assert.equal(tab(e.view), false);
	assert.equal(e.view.state.sliceDoc(), "$ff $");
	e.view.dispatch({ effects: setComposing.of(false) });
	assert.ok(tab(e.view));
});

test("IME composition leaves menu confirmation and navigation to the input method", () => {
	const e = editing();
	e.type("\\fra");
	const before = e.view.state;
	Object.assign(e.view, { composing: true });
	for (const key of ["Enter", "Tab", "ArrowDown", "ArrowUp", "Escape"]) {
		assert.equal(pressKey(e.view, key), false, key);
	}
	assert.equal(acceptSuggestEntry(e.view, 0), false);
	assert.equal(e.view.state, before);
	Object.assign(e.view, { composing: false });
	assert.ok(tab(e.view));
	assert.equal(e.view.state.sliceDoc(), "$\\frac{}{} $");
});

test("composition does not fall through to Tab navigation and an external jump clears stale markers", () => {
	const e = editing();
	e.type("\\fra");
	assert.ok(tab(e.view));
	Object.assign(e.view, { composing: true });
	assert.equal(tab(e.view), false);
	assert.equal(e.view.state.selection.main.head, 7);
	Object.assign(e.view, { composing: false });
	e.view.dispatch({ selection: { anchor: 3 } });
	assert.equal(e.view.state.field(tabStopsField), null);
});

test("Mod-i toggles only the open suggestion detail, leaving italic to the host otherwise", () => {
	const e = editing();
	const toggle = () => pressKey(e.view, "Mod-i");
	assert.equal(toggle(), false);
	e.type("\\fra");
	const { doc, selection } = e.view.state;
	Object.assign(e.view, { composing: true });
	assert.equal(toggle(), false);
	Object.assign(e.view, { composing: false });
	for (const expected of [false, true]) {
		assert.ok(toggle());
		assert.equal(e.view.state.field(vscodeSuggestField).detailOverride, expected);
		assert.equal(e.view.state.doc, doc);
		assert.ok(e.view.state.selection.eq(selection));
		e.check(true, true);
	}
	e.view.dispatch({ effects: dismissSuggestEffect.of(selection.main.head) });
	assert.equal(toggle(), false);
});

test("Tab requires a continuously typed word, even when bare suggestions are enabled", () => {
	for (const triggerOnBackslashOnly of [true, false]) {
		const part = editing("$alph$", 5);
		part.settings.triggerOnBackslashOnly = triggerOnBackslashOnly;
		part.type("a");
		part.check(false, true);
		assert.equal(tab(part.view), false);
		for (const userEvent of ["input.paste", "input.drop", "undo", "redo", "input.complete", undefined]) {
			const e = editing();
			e.settings.triggerOnBackslashOnly = triggerOnBackslashOnly;
			e.view.dispatch({ ...e.view.state.replaceSelection("alpha"), userEvent });
			e.check(false, true);
			assert.equal(tab(e.view), false, userEvent);
			assert.equal(e.view.state.sliceDoc(), "$alpha $");
		}
	}
	const e = editing("$x+alpha$", 8);
	assert.equal(tab(e.view), false);
	e.view.dispatch({ effects: manualTriggerSuggestEffect.of(null) });
	assert.ok(tab(e.view));
	assert.equal(e.view.state.sliceDoc(), "$x+\\alpha$");
});

test("focus, pointer, selection and composition constrain quick input independently of preview", () => {
	for (const spec of [
		{ effects: endEditingEffect.of(null) },
		{ selection: { anchor: 6 }, userEvent: "select.pointer" },
		{ selection: { anchor: 2 } },
		{ selection: EditorSelection.create([EditorSelection.cursor(1), EditorSelection.cursor(6)]) },
	]) {
		const e = editing();
		e.type("alpha");
		e.view.dispatch(spec);
		e.view.dispatch({ selection: { anchor: 6 } });
		e.check(false, true);
		assert.equal(tab(e.view), false);
	}
	const e = editing();
	e.type("al");
	e.view.dispatch({ ...e.view.state.replaceSelection("pha"), userEvent: "input.type.compose" });
	Object.assign(e.view, { composing: true });
	assert.equal(tab(e.view), false);
	Object.assign(e.view, { composing: false, hasFocus: false });
	assert.equal(tab(e.view), false);
	Object.assign(e.view, { hasFocus: true });
	assert.ok(tab(e.view));
	assert.equal(e.view.state.sliceDoc(), "$\\alpha $");
});

test("backspace can correct fresh input but cannot expose a pre-existing word for expansion", () => {
	for (const fresh of [true, false]) {
		const e = fresh ? editing() : editing("$ffx $", 4);
		if (fresh) e.type("ffx");
		e.view.dispatch({ changes: { from: 3, to: 4 }, userEvent: "delete.backward" });
		assert.equal(tab(e.view), fresh);
	}
});

test("an open menu has exclusive priority and quick input is independent of menu search", () => {
	const e = editing();
	e.type("ff");
	assert.ok(tab(e.view));
	e.settings.triggerOnBackslashOnly = false;
	e.settings.tabToAccept = false;
	e.type("sq");
	e.check(true, true);
	const before = e.view.state;
	assert.equal(tab(e.view), false);
	assert.equal(e.view.state, before);
	e.settings.enableQuickInput = false;
	e.settings.tabToAccept = true;
	assert.ok(tab(e.view));
	assert.equal(e.view.state.sliceDoc(), "$\\frac{\\sqrt{}}{} $");
	const closed = editing();
	closed.settings.enableQuickInput = false;
	closed.type("ff");
	assert.equal(tab(closed.view), false);
	closed.type("+\\ff");
	assert.ok(tab(closed.view));
	assert.equal(closed.view.state.sliceDoc(), "$ff+\\frac{}{} $");
});

test("Escape ends navigation without reinterpreting the same word on the next Tab", () => {
	const e = editing();
	e.type("ff");
	tab(e.view);
	e.type("in");
	e.view.state.facet(keymap).flat().some(key => key.key === "Escape" && key.run?.(e.view));
	assert.equal(e.view.state.field(tabStopsField), null);
	assert.equal(tab(e.view), false);
	assert.equal(e.view.state.sliceDoc(), "$\\frac{in}{} $");
	e.check(false, true);
});

test("an unclosed preview tracks only inserted text across nested edits and cursor movement", () => {
	for (const enableTabStops of [true, false]) {
		const e = editing("$ trailing prose");
		e.settings.enableTabStops = enableTabStops;
		const preview = () => e.view.state.field(inlinePreviewStateField)?.content;
		e.type("ff");
		assert.ok(tab(e.view));
		assert.equal(preview(), "\\frac{}{}");
		e.type("sq");
		assert.ok(tab(e.view));
		e.type("x");
		assert.equal(preview(), "\\frac{\\sqrt{x}}{}");
		e.view.dispatch({ effects: endEditingEffect.of(null) });
		e.view.dispatch({ selection: { anchor: e.view.state.sliceDoc().indexOf("{}") + 1 } });
		e.type("2");
		assert.equal(preview(), "\\frac{\\sqrt{x}}{2}");
		e.view.dispatch({ changes: { from: 0, insert: "intro " } });
		assert.equal(preview(), "\\frac{\\sqrt{x}}{2}");
		e.view.dispatch({ selection: { anchor: e.view.state.sliceDoc().indexOf(" trailing") } });
		e.view.dispatch({ selection: { anchor: 14 } });
		assert.equal(preview(), "\\frac{\\sqrt{x}}{2}");
		e.view.dispatch({ changes: { from: e.view.state.sliceDoc().indexOf(" trailing"), insert: "+y$" } });
		assert.equal(preview(), "\\frac{\\sqrt{x}}{2}+y");
	}
});

test("replacing or leaving an open formula discards its inserted suffix", () => {
	const e = editing("$ prose");
	e.type("ff");
	tab(e.view);
	e.view.dispatch({ changes: { from: 0, to: e.view.state.doc.length, insert: "$a prose" },
		selection: { anchor: 2 }, userEvent: "input.paste" });
	assert.equal(e.view.state.field(inlinePreviewStateField)?.content, "a");
	e.view.dispatch({ selection: { anchor: 0 } });
	e.check(false, false);
});

function pressKey(view: EditorView, key: string): boolean {
	return view.state.facet(keymap).flat().some(binding => binding.key === key && binding.run?.(view));
}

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

test("hidden suggestions keep their selection without intercepting keys", () => {
	const e = editing();
	e.type("\\fra");
	assert.ok(pressKey(e.view, "ArrowDown"));
	const original = visibleMenu(e.view.state);
	assert.ok(original);
	assert.ok(togglePopups(e.view, true));
	assert.equal(popupsHidden(e.view.state), false);
	assert.ok(togglePopups(e.view));
	assert.equal(visibleMenu(e.view.state), null);
	for (const key of ["ArrowDown", "Home", "Tab", "Enter", "Mod-i"]) {
		assert.equal(pressKey(e.view, key), false, key);
	}
	assert.equal(acceptSuggestEntry(e.view), false);
	assert.ok(togglePopups(e.view));
	assert.equal(visibleMenu(e.view.state), original);
	assert.ok(triggerSuggestOnView(e.view));
	e.check(false, true);
	assert.ok(triggerSuggestOnView(e.view));
	e.check(true, true);
	assert.equal(visibleMenu(e.view.state)?.detailOverride, null);
	assert.ok(toggleSuggestDetail(e.view));
	assert.equal(visibleMenu(e.view.state)?.detailOverride, false);
});

test("popup visibility follows one formula and explicit completion restores it", () => {
	const e = editing("$x$ and $y$", 2);
	assert.ok(togglePopups(e.view));
	e.view.dispatch({ changes: { from: 0, insert: "intro " } });
	e.type("\\fra");
	assert.ok(popupsHidden(e.view.state));
	assert.equal(visibleMenu(e.view.state), null);
	assert.ok(togglePopups(e.view));
	assert.ok(visibleMenu(e.view.state));
	togglePopups(e.view);
	assert.ok(triggerSuggestOnView(e.view));
	assert.ok(!popupsHidden(e.view.state));
	togglePopups(e.view);
	e.view.dispatch({ selection: { anchor: e.view.state.doc.length - 1 } });
	assert.ok(!popupsHidden(e.view.state));
	e.view.dispatch({ selection: { anchor: 0 } });
	assert.equal(togglePopups(e.view), false);
});

test("only actionable quick input gets an inline cue, including after a settings refresh", () => {
	const e = editing();
	const marks = () => e.view.state.facet(EditorView.decorations)
		.reduce((n, d) => n + (typeof d === "function" ? 0 : d.size), 0);
	e.type("ff");
	assert.equal(quickInputAt(e.view.state)?.entry.id, "frac");
	assert.equal(marks(), 1);
	e.settings.enableGhostText = false;
	e.view.dispatch(refreshEditorSettings());
	assert.equal(marks(), 0);
	assert.ok(quickInputAt(e.view.state));
	e.settings.enableGhostText = true;
	e.settings.enableQuickInput = false;
	e.view.dispatch(refreshEditorSettings());
	assert.equal(marks(), 0);
	assert.equal(tab(e.view), false);
	e.settings.enableQuickInput = true;
	e.type("q");
	assert.equal(marks(), 0);
	assert.equal(tab(e.view), false);
	e.view.dispatch({ changes: { from: 3, to: 4 }, userEvent: "delete.backward" });
	assert.equal(marks(), 1);
	assert.ok(tab(e.view));
	e.type("sin");
	assert.equal(quickInputAt(e.view.state), null);
	assert.ok(tab(e.view));
	assert.equal(e.view.state.sliceDoc(), "$\\frac{sin}{} $");
});

test("open display math previews the entire inserted grid while keeping following prose out", () => {
	const e = editing("$$\n\nfollowing", 3);
	e.settings.previewBlockMath = true;
	e.type("bmat2x3");
	assert.ok(tab(e.view));
	const preview = () => e.view.state.field(inlinePreviewStateField)?.content;
	assert.ok(preview()?.endsWith("\\end{bmatrix}"));
	assert.ok(gridKey(e.view, "row"));
	assert.equal(preview(), e.view.state.sliceDoc(2).split("\nfollowing")[0]);
});

test("commands ignore editors without the plugin extensions", () => {
	const view = testView("$x$", 2, []);
	assert.equal(togglePopups(view, true), false);
	assert.equal(resumeGridNavigation(view, true), false);
});

test("no editor binding shadows native commands or consumes Enter in a matrix", () => {
	const doc = "$\\begin{matrix}a & b\\end{matrix}$";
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
	const doc = "$\\begin{matrix}a & b\\end{matrix}$";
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
	const doc = "$\\begin{matrix}a & b\\end{matrix}$";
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

test("Enter follows the confirmation setting inside a matrix", () => {
	const doc = "$\\begin{matrix}a & b\\end{matrix}$";
	const e = editing(doc, doc.indexOf("&"));
	e.type("\\fra");
	e.settings.enterToAccept = false;
	const before = e.view.state;
	assert.equal(pressKey(e.view, "Enter"), false);
	assert.equal(e.view.state, before);
	e.settings.enterToAccept = true;
	assert.ok(pressKey(e.view, "Enter"));
	assert.ok(e.view.state.sliceDoc().includes("\\frac{}{}"));
});
