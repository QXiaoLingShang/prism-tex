import { build } from "esbuild";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const testFiles = readdirSync("tests")
	.filter((f) => f.endsWith(".test.ts"))
	.map((f) => join("tests", f));

const outDir = mkdtempSync(join(tmpdir(), "prism-tex-tests-"));

try {
	await build({
		entryPoints: testFiles,
		bundle: true,
		alias: { obsidian: "./tests/obsidian.ts" },
		platform: "node",
		format: "esm",
		outdir: outDir,
		outExtension: { ".js": ".mjs" },
		target: "node20",
		logLevel: "silent",
	});

	const builtFiles = readdirSync(outDir)
		.filter((f) => f.endsWith(".mjs"))
		.map((f) => join(outDir, f));

	const res = spawnSync(process.execPath, ["--test", ...builtFiles], {
		stdio: "inherit",
	});
	process.exitCode = res.status ?? 1;
} finally {
	rmSync(outDir, { recursive: true, force: true });
}
