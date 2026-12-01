// Builds @rich-table/core from the plugin's own sources: the package is a distribution of src/core.ts and what it
// imports, never a copy of it. Run from anywhere: `node packages/core/build.mjs`.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const dist = join(here, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const shared = {
	bundle: true,
	platform: 'neutral',
	target: 'es2021',
	logLevel: 'warning',
	// `yaml` is the caller's to install; the main entry needs none, so it is only ever imported by ./yaml. The package
	// itself is external too, so ./yaml reaches the one copy of the core the caller imports, not a second bundled one.
	external: ['yaml', '@rich-table/core'],
};

for (const entry of ['index', 'yaml']) {
	for (const [format, ext] of [['esm', 'js'], ['cjs', 'cjs']]) {
		await build({ ...shared, entryPoints: [join(here, 'src', `${entry}.ts`)], format, outfile: join(dist, `${entry}.${ext}`) });
	}
}

execFileSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', join(here, 'tsconfig.json')], { stdio: 'inherit' });
// A consumer that resolves modules the way current Node does (`NodeNext`) needs the extension on every relative import
// in a declaration file; tsc writes none.
function addExtensions(dir) {
	for (const name of readdirSync(dir)) {
		const file = join(dir, name);
		if (statSync(file).isDirectory()) { addExtensions(file); continue; }
		if (!name.endsWith('.d.ts')) continue;
		const text = readFileSync(file, 'utf8');
		const fixed = text.replace(/(from\s+['"])(\.{1,2}\/[^'"]+?)(['"])/g, (whole, a, path, c) => (/\.[a-z]+$/.test(path) ? whole : `${a}${path}.js${c}`));
		if (fixed !== text) writeFileSync(file, fixed);
	}
}
addExtensions(join(dist, 'types'));
writeFileSync(join(dist, 'index.d.ts'), "export * from './types/core.js';\n");
writeFileSync(join(dist, 'yaml.d.ts'), 'export {};\n');
