import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

function generate(log: string, tag = "1.2.3", version = "1.2.3") {
	const cwd = mkdtempSync(join(tmpdir(), "prism-tex-notes-"));
	try {
		writeFileSync(join(cwd, "package.json"), JSON.stringify({ version, homepage: "https://example.com" }));
		writeFileSync(join(cwd, "manifest.json"), JSON.stringify({ version: "1.2.3" }));
		writeFileSync(join(cwd, "CHANGELOG.md"), log);
		return spawnSync(process.execPath, [resolve("release-notes.mjs"), tag], { cwd, encoding: "utf8" });
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
}

test("release notes preserve bilingual subsections and link to the previous tag", () => {
	const result = generate([
		"# Changelog", "## Unreleased", "Next", "## 1.2.3 - 2026-01-01",
		"### Added", "New", "", "### 中文", "新增", "## 1.2.2", "Old",
	].join("\r\n"));
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stdout.trim(), "### Added\nNew\n\n### 中文\n新增\n\n[Full changelog](https://example.com/compare/1.2.2...1.2.3)");
});

test("release notes reject missing, empty or duplicate sections", () => {
	for (const log of ["## 1.2.30\nOther", "## 1.2.3\n\n## 1.2.2\nOld", "## 1.2.3\nOne\n## 1.2.3\nTwo"]) {
		const result = generate(log);
		assert.notEqual(result.status, 0);
		assert.match(result.stderr, /Expected one non-empty/);
	}
});

test("release tags must agree with both version files", () => {
	const log = "## 1.2.3\nNew";
	assert.match(generate(log, "v1.2.3").stderr, /must match/);
	assert.match(generate(log, "1.2.3", "1.2.2").stderr, /must match/);
});

test("the current plugin version has release notes", () => {
	const result = spawnSync(process.execPath, ["release-notes.mjs"], { encoding: "utf8" });
	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.trim());
});
