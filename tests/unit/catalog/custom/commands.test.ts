import { describe, expect, test } from "vitest";
import { readCustomCommands } from "../../../../src/catalog/custom/commands.ts";
import type { LatexEntry } from "../../../../src/catalog/types.ts";

describe("Custom commands", () => {
	test("an exact override keeps the built-in identity, aliases and quick name", () => {
		const original: LatexEntry = {
			id: "root", label: "\\sqrt{}", category: "structure", mode: "command",
			quickName: "sqrt", aliases: ["radical"], insert: "\\sqrt{$1}$0", preview: "\\sqrt{x}",
		};
		const result = readCustomCommands("\\sqrt{} = \\sqrt[3]{$1}$0 | Cube root", [original]);
		expect(result.issue).toBeUndefined();
		expect(result.entries).toMatchObject([{
			id: "root", category: "custom", aliases: ["radical"], quickName: "sqrt",
			description: "Cube root", preview: "\\sqrt[3]{x}",
		}]);
		expect(original.insert).toBe("\\sqrt{$1}$0");
	});

	test("reports the first physical error while retaining valid entries for draft previews", () => {
		const result = readCustomCommands("# comment\r\nmat2x3 = X\r\nbad = $0+$0\r\nok = A\r\nok = B");
		expect(result.issue).toEqual({ line: 2, code: "conflict" });
		expect(result.entries).toMatchObject([{ id: "custom:ok", insert: "B" }]);
	});
});
