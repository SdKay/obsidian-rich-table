import esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const r = await esbuild.build({
	entryPoints: [path.join(here, 'embed-entry.ts')], outfile: path.join(here, 'embed.generated.js'),
	bundle: true, format: 'iife', platform: 'browser', target: 'chrome120', loader: { '.yaml': 'text' }, logLevel: 'warning', metafile: true,
});
const inputs = Object.keys(r.metafile.inputs);
const leaked = inputs.filter(f => f.includes('node_modules/obsidian') || f.includes('@codemirror'));
if (leaked.length) { console.error('the embed bundle reaches', leaked); process.exit(1); }
console.log('embed bundle:', inputs.length, 'files');
