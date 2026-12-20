import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Vitest's perFile option replaces the aggregate check. Give each source its
// own threshold so a new untested module cannot hide behind the overall score.
const fileThresholds = Object.fromEntries(
	readdirSync(new URL("./src/", import.meta.url), { recursive: true, encoding: "utf8" })
		.filter(file => file.endsWith(".ts") && !file.endsWith(".d.ts"))
		.map(file => ["src/" + file.replace(/\\/g, "/"), { lines: 70 }]),
);

export default defineConfig({
	root: fileURLToPath(new URL(".", import.meta.url)),
	resolve: {
		alias: { obsidian: fileURLToPath(new URL("./tests/support/obsidian.mock.ts", import.meta.url)) },
	},
	test: {
		include: ["tests/**/*.test.ts"],
		allowOnly: false,
		passWithNoTests: false,
		testTimeout: 10_000,
		pool: "threads",
		maxWorkers: 4,
		minWorkers: 1,
		restoreMocks: true,
		coverage: {
			provider: "v8",
			include: ["src/**/*.ts"],
			exclude: ["src/**/*.d.ts"],
			reporter: ["text", "json-summary"],
			thresholds: {
				lines: 90, statements: 90, functions: 90, branches: 90,
				...fileThresholds,
			},
		},
	},
});
