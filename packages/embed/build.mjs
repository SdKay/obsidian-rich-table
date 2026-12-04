// Builds @rich-table/embed from the plugin's own sources, as @rich-table/core is: a distribution of src/embed and what
// it imports, never a copy. `node packages/embed/build.mjs`.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const dist = join(here, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

// A warning is a build that did something other than what was asked (a dropped import, a missing file): it fails the build.
const shared = { bundle: true, platform: 'browser', target: 'chrome120', logLevel: 'silent', loader: { '.yaml': 'text' }, metafile: true };
const noWarnings = (name, result) => { if (result.warnings.length) throw new Error(`${name}: ${result.warnings.map(w => w.text).join('; ')}`); };

// The module build: no YAML reader and no language source inside; the host installs both.
const esm = await build({ ...shared, entryPoints: [join(root, 'src/embed/index.ts')], format: 'esm', outfile: join(dist, 'embed.js') });
// The placeholder alone, for the host's own build step (a static-site generator, a Markdown pipeline): a few lines of
// text handling that run in Node, with none of the renderer.
const placeholder = await build({ ...shared, platform: 'neutral', entryPoints: [join(root, 'src/embed/placeholder.ts')], format: 'esm', outfile: join(dist, 'placeholder.js') });
// A CommonJS copy: a generator that loads its plugins as scripts (Hexo does, in a VM) cannot `import()` a module.
const placeholderCjs = await build({ ...shared, platform: 'neutral', entryPoints: [join(root, 'src/embed/placeholder.ts')], format: 'cjs', outfile: join(dist, 'placeholder.cjs') });
// The script build: everything a plain page needs, as one file defining `window.RichTable`.
const iife = await build({ ...shared, entryPoints: [join(here, 'src/iife.ts')], format: 'iife', minify: true, outfile: join(dist, 'embed.iife.js') });

for (const [name, result] of [['embed.js', esm], ['embed.iife.js', iife], ['placeholder.js', placeholder], ['placeholder.cjs', placeholderCjs]]) {
	noWarnings(name, result);
	const leaked = Object.keys(result.metafile.inputs).filter(f => f.includes('node_modules/obsidian') || f.includes('@codemirror'));
	if (leaked.length) throw new Error(`${name} reaches ${leaked.join(', ')}`);
}

copyFileSync(join(root, 'styles.css'), join(dist, 'rich-table.css'));
copyFileSync(join(root, 'src/embed/themeDefaults.css'), join(dist, 'theme-defaults.css'));

execFileSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', join(here, 'tsconfig.json')], { stdio: 'inherit' });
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
writeFileSync(join(dist, 'index.d.ts'), "export * from './types/embed/index.js';\n");
writeFileSync(join(dist, 'placeholder.d.ts'), "export * from './types/embed/placeholder.js';\n");
// Where the files are, for a host's build step that has to copy them into a site or a web view (a path, not a guess at
// the package's layout). Written beside the files, so it is right wherever the package is installed.
writeFileSync(join(dist, 'assets.cjs'), `const { join } = require('node:path');
module.exports = {
	/** The renderer's stylesheet. */
	css: join(__dirname, 'rich-table.css'),
	/** Values for the theme variables the stylesheet reads; a host overrides the ones it wants to differ. */
	themeDefaults: join(__dirname, 'theme-defaults.css'),
	/** The renderer as one script that defines \`window.RichTable\`. */
	script: join(__dirname, 'embed.iife.js'),
};
`);
// The same paths for a build step that is an ES module (a bundler config, a script with `import`).
writeFileSync(join(dist, 'assets.js'), `import { fileURLToPath } from 'node:url';
const here = (name) => fileURLToPath(new URL(name, import.meta.url));
export const css = here('./rich-table.css');
export const themeDefaults = here('./theme-defaults.css');
export const script = here('./embed.iife.js');
export default { css, themeDefaults, script };
`);
writeFileSync(join(dist, 'assets.d.ts'), 'export declare const css: string;\nexport declare const themeDefaults: string;\nexport declare const script: string;\ndeclare const assets: { css: string; themeDefaults: string; script: string };\nexport default assets;\n');
writeFileSync(join(dist, 'assets.d.cts'), 'export declare const css: string;\nexport declare const themeDefaults: string;\nexport declare const script: string;\n');
console.log('built @rich-table/embed');
