import obsidianmd from 'eslint-plugin-obsidianmd';
import globals from 'globals';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig(
	globalIgnores([
		'node_modules',
		'dist',
		'tmp',
		'test',
		'esbuild.config.mjs',
		'changelog-gen.mjs',
		'static-export-css-gen.mjs',
		'packages',
		// Node command-line tool for agents, not plugin code: it prints to the terminal by design.
		'src/cli.ts',
		'skills',
		'vitest.config.ts',
		'playwright.config.ts',
		'version-bump.mjs',
		'lockfile-normalize.mjs',
		'versions.json',
		'main.js',
		'package.json',
		'package-lock.json',
		'tsconfig.json',
	]),
	{
		languageOptions: {
			globals: {
				...globals.browser,
				// tableBlock.ts's openXlsxFileExternally requires('electron')
				// synchronously (see its own doc comment for why not a dynamic
				// import) — the only Node-global usage in this codebase so far.
				...globals.node,
			},
			parserOptions: {
				projectService: {
					allowDefaultProject: ['eslint.config.mts', 'manifest.json', 'vitest.config.ts', 'playwright.config.ts', 'playwright.perf.config.ts'],
				},
				tsconfigRootDir: import.meta.dirname,
				extraFileExtensions: ['.json'],
			},
		},
	},
	...obsidianmd.configs.recommended,
	{
		// The embed layer is for pages that are not Obsidian. It has to work before the element helpers these rules ask for
		// exist (it is what installs them) and must not name a window other than the one it is given, so the two rules that
		// steer code toward Obsidian's helpers do not apply to it. Every other rule does. The same holds for a piece of
		// drawing that a host-free layer and the plugin share (blockBanner.ts): it is drawn into whatever document it is given.
		files: ['src/embed/**/*.ts', 'src/blockBanner.ts'],
		rules: {
			'obsidianmd/prefer-create-el': 'off',
			'obsidianmd/no-global-this': 'off',
		},
	},
);
