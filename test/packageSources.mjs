// The tests run the packages from their sources: a test that reaches into a source file and the plugin code that
// imports the package must get the same module, or the renderer's module state would be in two copies.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packages = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../rich-table/packages');
if (!existsSync(packages)) {
	throw new Error('The tests need the rich-table repository beside this one, at the tag of the installed version: see CLAUDE.md.');
}

export const PACKAGE_SOURCES = Object.fromEntries(Object.entries({
	'@sdkxyx/rich-table-core': 'core/src/core.ts',
	'@sdkxyx/rich-table-core/internal': 'core/src/coreInternal.ts',
	'@sdkxyx/rich-table-render': 'render/src/embed/index.ts',
	'@sdkxyx/rich-table-render/internal': 'render/src/embed/internal.ts',
	'@sdkxyx/rich-table-render/host/check': 'render/src/embed/hostCheck.ts',
	'@sdkxyx/rich-table-editor': 'editor/src/index.ts',
	'@sdkxyx/rich-table-editor/internal': 'editor/src/internal.ts',
	'@sdkxyx/rich-table-xlsx': 'xlsx/src/index.ts',
	'@sdkxyx/rich-table-xlsx/source': 'xlsx/src/source.ts',
}).map(([name, file]) => [name, path.join(packages, file)]));

/** esbuild: each package name, exactly, resolves to its source. */
export const packageSourcesPlugin = {
	name: 'package-sources',
	setup(build) {
		build.onResolve({ filter: /^@sdkxyx\// }, args => (PACKAGE_SOURCES[args.path] ? { path: PACKAGE_SOURCES[args.path] } : undefined));
	},
};
