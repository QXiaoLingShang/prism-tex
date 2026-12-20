import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function generate(log: string, chinese: string, tag = "1.2.3", version = "1.2.3") {
	const cwd = mkdtempSync(join(tmpdir(), "prism-tex-notes-"));
	try {
		writeFileSync(join(cwd, "package.json"), JSON.stringify({ version, homepage: "https://example.com" }));
		writeFileSync(join(cwd, "manifest.json"), JSON.stringify({ version: "1.2.3" }));
		writeFileSync(join(cwd, "CHANGELOG.md"), log);
		writeFileSync(join(cwd, "CHANGELOG_CN.md"), chinese);
		return spawnSync(process.execPath, [resolve("scripts/release-notes.mjs"), tag], { cwd, encoding: "utf8", timeout: 5000 });
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
}

function rejects(result: ReturnType<typeof generate>, expected: RegExp) {
	assert.equal(result.status, 1, result.stderr);
	assert.match(result.stderr, expected);
}

describe("Release notes", () => {
	test("dated sections preserve categories and exclude other versions and link definitions", () => {
		const log = [
			"# Changelog", "## [Unreleased] - 1.2.4", "Next", "## [1.2.3] - 2026-01-01",
			"### Added", "", "- New", "## [1.2.2] - 2025-12-31", "Old",
			"[1.2.2]: https://example.com",
		].join("\r\n");
		const result = generate(log, log.replace("Added", "新增").replace("- New", "- 新功能"));
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stdout.trim(), [
			"### Added", "", "- New", "", "<details>", "<summary>简体中文</summary>", "",
			"### 新增", "", "- 新功能", "", "</details>", "",
			"[Full changelog](https://example.com/compare/1.2.2...1.2.3)",
		].join("\n"));
	});

	test("unreleased entries identify the target version without a release date", () => {
		const result = generate("## [Unreleased] - 1.2.3\n- New\n\n[Unreleased]: https://example.com",
			"## [未发布] - 1.2.3\n- 新增\n\n[未发布]: https://example.com");
		assert.equal(result.status, 0, result.stderr);
		assert.match(result.stdout, /- New/);
		assert.match(result.stdout, /- 新增/);
		assert.doesNotMatch(result.stdout, /example.com|Unreleased|未发布/);
	});

	test("release notes reject missing, empty or duplicate entries in either language", () => {
		const log = "## [1.2.3] - 2026-01-01\n- New";
		for (const invalid of [
			log.replace("1.2.3", "1.2.30"),
			"## [1.2.3] - 2026-01-01\n\n[1.2.3]: https://example.com",
			log + "\n" + log,
		]) {
			rejects(generate(invalid, log), /Expected one non-empty/);
			rejects(generate(log, invalid), /Expected one non-empty/);
		}
	});

	test("release notes reject inconsistent dates and previous versions", () => {
		const log = "## [1.2.3] - 2026-01-01\n- New";
		rejects(generate(log, log.replace("2026", "2025")), /must match/);
		rejects(generate(log, log + "\n## [1.2.2] - 2025-12-31\n- Old"), /must match/);
	});

	test("release tags must agree with both version files", () => {
		const log = "## [1.2.3] - 2026-01-01\n- New";
		rejects(generate(log, log, "v1.2.3"), /must match/);
		rejects(generate(log, log, "1.2.3", "1.2.2"), /must match/);
	});

	test("the current plugin version has release notes", () => {
		const result = spawnSync(process.execPath, ["scripts/release-notes.mjs"], { encoding: "utf8", timeout: 5000 });
		assert.equal(result.status, 0, result.stderr);
		assert.ok(result.stdout.trim());
	});
});
