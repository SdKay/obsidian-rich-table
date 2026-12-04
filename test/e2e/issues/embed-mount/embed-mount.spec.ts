import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The embed layer on a bare page: no Obsidian, no shim, no element helpers installed by the harness. What a host that
// is not an app gets when it includes the package.
const here = path.dirname(fileURLToPath(import.meta.url));
const STYLES = path.join(here, '../../../../styles.css');
const BUNDLE = path.join(here, 'embed.generated.js');

test.beforeAll(() => { execFileSync(process.execPath, [path.join(here, 'build-embed.mjs')], { stdio: 'inherit' }); });

const TABLE = ['---', 'version: 2', 'columns:', '  - { id: c_a, name: Item, width: 100 }', '  - { id: c_b, name: Qty, type: number }', 'rows:',
	'  - { id: r_1, cells: { c_a: apple, c_b: 3 } }', '  - { id: r_2, cells: { c_a: "[[Note]] and [site](https://example.com)", c_b: 5 } }', '---', ''].join('\n');

const WORKBOOK = ['---', 'version: 3', 'active_sheet: s_1', 'sheets:',
	'  - id: s_1', '    name: Fruit', '    columns:', '      - { id: c_0, name: Item, width: 90 }', '    rows:', '      - { id: r_0, cells: { c_0: apple } }',
	'  - id: s_2', '    name: Veg', '    columns:', '      - { id: c_0, name: Item, width: 90 }', '    rows:', '      - { id: r_0, cells: { c_0: leek } }',
	'---', ''].join('\n');

async function bare(page: Page) {
	await page.setContent('<!doctype html><body><div id="page"></div></body>');
	await page.addStyleTag({ path: STYLES });
	await page.addScriptTag({ path: BUNDLE });
}

/** What a host's pipeline leaves in the page for each block, in the order they appear. */
async function leave(page: Page, sources: string[]) {
	await page.evaluate(sources => {
		const RT = (window as unknown as { RT: { placeholderHtml(s: string, i?: number): string } }).RT;
		document.getElementById('page')!.innerHTML = sources.map((s, i) => RT.placeholderHtml(s, i)).join('<p>between</p>');
	}, sources);
}

const mountAll = (page: Page, options?: unknown) => page.evaluate(async options => {
	const RT = (window as unknown as { RT: { mountEmbeds(r: ParentNode, o?: unknown): Promise<unknown[]> } }).RT;
	return (await RT.mountEmbeds(document, options)).length;
}, options);

test('a page with no Obsidian draws the blocks a host left in it', { tag: '@geometry' }, async ({ page }) => {
	await bare(page);
	expect(await page.evaluate(() => typeof (window as unknown as { createDiv?: unknown }).createDiv), 'the page starts with no element helpers').toBe('undefined');
	await leave(page, [TABLE, WORKBOOK]);
	expect(await mountAll(page)).toBe(2);
	const embeds = page.locator('.rich-table-embed');
	await expect(embeds.nth(0).locator('tbody tr')).toHaveCount(2);
	await expect(embeds.nth(0).locator('thead th').first()).toHaveText('Item');
	await expect(embeds.nth(1).locator('.bt-sheet-tab')).toHaveText(['Fruit', 'Veg']);
	expect(await page.locator('.bt-render-root-shell').first().evaluate(el => getComputedStyle(el).visibility), 'the stylesheet made the table visible').toBe('visible');
});

test('the tabs of a workbook switch the sheet, in both directions', async ({ page }) => {
	await bare(page);
	await leave(page, [WORKBOOK]);
	await mountAll(page);
	const cell = () => page.locator('.rich-table-embed tbody td').first().innerText();
	const active = () => page.locator('.bt-sheet-tab-active').innerText();
	expect([await active(), await cell()]).toEqual(['Fruit', 'apple']);
	await page.locator('.bt-sheet-tab', { hasText: 'Veg' }).click();
	await expect.poll(active).toBe('Veg');
	expect(await cell()).toBe('leek');
	await page.locator('.bt-sheet-tab', { hasText: 'Fruit' }).click();
	await expect.poll(active).toBe('Fruit');
	expect(await cell()).toBe('apple');
	// A page only reads: no control to add, rename or reorder a sheet.
	await expect(page.locator('.bt-sheet-tab-add')).toHaveCount(0);
});

