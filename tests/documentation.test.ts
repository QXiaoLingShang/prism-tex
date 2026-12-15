import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

// Include tracked files even if they were force-added despite .gitignore.
test("published documentation excludes local review notes and references", { skip: !existsSync(".git") }, () => {
	const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
		encoding: "utf8",
	}).split("\0");
	const localNote = /(?:^|[^\p{L}\p{N}])reviews?(?:\/|(?:[-_.][\w.-]+)?\.(?:md|html)\b)/iu;

	for (const file of files) {
		if (!/\.(?:md|html)$/i.test(file) || !existsSync(file)) continue;
		assert.doesNotMatch(file, localNote, `Keep local notes outside Git: ${file}`);
		const content = readFileSync(file, "utf8").replace(/\\/g, "/");
		assert.doesNotMatch(content, localNote, `Remove the local note reference in ${file}`);
	}
});
