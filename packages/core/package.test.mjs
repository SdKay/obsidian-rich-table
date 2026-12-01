// What a user of @rich-table/core gets, checked the way they get it: the package is built, packed, installed into an
// empty project that has no Obsidian, and used from ESM, CommonJS and TypeScript. `npm run test:package`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, symlinkSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const run = (cmd, args, cwd, opts = {}) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });

const BLOCK = '---\nversion: 2\ncolumns:\n  - { id: c_a, name: A }\nrows:\n  - { id: r_a, cells: { c_a: "2026-07-17" } }\n---\n';

const project = mkdtempSync(join(tmpdir(), 'rich-table-core-'));
process.on('exit', () => rmSync(project, { recursive: true, force: true }));

test('the package builds, packs and installs into an empty project', () => {
	run(process.execPath, [join(here, 'build.mjs')], root);
	const packed = run('npm', ['pack', '--pack-destination', project, '--silent'], here).trim().split('\n').pop();
	writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'consumer', version: '1.0.0', private: true, type: 'module' }));
	run('npm', ['install', '--no-save', '--no-audit', '--no-fund', '--ignore-scripts', join(project, packed)], project);
	// yaml and typescript are the repository's own; linking them after the install (npm prunes what it did not put there)
	// keeps this test off the network.
	for (const name of ['yaml', 'typescript']) symlinkSync(join(root, 'node_modules', name), join(project, 'node_modules', name), 'dir');
	assert.ok(existsSync(join(project, 'node_modules/@rich-table/core/package.json')));
});

