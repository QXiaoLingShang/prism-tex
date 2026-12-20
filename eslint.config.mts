import tseslint from "typescript-eslint";
import obsidianmd from "eslint-plugin-obsidianmd";
import globals from "globals";
import { globalIgnores } from "eslint/config";

export default tseslint.config(
	{
		languageOptions: {
			globals: {
				...globals.browser,
			},
			parserOptions: {
				projectService: {
					allowDefaultProject: [
						"eslint.config.mjs",
						"eslint.config.mts",
						"scripts/release-notes.mjs",
					],
				},
				tsconfigRootDir: import.meta.dirname,
			},
		},
	},
	...obsidianmd.configs.recommended,
	{
		files: ["scripts/release-notes.mjs"],
		languageOptions: { globals: globals.node },
		rules: { "obsidianmd/no-nodejs-modules": "off" },
	},
	{
		files: ["tests/**/*.ts", "vitest.config.ts"],
		languageOptions: {
			globals: globals.node,
			parserOptions: { projectService: false, project: "./tsconfig.test.json" },
		},
		rules: {
			"obsidianmd/no-nodejs-modules": "off",
			"@typescript-eslint/no-unused-vars": "error",
		},
	},
	globalIgnores([
		"node_modules",
		"dist",
		"locales",
		"esbuild.config.mjs",
		"eslint.config.mjs",
		"eslint.review.config.mjs",
		"eslint.config.mts",
		"scripts/version-bump.mjs",
		"versions.json",
		"main.js",
	]),
);
