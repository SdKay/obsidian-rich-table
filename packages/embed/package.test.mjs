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

const BLOCK_YAML = '---\nversion: 2\ncolumns:\n  - { id: c_a, name: 名称 }\nrows: []\n---\n';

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

// The markdown-it rule every Markdown-pipeline host (VS Code's preview, Joplin's viewer) installs, run against the real
// markdown-it in the installed project: a ```rich-table fence becomes a placeholder, every other fence is left alone.
test('richTableFence makes placeholders from a markdown-it engine and leaves every other fence to its own rule', () => {
	// Installed with the package: `--no-save` alone would prune what the project does not declare.
	const tarball = join(project, readdirSync(project).find(f => f.endsWith('.tgz')));
	run('npm', ['install', '--no-save', '--no-audit', '--no-fund', '--ignore-scripts', tarball, 'markdown-it@14'], project);
	writeFileSync(join(project, 'fence.mjs'), `
		import MarkdownIt from 'markdown-it';
		import { richTableFence, decodeSource } from '@rich-table/embed/placeholder';
		const BLOCK = '---\\nversion: 2\\ncolumns:\\n  - { id: c_a, name: 名称 }\\nrows: []\\n---\\n';
		const fenced = (body, mark = '\`\`\`') => mark + 'rich-table\\n' + body + mark + '\\n';
		const sources = html => [...html.matchAll(/data-rich-table-source="([^"]+)"/g)].map(m => decodeSource(m[1]));
		const indices = html => [...html.matchAll(/data-rich-table-index="(\\d+)"/g)].map(m => Number(m[1]));
		const engine = (setup) => { const md = new MarkdownIt(); (setup ?? richTableFence)(md); return md; };
		const out = {};

		let md = engine();
		let html = md.render('before\\n\\n' + fenced(BLOCK) + '\\ntext\\n\\n' + fenced(BLOCK + 'extra: 1\\n'));
		out.sources = sources(html); out.indices = indices(html); out.noPre = !html.includes('<pre>');
		md.render(fenced(BLOCK) + fenced(BLOCK));
		out.restart = indices(md.render(fenced(BLOCK)));

		const text = '\`\`\`js\\nlet a = 1 < 2;\\n\`\`\`\\n\\n~~~\\nplain\\n~~~\\n\\n\`\`\`rich-tables\\nnot ours\\n\`\`\`\\n';
		out.others = engine().render(text) === new MarkdownIt().render(text) && !engine().render(text).includes('data-rich-table-source');

		out.tilde = sources(engine().render(fenced(BLOCK, '~~~')));
		out.inList = sources(engine().render('- item\\n\\n  ' + fenced(BLOCK).split('\\n').join('\\n  ')));
		out.attrs = sources(engine().render('\`\`\`rich-table {a=1}\\n' + BLOCK + '\`\`\`\\n'));
		const inner = BLOCK + '# note\\n\`\`\`js\\nx\\n\`\`\`\\n';
		out.nested = sources(engine().render(fenced(inner, '\`\`\`\`')));

		const calls = [];
		const wrapped = engine(m => richTableFence(m, { wrap: (placeholder, source, index) => { calls.push([source, index]); return '<section>' + placeholder + '</section>'; } }));
		const wrappedHtml = wrapped.render(fenced(BLOCK) + fenced('x: 1\\n'));
		out.wrapped = { sections: (wrappedHtml.match(/<section>/g) ?? []).length, calls };

		const bare = new MarkdownIt(); delete bare.renderer.rules.fence; richTableFence(bare);
		out.noFallback = { rendered: bare.render('\`\`\`js\\nx\\n\`\`\`\\n').length > 0, notOurs: !bare.render('\`\`\`js\\nx\\n\`\`\`\\n').includes('data-rich-table-source'), ours: sources(bare.render(fenced(BLOCK))) };
		console.log(JSON.stringify(out));
	`);
	const out = JSON.parse(run(process.execPath, ['fence.mjs'], project));
	assert.deepEqual(out.sources, [BLOCK_YAML, BLOCK_YAML + 'extra: 1\n']);
	assert.deepEqual(out.indices, [0, 1]);
	assert.equal(out.noPre, true);
	assert.deepEqual(out.restart, [0], 'each document numbers its blocks from 0');
	assert.equal(out.others, true, 'another fence is drawn exactly as the engine draws it without us');
	assert.deepEqual(out.tilde, [BLOCK_YAML]);
	assert.deepEqual(out.inList, [BLOCK_YAML]);
	assert.deepEqual(out.attrs, [BLOCK_YAML]);
	assert.deepEqual(out.nested, [BLOCK_YAML + '# note\n```js\nx\n```\n'], 'a code fence inside the block does not end it');
	assert.deepEqual(out.wrapped, { sections: 2, calls: [[BLOCK_YAML, 0], ['x: 1\n', 1]] });
	assert.deepEqual(out.noFallback, { rendered: true, notOurs: true, ours: [BLOCK_YAML] }, 'an engine with no fence rule of its own still draws other fences without failing');
});

// A host passes the engine it has, typed as its own package types it. The rule's parameter has to accept that type as it
// is: a stricter shape of its own would refuse the real one, and only a type check can say so.
test('richTableFence accepts markdown-it as @types/markdown-it types it', () => {
	const tarball = join(project, readdirSync(project).find(f => f.endsWith('.tgz')));
	run('npm', ['install', '--no-save', '--no-audit', '--no-fund', '--ignore-scripts', tarball, 'markdown-it@14', '@types/markdown-it@14', 'typescript@5'], project);
	writeFileSync(join(project, 'types.ts'), `
		import MarkdownIt from 'markdown-it';
		import { richTableFence } from '@rich-table/embed/placeholder';
		const md = new MarkdownIt();
		richTableFence(md);
		richTableFence(md, { wrap: (placeholder, source, index) => placeholder + source.length + index });
		export function extend(engine: MarkdownIt): MarkdownIt { richTableFence(engine); return engine; }
		const loose: any = md;
		richTableFence(loose);
	`);
	writeFileSync(join(project, 'tsconfig.json'), JSON.stringify({ compilerOptions: { module: 'NodeNext', moduleResolution: 'NodeNext', target: 'ES2022', strict: true, noEmit: true, skipLibCheck: false, types: [] }, files: ['types.ts'] }));
	run(process.execPath, [join(project, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.json'], project);
});
