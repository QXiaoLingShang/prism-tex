import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { type TransactionSpec } from "@codemirror/state";
import { acceptSuggestEntry } from "../../../../src/features/completion/completionActions.ts";
import { manualTriggerSuggestEffect } from "../../../../src/features/completion/completionState.ts";
import { tabStopsField } from "../../../../src/features/navigation/tabStopState.ts";
import { editing, tab, pressKey } from "../../../support/editor.helper.ts";
import { matrix } from "../../../fixtures/matrix.ts";

describe("Completion acceptance", () => {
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

	test("Enter follows the confirmation setting inside a matrix", () => {
		const doc = matrix;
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
});