test('the host\'s own Markdown engine draws the cells', async ({ page }) => {
	await bare(page);
	await leave(page, [TABLE]);
	await page.evaluate(async () => {
		const RT = (window as unknown as { RT: { mountEmbeds(r: ParentNode, o?: unknown): Promise<unknown> } }).RT;
		await RT.mountEmbeds(document, { renderMarkdown: (md: string, el: HTMLElement) => { el.innerHTML = `<p class="mine">${md.toUpperCase()}</p>`; return Promise.resolve(); } });
	});
	await expect(page.locator('.rich-table-embed tbody .mine').first()).toHaveText('APPLE');
});

test('what cannot be drawn is said, with the block as written, never left blank', async ({ page }) => {
	await bare(page);
	const tooNew = '---\nversion: 99\ncolumns:\n  - { id: c_a, name: A }\n---\n';
	const garbage = 'this is: [not a table';
	const external = '---\nversion: 2\nxlsxSource: { path: data.xlsx }\ncolumns: []\nrows: []\n---\n';
	await leave(page, [tooNew, garbage, external]);
	await mountAll(page);
	const embeds = page.locator('.rich-table-embed');
	await expect(embeds.nth(0).locator('.bt-version-banner')).toContainText('99');
	await expect(embeds.nth(1).locator('.bt-version-banner')).toBeVisible();
	await expect(embeds.nth(2).locator('.bt-version-banner')).toContainText('another file or a query');
	for (const [i, source] of [tooNew, garbage, external].entries()) await expect(embeds.nth(i).locator('.bt-unread-source')).toHaveText(source);
	expect(await page.locator('table').count(), 'none of them was drawn as a table').toBe(0);
});

test('a read-only page opens the menus and panels without a missing helper', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', e => errors.push(e.message.split('\n')[0] ?? ''));
	await bare(page);
	await leave(page, [TABLE.replace('version: 2', 'version: 2\nwrap: true')]);
	await mountAll(page);
	const cell = page.locator('.rich-table-embed tbody td').first();
	await cell.hover();
	await cell.dblclick();
	await cell.click({ button: 'right' });
	await page.locator('.rich-table-embed thead th').first().click({ button: 'right' });
	await page.keyboard.press('Escape');
	await page.locator('.rich-table-embed .bt-status-bar').first().hover().catch(() => undefined);
	await page.waitForTimeout(300);
	expect(errors, 'no call to a helper the page does not have').toEqual([]);
});

test('a list and blank lines in a cell are drawn the way the renderer draws them in a note', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', e => errors.push(e.message.split('\n')[0] ?? ''));
	await bare(page);
	const LIST = ['---', 'version: 2', 'columns:', '  - { id: c_a, name: A, width: 200 }', 'rows:',
		'  - id: r_1', '    cells:', '      c_a: |-', '        - one', '        - two', '        ', '        after', '---', ''].join('\n');
	await leave(page, [LIST]);
	// The host's engine: a list becomes <ul>, other lines become paragraphs. The renderer turns the <ul> into its own block.
	await page.evaluate(async () => {
		const RT = (window as unknown as { RT: { mountEmbeds(r: ParentNode, o?: unknown): Promise<unknown> } }).RT;
		await RT.mountEmbeds(document, { renderMarkdown: (md: string, el: HTMLElement) => {
			const items = md.split('\n').filter(l => l.startsWith('- ')).map(l => `<li>${l.slice(2)}</li>`).join('');
			const rest = md.split(/\n\s*\n/).filter(p => !p.startsWith('- ')).map(p => `<p>${p}</p>`).join('');
			el.innerHTML = (items ? `<ul>${items}</ul>` : '') + rest;
			return Promise.resolve();
		} });
	});
	const block = page.locator('.rich-table-embed tbody td .bt-list-block');
	await expect(block).toHaveCount(1);
	await expect(block.locator('.bt-list-marker')).toHaveCount(2);
	await expect(block.locator('br')).toHaveCount(1);
	expect(errors).toEqual([]);
});

