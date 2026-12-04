// What a user of @rich-table/embed gets, checked the way they get it: the package is built, packed and installed into an
// empty project that has no Obsidian. What needs a browser is in package.browser.test.mjs. `npm run test:package`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const BLOCK = '---\nversion: 3\nactive_sheet: s_1\nsheets:\n  - id: s_1\n    name: One\n    columns:\n      - { id: c_a, name: A }\n    rows:\n      - { id: r_a, cells: { c_a: "2026-07-17" } }\n  - id: s_2\n    name: Two\n    columns:\n      - { id: c_a, name: A }\n    rows:\n      - { id: r_a, cells: { c_a: other } }\n---\n';

const project = mkdtempSync(join(tmpdir(), 'rich-table-embed-'));
process.on('exit', () => rmSync(project, { recursive: true, force: true }));
const pkg = () => join(project, 'node_modules/@rich-table/embed');

test('the package builds, packs and installs into an empty project', () => {
	run(process.execPath, [join(here, 'build.mjs')], root);
	const packed = run('npm', ['pack', '--pack-destination', project, '--silent'], here).trim().split('\n').pop();
	writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'consumer', version: '1.0.0', private: true, type: 'module' }));
	run('npm', ['install', '--no-save', '--no-audit', '--no-fund', '--ignore-scripts', join(project, packed)], project);
	for (const file of ['dist/embed.js', 'dist/embed.iife.js', 'dist/rich-table.css', 'dist/theme-defaults.css', 'dist/index.d.ts']) assert.ok(existsSync(join(pkg(), file)), file);
});

test('nothing Obsidian is installed with it, or named by it', () => {
	assert.ok(!existsSync(join(project, 'node_modules/obsidian')));
	for (const file of ['dist/embed.js', 'dist/embed.iife.js']) {
		const text = readFileSync(join(pkg(), file), 'utf8');
		assert.ok(!/from\s*["']obsidian["']|require\(["']obsidian["']\)/.test(text), file);
		assert.ok(!/@codemirror/.test(text), `${file} carries an editor library`);
	}
});

test('the declarations stand on their own: they name no Obsidian type and need no other package', () => {
	for (const file of readdirSync(join(pkg(), 'dist/types'), { recursive: true }).filter(f => String(f).endsWith('.d.ts'))) {
		const text = readFileSync(join(pkg(), 'dist/types', String(file)), 'utf8');
		assert.ok(!/from\s*["']obsidian["']/.test(text), String(file));
	}
});

test('a build step in Node, which has no DOM, can write placeholders: the subpath is a few lines and needs nothing', () => {
	writeFileSync(join(project, 'node-side.mjs'), `
		import { placeholderHtml, decodeSource } from '@rich-table/embed/placeholder';
		const html = placeholderHtml('中文 \`\`\`x\`\`\`', 2);
		console.log(JSON.stringify({ window: typeof window, document: typeof document, back: decodeSource(/source="([^"]*)"/.exec(html)[1]) }));
	`);
	const out = JSON.parse(run(process.execPath, ['node-side.mjs'], project));
	assert.deepEqual(out, { window: 'undefined', document: 'undefined', back: '中文 ```x```' });
	assert.ok(readFileSync(join(pkg(), 'dist/placeholder.js'), 'utf8').length < 4000, 'it carries none of the renderer');
});

test('a build step that loads plugins as CommonJS (Hexo does) can require the placeholder and the asset paths', () => {
	writeFileSync(join(project, 'cjs-side.cjs'), `
		const { placeholderHtml, decodeSource } = require('@rich-table/embed/placeholder');
		const assets = require('@rich-table/embed/assets');
		const fs = require('node:fs');
		const html = placeholderHtml('中文 \`\`\`x\`\`\`', 1);
		console.log(JSON.stringify({ back: decodeSource(/source="([^"]*)"/.exec(html)[1]), assets: Object.fromEntries(Object.entries(assets).map(([k, f]) => [k, fs.existsSync(f)])) }));
	`);
	const out = JSON.parse(run(process.execPath, ['cjs-side.cjs'], project));
	assert.equal(out.back, '中文 ```x```');
	assert.deepEqual(out.assets, { css: true, themeDefaults: true, script: true }, 'every path names a file that is in the package');
});

test('a build step that is an ES module can import the asset paths', () => {
	writeFileSync(join(project, 'esm-assets.mjs'), `
		import assets from '@rich-table/embed/assets';
		import { existsSync } from 'node:fs';
		console.log(JSON.stringify(Object.values(assets).map(f => existsSync(f))));
	`);
	assert.equal(run(process.execPath, ['esm-assets.mjs'], project).trim(), '[true,true,true]');
});

test('the module build can be imported where there is no DOM, so a host that bundles for the server does not fail on load', () => {
	writeFileSync(join(project, 'import-only.mjs'), `await import('@rich-table/embed'); console.log('ok');`);
	assert.equal(run(process.execPath, ['import-only.mjs'], project).trim(), 'ok');
});
