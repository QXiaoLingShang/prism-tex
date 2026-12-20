import compat from "eslint-plugin-obsidianmd-compat";
import tseslint from "typescript-eslint";

// Keep the regular lint pass on the current plugin. These two older rules
// flag style resets and API calls that newer versions deliberately accept.
const source = {
	files: ["src/**/*.ts"],
	ignores: ["**/*.d.ts"],
	languageOptions: {
		parser: tseslint.parser,
		parserOptions: {
			project: "./tsconfig.review.json",
			tsconfigRootDir: import.meta.dirname,
		},
	},
	plugins: {
		"@typescript-eslint": tseslint.plugin,
		"obsidianmd": compat,
	},
	rules: {
		"obsidianmd/no-static-styles-assignment": "error",
		"obsidianmd/no-unsupported-api": "error",
		"@typescript-eslint/no-unsafe-assignment": "warn",
		"@typescript-eslint/no-unsafe-call": "warn",
		"@typescript-eslint/no-unsafe-member-access": "warn",
		"@typescript-eslint/no-unsafe-argument": "warn",
		"@typescript-eslint/no-unsafe-return": "warn",
	},
};

export default tseslint.config(source, {
	...source,
	files: ["tests/**/*.ts", "vitest.config.ts"],
	languageOptions: {
		...source.languageOptions,
		parserOptions: { ...source.languageOptions.parserOptions, project: "./tsconfig.test.json" },
	},
});