const oneCell = (text: string) => ['---', 'version: 2', 'columns:', '  - { id: c_a, name: A, width: 220 }', 'rows:', '  - id: r_1', '    cells:', '      c_a: |-',
	...text.split('\n').map(l => `        ${l}`), '---', ''].join('\n');

/** Mounts one block with an engine that gives each blank-line-separated chunk to `html`. */
async function mountWith(page: Page, source: string, html: string) {
	await leave(page, [source]);
	await page.evaluate(async html => {
		const RT = (window as unknown as { RT: { mountEmbeds(r: ParentNode, o?: unknown): Promise<unknown> } }).RT;
		await RT.mountEmbeds(document, { renderMarkdown: (_md: string, el: HTMLElement) => { el.innerHTML = html; return Promise.resolve(); } });
	}, html);
}

test('blank lines between a cell\'s paragraphs are kept as lines', async ({ page }) => {
	await bare(page);
	await mountWith(page, oneCell('first\n\n\nsecond'), '<p>first</p><p>second</p>');
	// Two blank lines between the paragraphs come back as two empty lines.
	const kids = await page.locator('.rich-table-embed tbody td').first().evaluate(td => [...(td.querySelector('div') ?? td).children].map(c => c.tagName + ':' + c.textContent));
	expect(kids.filter(k => k === 'P:')).toHaveLength(2);
});

test('two lists that follow one another are kept apart', async ({ page }) => {
	await bare(page);
	await mountWith(page, oneCell('- a\n\n- b'), '<ul><li>a</li></ul><ul><li>b</li></ul>');
	const td = page.locator('.rich-table-embed tbody td').first();
	await expect(td.locator('.bt-list-block')).toHaveCount(2);
	// A break between them, so the inline-block lists do not sit side by side.
	await expect(td.locator('.bt-list-block + br')).toHaveCount(1);
});

test('a line with inline code taller than the line is given room, and the probe is taken away', async ({ page }) => {
	await bare(page);
	// A theme that pads inline code makes it taller than its line; the renderer measures and widens the line.
	await page.addStyleTag({ content: '.rich-table-embed code { padding: 8px 2px; background: #eee; display: inline-block; }' });
	await mountWith(page, oneCell('text `code` text'), '<p>text <code>code</code> text</p>');
	const table = page.locator('.rich-table-embed table.bt-table').first();
	await expect.poll(() => table.evaluate(t => t.style.getPropertyValue('--bt-cell-line-height')), 'the line was widened').toMatch(/^\d+(\.\d+)?px$/);
	expect(await page.locator('.rich-table-embed tbody td').first().evaluate(el => [...el.querySelectorAll('span')].filter(s => s.textContent === '\u00a0' || s.textContent === ' ').length), 'the probe is taken away').toBe(0);
});

test('mounting a page again leaves a block that has not changed as it is, and redraws one whose text has', async ({ page }) => {
	await bare(page);
	await leave(page, [WORKBOOK]);
	await mountAll(page);
	await page.locator('.bt-sheet-tab', { hasText: 'Veg' }).click();
	await expect.poll(() => page.locator('.bt-sheet-tab-active').innerText()).toBe('Veg');
	// A host that redraws its page on every event (an editor preview, a client-side route) calls mountEmbeds each time.
	const root = page.locator('.rich-table-embed table').first();
	await root.evaluate(t => { (t as HTMLElement & { __mark?: boolean }).__mark = true; });
	await mountAll(page);
	await mountAll(page);
	expect(await page.locator('.bt-sheet-tab-active').innerText(), 'the sheet being read stays').toBe('Veg');
	expect(await page.locator('.rich-table-embed table').first().evaluate(t => (t as HTMLElement & { __mark?: boolean }).__mark), 'the table was not rebuilt').toBe(true);
	expect(await page.locator('.rich-table-embed').count()).toBe(1);
	// The same place now holds another block: that is drawn.
	await page.evaluate((next) => {
		const RT = (window as unknown as { RT: { encodeSource(s: string): string } }).RT;
		document.querySelector('.rich-table-embed')!.setAttribute('data-rich-table-source', RT.encodeSource(next));
	}, TABLE);
	await mountAll(page);
	await expect(page.locator('.rich-table-embed tbody tr')).toHaveCount(2);
	await expect(page.locator('.bt-sheet-tab')).toHaveCount(0);
});