test('nothing Obsidian is installed with it, or imported by it', () => {
	assert.ok(!existsSync(join(project, 'node_modules/obsidian')));
	const dist = join(project, 'node_modules/@rich-table/core/dist');
	for (const file of readdirSync(dist).filter(f => /\.(js|cjs)$/.test(f))) {
		const text = execFileSync('cat', [join(dist, file)], { encoding: 'utf8' });
		assert.ok(!/from\s*["']obsidian["']|require\(["']obsidian["']\)/.test(text), file);
	}
});

test('ESM: parse, applyOp and serialize work, and a date stays a date', () => {
	writeFileSync(join(project, 'esm.mjs'), `
		import '@rich-table/core/yaml';
		import { parse, applyOp, serialize } from '@rich-table/core';
		const doc = parse(${JSON.stringify(BLOCK)});
		applyOp(doc, { type: 'insert-row', afterRowId: 'r_a', count: 2 });
		console.log(JSON.stringify({ rows: doc.rows.length, text: serialize(doc) }));
	`);
	const out = JSON.parse(run(process.execPath, ['esm.mjs'], project));
	assert.equal(out.rows, 3);
	assert.match(out.text, /c_a: 2026-07-17/);
});

test('CommonJS: the same', () => {
	writeFileSync(join(project, 'cjs.cjs'), `
		require('@rich-table/core/yaml');
		const { parse, applyOp, serialize } = require('@rich-table/core');
		const doc = parse(${JSON.stringify(BLOCK)});
		applyOp(doc, { type: 'insert-col', afterColId: 'c_a', count: 3 });
		console.log(JSON.stringify({ columns: doc.columns.length, text: serialize(doc) }));
	`);
	const out = JSON.parse(run(process.execPath, ['cjs.cjs'], project));
	assert.equal(out.columns, 4);
	assert.match(out.text, /c_a: 2026-07-17/);
});

test('the note-level functions the README describes work', () => {
	writeFileSync(join(project, 'note.mjs'), `
		import '@rich-table/core/yaml';
		import { findBlocks, editBlock } from '@rich-table/core';
		const note = 'Intro\\n\\n- item\\n  \\\`\\\`\\\`rich-table\\n  columns:\\n    - { id: c_a, name: A }\\n  rows: []\\n  \\\`\\\`\\\`\\n\\nOutro\\n';
		const found = findBlocks(note);
		const next = editBlock(note, { type: 'insert-row', afterRowId: null }, 0);
		console.log(JSON.stringify({ found: found.length, indent: found[0].indent, kept: next.startsWith('Intro') && next.endsWith('Outro\\n'), rows: (next.match(/- id: r_/g) ?? []).length }));
	`);
	const out = JSON.parse(run(process.execPath, ['note.mjs'], project));
	assert.deepEqual(out, { found: 1, indent: '  ', kept: true, rows: 1 });
});

test('the installed package passes the conformance vectors it ships', () => {
	const vectors = join(project, 'node_modules/@rich-table/core/vectors');
	const files = readdirSync(vectors).filter(f => f.endsWith('.json'));
	assert.ok(files.length >= 4, 'the vectors are in the package');
	writeFileSync(join(project, 'vectors.mjs'), `
		import '@rich-table/core/yaml';
		import { readFileSync, readdirSync } from 'node:fs';
		import { parse as yaml } from 'yaml';
		import { readBlock, parse, applyOp, serialize } from '@rich-table/core';
		const dir = ${JSON.stringify(vectors)};
		const subset = (e, a) => e === null || typeof e !== 'object' ? Object.is(e, a)
			: Array.isArray(e) ? Array.isArray(a) && a.length === e.length && e.every((x, i) => subset(x, a[i]))
			: a !== null && typeof a === 'object' && Object.entries(e).every(([k, v]) => subset(v, a[k]));
		const at = (data, path) => { let c = data; for (const p of path.match(/[^.[\\]]+/g)) { if (c === null || typeof c !== 'object' || !(p in c)) return false; c = c[p]; } return true; };
		const failed = [];
		let count = 0;
		for (const file of readdirSync(dir).filter(f => f.endsWith('.json'))) {
			for (const c of JSON.parse(readFileSync(dir + '/' + file, 'utf8'))) {
				count++;
				if (c.read && !subset(c.read, readBlock(c.input))) failed.push(file + ': ' + c.name);
				if (c.reparsed || c.absent) {
					const doc = parse(c.input);
					for (const op of c.ops ?? []) applyOp(doc, op);
					const written = yaml(serialize(doc).replace(/^---\\n/, '').replace(/\\n---\\n?$/, ''), { schema: 'core' });
					if (c.reparsed && !subset(c.reparsed, written)) failed.push(file + ': ' + c.name);
					if ((c.absent ?? []).some(p => at(written, p))) failed.push(file + ' (absent): ' + c.name);
				}
			}
		}
		console.log(JSON.stringify({ count, failed }));
	`);
	const out = JSON.parse(run(process.execPath, ['vectors.mjs'], project));
	assert.ok(out.count > 40, 'ran the cases: ' + out.count);
	assert.deepEqual(out.failed, []);
});

test('the package and the command-line tool write a note the same way', () => {
	const note = 'Before\n\n```rich-table\n---\nversion: 3\nsheets:\n  - id: s_a\n    name: First\n    x_sheet: 1\n    columns:\n      - { id: c_a, name: A, x_col: 2 }\n    rows:\n      - { id: r_a, cells: { c_a: "2026-07-17", c_stray: s } }\n  - id: s_b\n    columns:\n      - { id: c_a, name: B }\n    rows: []\n---\n```\n\nAfter\n';
	const ops = [{ type: 'insert-row', afterRowId: 'r_a', count: 2 }, { type: 'insert-col', afterColId: 'c_a' }, { type: 'set-col-name', colId: 'c_a', name: 'Renamed' }];
	writeFileSync(join(project, 'note.md'), note);
	run(process.execPath, [join(root, 'skills/obsidian-rich-table/scripts/rich-table.cjs'), 'apply', 'note.md', '--op', JSON.stringify(ops)], project);
	const viaCli = readFileSync(join(project, 'note.md'), 'utf8');
	writeFileSync(join(project, 'same.mjs'), `
		import '@rich-table/core/yaml';
		import { editBlock } from '@rich-table/core';
		process.stdout.write(editBlock(${JSON.stringify(note)}, ${JSON.stringify(ops)}));
	`);
	const viaPackage = run(process.execPath, ['same.mjs'], project);
	// Ids of new rows and columns are random; what must agree is everything else.
	const plain = (text) => text.replace(/\b([rc])_[0-9a-z]{6}\b/g, '$1_new');
	assert.equal(plain(viaPackage), plain(viaCli));
	assert.match(viaCli, /x_sheet: 1/);
	assert.match(viaCli, /^version: 2$/m);
});

test('without the yaml entry, parsing says what is missing', () => {
	writeFileSync(join(project, 'noyaml.cjs'), `
		const { parse } = require('@rich-table/core');
		try { parse('columns: []\\nrows: []\\n'); console.log('no error'); } catch (e) { console.log(e.message); }
	`);
	assert.match(run(process.execPath, ['noyaml.cjs'], project), /No YAML adapter installed/);
});

test('a TypeScript user gets real types under NodeNext, and a wrong operation is an error', () => {
	writeFileSync(join(project, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: true, module: 'NodeNext', moduleResolution: 'NodeNext', target: 'ES2022', noEmit: true, skipLibCheck: false, types: [] }, include: ['good.ts'] }));
	writeFileSync(join(project, 'good.ts'), `
		import '@rich-table/core/yaml';
		import { parse, applyOp, serialize, type RichTableDoc, type RichTableOp } from '@rich-table/core';
		const doc: RichTableDoc = parse('columns: []\\nrows: []\\n');
		const op: RichTableOp = { type: 'insert-row', afterRowId: null, count: 2 };
		applyOp(doc, op);
		export const text: string = serialize(doc);
	`);
	const tsc = join(project, 'node_modules/typescript/bin/tsc');
	assert.doesNotThrow(() => run(process.execPath, [tsc, '-p', '.'], project));

	writeFileSync(join(project, 'bad.ts'), "import { applyOp, parse } from '@rich-table/core';\napplyOp(parse('x'), { type: 'insert-row' });\n");
	writeFileSync(join(project, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: true, module: 'NodeNext', moduleResolution: 'NodeNext', target: 'ES2022', noEmit: true, types: [] }, include: ['bad.ts'] }));
	let message = '';
	try { run(process.execPath, [tsc, '-p', '.'], project); } catch (e) { message = String(e.stdout) + String(e.stderr); }
	assert.match(message, /afterRowId/);
});
