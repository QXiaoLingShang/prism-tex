import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

describe("Published documentation", () => {
	test("published documentation excludes local review notes and references", () => {
		assert.ok(existsSync(".git"), "Documentation checks require a Git checkout");
		// Include force-added files even when ignored.
		const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
			encoding: "utf8", timeout: 5000,
		}).split("\0");
		const localNote = /(?:^|[^\p{L}\p{N}])reviews?(?:\/|(?:[-_.][\w.-]+)?\.(?:md|html)\b)/iu;

		for (const file of files) {
			if (!/\.(?:md|html)$/i.test(file) || !existsSync(file)) continue;
			assert.doesNotMatch(file, localNote, `Keep local notes outside Git: ${file}`);
			const content = readFileSync(file, "utf8").replace(/\\/g, "/");
			assert.doesNotMatch(content, localNote, `Remove the local note reference in ${file}`);
		}
	});
});
