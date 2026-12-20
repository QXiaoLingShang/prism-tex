import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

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
		},
	},
});
