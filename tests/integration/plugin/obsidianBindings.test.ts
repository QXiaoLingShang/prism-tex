// @vitest-environment jsdom
import { describe, expect, test, vi } from "vitest";
import { bindDetailShortcut } from "../../../src/plugin/obsidianBindings.ts";
import { visibleMenu } from "../../../src/features/completion/completionState.ts";
import { host } from "../../support/host.helper.ts";
import { mountEditor } from "../../support/view.helper.ts";
import { requireApiVersion } from "../../support/obsidian.mock.ts";

describe("Obsidian detail shortcut", () => {
	test("ignores another editor, unsupported hosts and invalid editor handles", () => {
		const { view } = mountEditor();
		expect(bindDetailShortcut(host({}).bindings, view)).toBeUndefined();
		expect(bindDetailShortcut(host(mountEditor().view).bindings, view)).toBeUndefined();
		requireApiVersion.mockReturnValueOnce(false);
		expect(bindDetailShortcut(host(view).bindings, view)).toBeUndefined();
	});

	test("only handles Mod-i inside the active editor with an open menu and restores the host binding", () => {
		const e = mountEditor();
		const { bindings, active } = host(e.view);
		const release = bindDetailShortcut(bindings, e.view);
		const handler = active.scope.handler;
		if (!release || !handler) throw new Error("Shortcut not registered");
		expect(handler.modifiers).toEqual(["Mod"]);
		expect(handler.key).toBe("i");
		const event = new KeyboardEvent("keydown");
		const path = vi.spyOn(event, "composedPath");
		path.mockReturnValue([e.view.contentDOM]);
		expect(handler.run(event)).toBeUndefined();
		e.type("\\fra");
		path.mockReturnValueOnce([document.body]);
		expect(handler.run(event)).toBeUndefined();
		vi.spyOn(event, "getModifierState").mockReturnValueOnce(true);
		expect(handler.run(event)).toBeUndefined();
		expect(handler.run(new KeyboardEvent("keydown", { isComposing: true }))).toBeUndefined();
		expect(handler.run(event)).toBe(false);
		expect(visibleMenu(e.view.state)?.detailOverride).toBe(false);
		release();
		expect(active.scope.handler).toBeUndefined();
	});
});