test('mounting again while a block is still being drawn does not draw it a second time', async ({ page }) => {
	await bare(page);
	await leave(page, [WORKBOOK]);
	// What an observer on the page does: it asks again for every change, including the changes the drawing itself makes.
	await page.evaluate(async () => {
		const RT = (window as unknown as { RT: { mountEmbeds(r: ParentNode): Promise<unknown[]> } }).RT;
		const pending = [RT.mountEmbeds(document), RT.mountEmbeds(document), RT.mountEmbeds(document)];
		new MutationObserver(() => void RT.mountEmbeds(document)).observe(document.body, { childList: true, subtree: true });
		await Promise.all(pending);
	});
	await page.waitForTimeout(300);
	await expect(page.locator('.bt-sheet-tab')).toHaveCount(2);
	await expect(page.locator('.rich-table-embed table')).toHaveCount(1);
});

test('a block whose text changes while it is being drawn ends up showing the new text, and only that', async ({ page }) => {
	await bare(page);
	await leave(page, [WORKBOOK]);
	const result = await page.evaluate(async ({ next }) => {
		const RT = (window as unknown as { RT: { mountEmbeds(r: ParentNode, o?: unknown): Promise<unknown[]>; encodeSource(s: string): string } }).RT;
		// The host's engine is slow for the first block, so its drawing is still going when the text is replaced.
		const slow = (md: string, el: HTMLElement) => new Promise<void>(resolve => { window.setTimeout(() => { el.textContent = md; resolve(); }, 150); });
		const first = RT.mountEmbeds(document, { renderMarkdown: slow });
		await new Promise(r => window.setTimeout(r, 30));
		document.querySelector('.rich-table-embed')!.setAttribute('data-rich-table-source', RT.encodeSource(next));
		const second = RT.mountEmbeds(document, { renderMarkdown: slow });
		await Promise.all([first, second]);
		await new Promise(r => window.setTimeout(r, 400));
		return { tables: document.querySelectorAll('.rich-table-embed table').length, tabs: document.querySelectorAll('.bt-sheet-tab').length, cells: [...document.querySelectorAll('.rich-table-embed tbody td')].map(td => td.textContent) };
	}, { next: TABLE });
	expect(result.tabs, 'nothing is left of the first block\'s tab bar').toBe(0);
	expect(result.tables).toBe(1);
	expect(result.cells.join('|')).toContain('apple');
});

test('ending a mounted block removes what it put on the document', async ({ page }) => {
	await bare(page);
	await leave(page, [TABLE]);
	const probe = () => page.evaluate(() => (window as unknown as { __n?: number }).__n ?? 0);
	await page.evaluate(() => {
		const orig = document.addEventListener.bind(document);
		const origRemove = document.removeEventListener.bind(document);
		let live = 0;
		(window as unknown as { __n: number }).__n = 0;
		document.addEventListener = ((t: string, l: EventListenerOrEventListenerObject, o?: unknown) => { live++; (window as unknown as { __n: number }).__n = live; return orig(t, l, o as boolean); }) as typeof document.addEventListener;
		document.removeEventListener = ((t: string, l: EventListenerOrEventListenerObject, o?: unknown) => { live--; (window as unknown as { __n: number }).__n = live; return origRemove(t, l, o as boolean); }) as typeof document.removeEventListener;
	});
	const before = await probe();
	await page.evaluate(async () => {
		const RT = (window as unknown as { RT: { mountEmbeds(r: ParentNode): Promise<Array<{ end(): void }>> } }).RT;
		(window as unknown as { __m: Array<{ end(): void }> }).__m = await RT.mountEmbeds(document);
	});
	const during = await probe();
	await page.evaluate(() => (window as unknown as { __m: Array<{ end(): void }> }).__m.forEach(m => m.end()));
	expect(during, 'drawing a table listens on the document').toBeGreaterThan(before);
	expect(await probe(), 'ending it gives every listener back').toBe(before);
});
