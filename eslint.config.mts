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
						"scripts/locale-types.mjs",
					],
				},
				tsconfigRootDir: import.meta.dirname,
			},
		},
	},
	...obsidianmd.configs.recommended,
	{
		files: ["scripts/release-notes.mjs", "scripts/locale-types.mjs"],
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
	{
		files: ["tests/**/*.test.ts"],
		rules: {
			"no-restricted-syntax": [
				"error",
				{
					selector: "Program > ExpressionStatement > CallExpression[callee.name=/^(test|it)$/]",
					message: "Group related tests in describe().",
				},
				{
					selector: "MemberExpression[object.name=/^(test|it|describe|suite)$/][property.name=/^(skip|only|todo|skipIf|runIf)$/]",
					message: "Keep every committed test active. Filter locally with the Vitest CLI.",
				},
				{
					selector: "TSAsExpression > TSAsExpression[typeAnnotation.type='TSUnknownKeyword']",
					message: "Keep host type bridges in tests/support/.",
				},
			],
		},
	},
	globalIgnores([
		"coverage",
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
