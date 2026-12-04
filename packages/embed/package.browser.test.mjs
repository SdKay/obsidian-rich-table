// The embed package as a page gets it: built, packed, installed into an empty project, and its script build and stylesheets
// loaded by a real browser. It needs the browser Playwright installs, so it runs with the browser tests and not with
// `npm run test:package`: `npm run test:package:browser`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const BLOCK = '---\nversion: 3\nactive_sheet: s_1\nsheets:\n  - id: s_1\n    name: One\n    columns:\n      - { id: c_a, name: A }\n    rows:\n      - { id: r_a, cells: { c_a: "2026-07-17" } }\n  - id: s_2\n    name: Two\n    columns:\n      - { id: c_a, name: A }\n    rows:\n      - { id: r_a, cells: { c_a: other } }\n---\n';

const project = mkdtempSync(join(tmpdir(), 'rich-table-embed-browser-'));
process.on('exit', () => rmSync(project, { recursive: true, force: true }));
const pkg = () => join(project, 'node_modules/@rich-table/embed');

// Its own installation: the two test files do not depend on one another's order or share a directory.
test('the package builds, packs and installs into an empty project', () => {
	run(process.execPath, [join(here, 'build.mjs')], root);
	const packed = run('npm', ['pack', '--pack-destination', project, '--silent'], here).trim().split('\n').pop();
	writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'consumer', version: '1.0.0', private: true, type: 'module' }));
	run('npm', ['install', '--no-save', '--no-audit', '--no-fund', '--ignore-scripts', join(project, packed)], project);
	assert.ok(existsSync(join(pkg(), 'dist/embed.iife.js')));
});

test('a page that loads only the script build and the stylesheet draws a workbook and switches its sheets', async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		const errors = [];
		page.on('pageerror', e => errors.push(e.message.split('\n')[0]));
		await page.setContent('<!doctype html><body><div id="host"></div></body>');
		await page.addStyleTag({ path: join(pkg(), 'dist/theme-defaults.css') });
		await page.addStyleTag({ path: join(pkg(), 'dist/rich-table.css') });
		await page.addScriptTag({ path: join(pkg(), 'dist/embed.iife.js') });
		await page.evaluate(async block => {
			document.getElementById('host').innerHTML = window.RichTable.placeholderHtml(block);
			await window.RichTable.mountEmbeds(document);
		}, BLOCK);
		assert.equal(await page.locator('.bt-sheet-tab').allInnerTexts().then(t => t.join(',')), 'One,Two');
		assert.equal(await page.locator('tbody td').first().innerText(), '2026-07-17', 'a date stays text: the script build reads YAML with the core schema');
		await page.locator('.bt-sheet-tab', { hasText: 'Two' }).click();
		await page.waitForFunction(() => document.querySelector('tbody td')?.textContent === 'other');
		assert.deepEqual(errors, []);
	} finally { await browser.close(); }
});
