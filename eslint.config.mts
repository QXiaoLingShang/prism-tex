import tseslint from "typescript-eslint";
import obsidianmd from "eslint-plugin-obsidianmd";
import globals from "globals";
import { globalIgnores } from "eslint/config";

// Type imports cross the same boundaries as value imports.
function restrictImports(files: string[], regex: string, message: string) {
	return {
		files,
		rules: {
			"no-restricted-imports": ["error", { patterns: [{ regex, message }] }] as const,
		},
	};
}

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
	restrictImports(["src/catalog/**/*.ts"], "(^|/)(editor|features|plugin|i18n|ui|settings|main)(/|$)|^(obsidian|@codemirror/)",
		"Pass descriptions and rule data into the catalog. Keep it independent of the host and UI."),
	restrictImports(["src/editor/**/*.ts", "src/i18n/**/*.ts", "src/settings/**/*.ts", "src/ui/**/*.ts"],
		"(^|/)(features|plugin|main)(/|$)", "Shared code cannot depend on feature or plugin assembly."),
	restrictImports(["src/features/**/*.ts"], "(^|/)(plugin|main)(/|$)",
		"Register host bindings in plugin/, outside the features."),
	restrictImports(["src/math/**/*.ts", "src/ui/floating/geometry.ts"], "^(?!\\.\\.?/)|(^|/)(catalog|editor|features|plugin|i18n|ui|settings|main)(/|$)",
		"Keep syntax and geometry independent of the host and other layers."),
	{
		files: ["src/math/**/*.ts", "src/ui/floating/geometry.ts"],
		rules: {
			"no-restricted-globals": ["error", "document", "window", "navigator", "createEl", "createDiv", "createSpan"],
		},
	},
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
