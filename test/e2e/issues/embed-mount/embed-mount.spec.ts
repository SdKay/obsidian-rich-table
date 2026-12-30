import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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

test.describe('blocks that look alike, nest, or meet a stylesheet late', () => {
	test('two blocks with the same text are two drawings, and a change to one leaves the other', async ({ page }) => {
		await bare(page);
		await leave(page, [TABLE, TABLE]);
		await mountAll(page);
		const embeds = page.locator('.rich-table-embed');
		await expect(embeds).toHaveCount(2);
		await expect(embeds.nth(0).locator('tbody tr')).toHaveCount(2);
		await expect(embeds.nth(1).locator('tbody tr')).toHaveCount(2);
		const drawn = await page.evaluate(() => [...document.querySelectorAll('.rich-table-embed')].map(e => e.querySelectorAll('.bt-render-root').length));
		expect(drawn).toEqual([1, 1]);
		await page.evaluate(() => {
			const RT = (window as unknown as { RT: { encodeSource(s: string): string } }).RT;
			const second = document.querySelectorAll('.rich-table-embed')[1]!;
			second.setAttribute('data-rich-table-source', RT.encodeSource('---\nversion: 2\ncolumns:\n  - { id: c_a, name: Changed }\nrows: []\n---\n'));
		});
		await mountAll(page);
		await expect(embeds.nth(1).locator('thead th').first()).toHaveText('Changed');
		await expect(embeds.nth(0).locator('thead th').first()).toHaveText('Item');
		expect(await embeds.nth(0).locator('.bt-render-root').count(), 'the first was not drawn again').toBe(1);
	});
	test('a cell that holds a rich-table fence does not stop the block around it', async ({ page }) => {
		await bare(page);
		const inner = ['---', 'version: 2', 'columns:', '  - { id: c_a, name: Inner }', 'rows: []', '---', ''].join('\n');
		const outer = ['---', 'version: 2', 'columns:', '  - { id: c_a, name: Outer, width: 200 }', 'rows:', '  - id: r_1', '    cells:', '      c_a: |-',
			'        before', '        ```rich-table', ...inner.split('\n').map(l => '        ' + l), '        ```', '        after', '---', ''].join('\n');
		await leave(page, [outer]);
		const errors: string[] = [];
		page.on('pageerror', e => errors.push(String(e)));
		await mountAll(page);
		await expect(page.locator('.rich-table-embed thead th').first()).toHaveText('Outer');
		await expect(page.locator('.rich-table-embed tbody td').first()).toContainText('before');
		await expect(page.locator('.rich-table-embed tbody td').first()).toContainText('after');
		expect(errors).toEqual([]);
		await expect(page.locator('.rich-table-embed .bt-version-banner')).toHaveCount(0);
	});
	test('a stylesheet that arrives after the block is drawn still gets the fixes that measure the stylesheet\'s own result', async ({ page }) => {
		// No stylesheet when the block is drawn: what the fixes measure (padding, fonts) is not decided, so they have to wait for it.
		// The stylesheet is added in the same task as the mounting finishes, so how fast the machine is does not decide whether
		// it arrives inside the fixes' waiting time.
		await page.setContent('<!doctype html><body><div id="page"></div></body>');
		await page.addScriptTag({ path: BUNDLE });
		const css = readFileSync(STYLES, 'utf8') + '\n.rich-table-embed code { padding: 8px 2px; background: #eee; display: inline-block; }';
		await leave(page, [oneCell('text `code` text')]);
		const before = await page.evaluate(async css => {
			const RT = (window as unknown as { RT: { mountEmbeds(r: ParentNode, o?: unknown): Promise<unknown> } }).RT;
			await RT.mountEmbeds(document, { renderMarkdown: (_md: string, el: HTMLElement) => { el.innerHTML = '<p>text <code>code</code> text</p>'; return Promise.resolve(); } });
			const table = document.querySelector<HTMLElement>('.rich-table-embed table.bt-table')!;
			const measured = table.style.getPropertyValue('--bt-cell-line-height');
			const style = document.createElement('style');
			style.textContent = css;
			document.head.appendChild(style);
			return measured;
		}, css);
		expect(before, 'nothing was measured without a stylesheet').toBe('');
		const table = page.locator('.rich-table-embed table.bt-table').first();
		await expect.poll(() => table.evaluate(t => t.style.getPropertyValue('--bt-cell-line-height')), 'the line was widened once the stylesheet arrived').toMatch(/^\d+(\.\d+)?px$/);
		await expect(page.locator('.bt-render-root-shell').first()).toHaveCSS('visibility', 'visible');
	});
});

test.describe('who wins over the package\'s default theme values', () => {
	const read = (page: Page) => page.evaluate(() => getComputedStyle(document.querySelector('.rich-table-embed')!).getPropertyValue('--text-normal').trim());
	const open = async (page: Page, css: string, htmlStyle = '') => {
		await page.setContent(`<!doctype html><html style="${htmlStyle}"><body><div class="rich-table-embed"></div></body></html>`);
		await page.addStyleTag({ path: path.join(here, '../../../../../rich-table/packages/render/src/embed/themeDefaults.css') });
		if (css) await page.addStyleTag({ content: css });
	};
	test('with no rule of the page\'s, the default is the value', async ({ page }) => {
		await open(page, '');
		expect(await read(page)).toBe('#222222');
	});
	test('a rule of the page\'s on the block itself wins, however little it says', async ({ page }) => {
		await open(page, '.rich-table-embed { --text-normal: rgb(1, 2, 3); }');
		expect(await read(page)).toBe('rgb(1, 2, 3)');
	});
	test('a variable set on an element around the block does not: the block has its own value, and an element\'s own value is the one it uses', async ({ page }) => {
		await open(page, '', '--text-normal: rgb(1, 2, 3)');
		expect(await read(page), 'a page sets its variables on the selectors the defaults are written on').toBe('#222222');
	});
});

test.describe('the theme taken from the page', () => {
	// A host page that sets no theme variable of its own, only the colours and the font of its text, as a note viewer does.
	const page2 = async (page: Page, css: string) => {
		await page.setContent('<!doctype html><body><div id="page"></div></body>');
		// The package's stylesheet and its defaults, as a host loads them, then the page's own.
		await page.addStyleTag({ path: STYLES });
		await page.addStyleTag({ path: path.join(here, '../../../../../rich-table/packages/render/src/embed/themeDefaults.css') });
		await page.addStyleTag({ content: css });
		await page.addScriptTag({ path: BUNDLE });
	};
	const DARK = 'body { background-color: rgb(45, 49, 54); color: rgb(221, 221, 221); font-family: Roboto, sans-serif; }';
	const LIGHT = 'body { background-color: rgb(255, 255, 255); color: rgb(50, 55, 63); font-family: Georgia, serif; }';
	const colours = (page: Page) => page.evaluate(() => {
		const root = document.querySelector('.rich-table-embed') as HTMLElement;
		const var_ = (n: string) => getComputedStyle(root).getPropertyValue(n).trim();
		const th = getComputedStyle(root.querySelector('thead th')!);
		return { text: var_('--text-normal'), bg: var_('--background-primary'), font: var_('--font-text'), headBg: th.backgroundColor, headText: th.color };
	});
	const install = (page: Page) => page.evaluate(() => (window as unknown as { RT: { installThemeFromPage(): void } }).RT.installThemeFromPage());

	test('a dark page gives a dark table: the text, the ground and the lines between them follow the page', async ({ page }) => {
		await page2(page, DARK);
		await leave(page, [TABLE]);
		await install(page);
		await mountAll(page);
		const c = await colours(page);
		expect(c.text).toBe('rgb(221, 221, 221)');
		expect(c.bg).toBe('rgb(45, 49, 54)');
		expect(c.font).toContain('Roboto');
		// A computed colour is `rgb(r, g, b)` or, for a mix, `color(srgb r g b)` with channels from 0 to 1.
		const lightness = (colour: string) => {
			const nums = colour.match(/[\d.]+/g)!.map(Number);
			const [r, g, b] = colour.startsWith('color(') ? nums.slice(-3).map(n => n * 255) : nums;
			return (r! + g! + b!) / 3;
		};
		expect(lightness(c.headBg), 'the header ground is dark').toBeLessThan(120);
		expect(lightness(c.headText), 'the header text is light').toBeGreaterThan(160);
	});
	test('a light page gives a light table', async ({ page }) => {
		await page2(page, LIGHT);
		await leave(page, [TABLE]);
		await install(page);
		await mountAll(page);
		const c = await colours(page);
		expect([c.text, c.bg]).toEqual(['rgb(50, 55, 63)', 'rgb(255, 255, 255)']);
		expect(c.font).toContain('Georgia');
	});
	test('the menu and the notice, which are drawn on the page and not in the block, follow it too', async ({ page }) => {
		await page2(page, DARK);
		await leave(page, [TABLE]);
		await install(page);
		await mountAll(page);
		// A read-only table opens no menu of its own; the host's menu is what a page that can edit shows, so it is driven directly.
		await page.evaluate(() => {
			type Menu = { addItem(i: { title: string }): Menu; showAtMouseEvent(e: MouseEvent): void };
			const RT = (window as unknown as { RT: { createDefaultHost(): { menu(): Menu } } }).RT;
			RT.createDefaultHost().menu().addItem({ title: 'an item' }).showAtMouseEvent(new MouseEvent('contextmenu', { clientX: 40, clientY: 40 }));
		});
		const panel = page.locator('.bt-cell-panel');
		await expect(panel.first(), 'the menu opened').toBeVisible();
		expect(await panel.first().evaluate(el => getComputedStyle(el).getPropertyValue('--background-primary').trim())).toBe('rgb(45, 49, 54)');
		await page.evaluate(() => (window as unknown as { RT: { createDefaultHost(): { notify(t: string): void } } }).RT.createDefaultHost().notify('hello'));
		expect(await page.locator('.bt-host-notice').evaluate(el => getComputedStyle(el).getPropertyValue('--background-primary').trim())).toBe('rgb(45, 49, 54)');
	});
	test('installing again replaces the first sheet and does not pile up, and the remover takes it away', async ({ page }) => {
		await page2(page, DARK);
		await leave(page, [TABLE]);
		const counts = await page.evaluate(() => {
			const RT = (window as unknown as { RT: { installThemeFromPage(): () => void } }).RT;
			const before = document.adoptedStyleSheets.length;
			RT.installThemeFromPage(); RT.installThemeFromPage();
			const remove = RT.installThemeFromPage();
			const during = document.adoptedStyleSheets.length;
			remove();
			return { before, during, after: document.adoptedStyleSheets.length };
		});
		expect(counts).toEqual({ before: 0, during: 1, after: 0 });
	});
	test('a page whose theme changes is followed by installing again', async ({ page }) => {
		await page2(page, LIGHT);
		await leave(page, [TABLE]);
		await install(page);
		await mountAll(page);
		expect((await colours(page)).bg).toBe('rgb(255, 255, 255)');
		await page.addStyleTag({ content: DARK });
		await install(page);
		expect((await colours(page)).bg).toBe('rgb(45, 49, 54)');
	});
	test('a page whose body has no ground of its own takes the nearest one above it', async ({ page }) => {
		await page2(page, 'html { background-color: rgb(10, 20, 30); } body { color: rgb(200, 210, 220); }');
		await leave(page, [TABLE]);
		await install(page);
		await mountAll(page);
		expect((await colours(page)).bg).toBe('rgb(10, 20, 30)');
	});
	test('what the page reads is a fallback: a host\'s own rule on the same elements wins over it, and the default does not', async ({ page }) => {
		await page2(page, DARK + ' .rich-table-embed, .bt-cell-panel, .bt-host-notice { --text-normal: rgb(1, 2, 3); }');
		await leave(page, [TABLE]);
		await install(page);
		await mountAll(page);
		const c = await colours(page);
		expect(c.text, 'the host named the text colour').toBe('rgb(1, 2, 3)');
		expect(c.bg, 'what it did not name is read from the page').toBe('rgb(45, 49, 54)');
	});
	test('a host rule written before the page theme is installed, and one written after it, both win', async ({ page }) => {
		await page2(page, DARK);
		await leave(page, [TABLE]);
		await install(page);
		await page.addStyleTag({ content: '.rich-table-embed { --text-normal: rgb(7, 8, 9); }' });
		await mountAll(page);
		expect((await colours(page)).text).toBe('rgb(7, 8, 9)');
	});
	test('a host that writes its theme in a constructed sheet of its own wins over the page theme, whichever was added first', async ({ page }) => {
		await page2(page, DARK);
		await leave(page, [TABLE]);
		const text = await page.evaluate(() => {
			const RT = (window as unknown as { RT: { installThemeFromPage(): void } }).RT;
			const hostSheet = () => { const s = new CSSStyleSheet(); s.replaceSync(':where(.rich-table-embed) { --text-normal: rgb(4, 5, 6); }'); return s; };
			const out: string[] = [];
			const read = () => { const e = document.createElement('div'); e.className = 'rich-table-embed'; document.body.appendChild(e); const v = getComputedStyle(e).getPropertyValue('--text-normal').trim(); e.remove(); return v; };
			// the host's sheet first, the page theme after
			document.adoptedStyleSheets = [hostSheet()]; RT.installThemeFromPage(); out.push(read());
			// the page theme first, the host's sheet after
			document.adoptedStyleSheets = []; RT.installThemeFromPage(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, hostSheet()]; out.push(read());
			return out;
		});
		expect(text, 'the host\'s value in both orders').toEqual(['rgb(4, 5, 6)', 'rgb(4, 5, 6)']);
	});
	test('a chosen element with no ground of its own takes the ground of the one that holds it', async ({ page }) => {
		await page2(page, 'body { background-color: rgb(1, 1, 1); } #note { background-color: rgb(40, 50, 60); color: rgb(230, 230, 230); } #inner { color: rgb(210, 220, 230); }');
		await page.evaluate(() => { document.getElementById('page')!.innerHTML = '<div id="note"><div id="inner"></div></div>'; });
		await page.evaluate(() => (window as unknown as { RT: { installThemeFromPage(d: Document, o: { source: Element }): void } }).RT.installThemeFromPage(document, { source: document.getElementById('inner')! }));
		await page.evaluate(() => { document.getElementById('inner')!.innerHTML = '<div class="rich-table-embed"></div>'; });
		const got = await page.evaluate(() => { const cs = getComputedStyle(document.querySelector('.rich-table-embed')!); return [cs.getPropertyValue('--text-normal').trim(), cs.getPropertyValue('--background-primary').trim()]; });
		expect(got, 'the text of the chosen element, the ground of the element around it, not the body\'s').toEqual(['rgb(210, 220, 230)', 'rgb(40, 50, 60)']);
	});
	test('a transparent page falls back to the package\'s own ground, and still reads the text colour', async ({ page }) => {
		await page2(page, 'body { color: rgb(200, 210, 220); }');
		await leave(page, [TABLE]);
		await install(page);
		await mountAll(page);
		const c = await colours(page);
		expect(c.text).toBe('rgb(200, 210, 220)');
		expect(c.bg, 'no ground to read: the default is kept').toBe('#ffffff');
	});
});

test.describe('a page with a strict content security policy', () => {
	// What a page that allows only its own scripts and styles lets the package do: the scripts come from the same origin, the
	// policy has no `unsafe-eval` and no `unsafe-inline`, and every violation the browser reports is collected. The page's own
	// script starts the mounting (a watcher on the page): a call made through the test driver (`page.evaluate`) is exempt from
	// the policy's rule on eval, so mounting through it would not see a violation of that kind.
	const POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; font-src 'self'; connect-src 'none'";
	async function strictPage(page: Page, bundle: string) {
		const violations: string[] = [];
		const css = readFileSync(STYLES, 'utf8');
		const js = readFileSync(bundle, 'utf8');
		await page.route('http://strict.test/**', route => {
			const url = route.request().url();
			if (url.endsWith('/rich-table.css')) return route.fulfill({ contentType: 'text/css', body: css });
			if (url.endsWith('/embed.js')) return route.fulfill({ contentType: 'text/javascript', body: js });
			if (url.endsWith('/watch.js')) return route.fulfill({ contentType: 'text/javascript', body: 'window.RT.installThemeFromPage(); window.RT.watchEmbeds(document, { debounceMs: 0 }).observe();' });
			return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${POLICY}"><link rel="stylesheet" href="/rich-table.css"></head><body><div id="page"></div><script src="/embed.js"></script><script src="/watch.js"></script></body></html>` });
		});
		await page.addInitScript(() => document.addEventListener('securitypolicyviolation', e => ((window as unknown as { __csp: string[] }).__csp ??= []).push(`${e.violatedDirective}: ${e.blockedURI} ${e.sample ?? ''}`.trim())));
		await page.goto('http://strict.test/');
		await page.waitForFunction(() => typeof (window as unknown as { RT?: unknown }).RT !== 'undefined');
		return { violations: () => page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []) };
	}

	test('a table and a workbook are drawn and switched, and the host\'s menu and notice shown, with no violation reported', async ({ page }) => {
		const { violations } = await strictPage(page, BUNDLE);
		await leave(page, [TABLE, WORKBOOK]);
		await expect(page.locator('.rich-table-embed').nth(0).locator('tbody tr')).toHaveCount(2);
		await page.locator('.bt-sheet-tab', { hasText: 'Veg' }).click();
		await expect(page.locator('.bt-sheet-tab-active')).toHaveText('Veg');
		await page.evaluate(() => {
			type Menu = { addItem(i: { title: string }): Menu; showAtMouseEvent(e: MouseEvent): void };
			const RT = (window as unknown as { RT: { createDefaultHost(): { menu(): Menu; notify(t: string): void } } }).RT;
			const host = RT.createDefaultHost();
			host.menu().addItem({ title: 'an item' }).showAtMouseEvent(new MouseEvent('contextmenu', { clientX: 40, clientY: 40 }));
			host.notify('a notice');
		});
		await expect(page.locator('.bt-cell-panel')).toBeVisible();
		await expect(page.locator('.bt-host-notice')).toBeVisible();
		expect(await violations()).toEqual([]);
	});
	test('the theme taken from the page is applied under the policy, with no violation', async ({ page }) => {
		const { violations } = await strictPage(page, BUNDLE);
		await page.evaluate(() => { document.body.style.cssText = ''; });
		await leave(page, [TABLE]);
		await expect(page.locator('.rich-table-embed tbody tr')).toHaveCount(2);
		expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(1);
		expect(await page.locator('.rich-table-embed').evaluate(el => getComputedStyle(el).getPropertyValue('--text-normal').trim())).toMatch(/^rgb\(/);
		expect(await violations()).toEqual([]);
	});
	test('the built-in Markdown, the icons and a block that cannot be read need no exception either', async ({ page }) => {
		const { violations } = await strictPage(page, BUNDLE);
		await leave(page, ['---\nversion: 2\ncolumns:\n  - { id: c_a, name: A, width: 200 }\nrows:\n  - id: r_1\n    cells:\n      c_a: |-\n        **bold** `code` [x](https://example.com)\n        - [ ] task\n---\n', '---\nversion: 99\ncolumns: []\n---\n']);
		await expect(page.locator('.rich-table-embed strong')).toHaveText('bold');
		await expect(page.locator('.rich-table-embed .bt-version-banner svg')).toHaveCount(1);
		expect(await violations()).toEqual([]);
	});
});

test('the tabs of a workbook sit in the table\'s status bar, as they do in the plugin, and below the table when the sheet has none', async ({ page }) => {
	const BOARD = ['---', 'version: 3', 'active_sheet: s_1', 'sheets:',
		'  - { id: s_1, name: One, columns: [{ id: c_a, name: A }], rows: [{ id: r_1, cells: { c_a: first } }] }',
		'  - { id: s_2, name: Two, columns: [{ id: c_a, name: A }], rows: [{ id: r_1, cells: { c_a: second } }] }', '---', ''].join('\n');
	await bare(page);
	await leave(page, [BOARD]);
	await mountAll(page);
	await expect(page.locator('.bt-status-bar .bt-status-tabs .bt-sheet-tabbar'), 'in the status bar').toHaveCount(1);
	await expect(page.locator('.rich-table-embed > .bt-sheet-tabbar'), 'not also below the table').toHaveCount(0);
	// Switching a sheet draws the table again; the tabs are put in the same place.
	await page.locator('.bt-sheet-tab').nth(1).click();
	await expect(page.locator('.rich-table-embed tbody td').first()).toHaveText('second');
	await expect(page.locator('.bt-status-bar .bt-status-tabs .bt-sheet-tabbar')).toHaveCount(1);
	await expect(page.locator('.rich-table-embed > .bt-sheet-tabbar')).toHaveCount(0);
});

test.describe('the tabs of a workbook can be used from the keyboard', () => {
	const THREE = ['---', 'version: 3', 'active_sheet: s_1', 'sheets:',
		'  - { id: s_1, name: One, columns: [{ id: c_a, name: A }], rows: [{ id: r_1, cells: { c_a: first } }] }',
		'  - { id: s_2, name: Two, columns: [{ id: c_a, name: A }], rows: [{ id: r_1, cells: { c_a: second } }] }',
		'  - { id: s_3, name: Three, columns: [{ id: c_a, name: A }], rows: [{ id: r_1, cells: { c_a: third } }] }', '---', ''].join('\n');
	const open = async (page: Page) => { await bare(page); await leave(page, [THREE]); await mountAll(page); };
	const cell = (page: Page) => page.locator('.rich-table-embed tbody td').first().innerText();

	test('the strip and its tabs say what they are, and only the selected tab is a tab stop', async ({ page }) => {
		await open(page);
		await expect(page.locator('.bt-sheet-tabbar')).toHaveAttribute('role', 'tablist');
		const tabs = page.locator('.bt-sheet-tab');
		for (const [i, selected] of [true, false, false].entries()) {
			await expect(tabs.nth(i)).toHaveAttribute('role', 'tab');
			await expect(tabs.nth(i)).toHaveAttribute('aria-selected', String(selected));
			await expect(tabs.nth(i)).toHaveAttribute('tabindex', selected ? '0' : '-1');
		}
	});
	test('arrows switch the sheet and focus follows it, wrapping at both ends', async ({ page }) => {
		await open(page);
		await page.locator('.bt-sheet-tab-active').focus();
		await page.keyboard.press('ArrowRight');
		await expect.poll(() => cell(page)).toBe('second');
		await expect(page.locator('.bt-sheet-tab-active')).toBeFocused();
		await expect(page.locator('.bt-sheet-tab-active')).toHaveText('Two');
		await page.keyboard.press('End');
		await expect.poll(() => cell(page)).toBe('third');
		await expect(page.locator('.bt-sheet-tab-active')).toBeFocused();
		await page.keyboard.press('ArrowRight');
		await expect.poll(() => cell(page)).toBe('first');
		await page.keyboard.press('ArrowLeft');
		await expect.poll(() => cell(page)).toBe('third');
		await page.keyboard.press('Home');
		await expect.poll(() => cell(page)).toBe('first');
		await expect(page.locator('.bt-sheet-tab-active')).toBeFocused();
	});
	test('Enter and Space on a focused tab that is not selected select it', async ({ page }) => {
		await open(page);
		await page.locator('.bt-sheet-tab', { hasText: 'Three' }).focus();
		await page.keyboard.press('Enter');
		await expect.poll(() => cell(page)).toBe('third');
		await page.locator('.bt-sheet-tab', { hasText: 'Two' }).focus();
		await page.keyboard.press(' ');
		await expect.poll(() => cell(page)).toBe('second');
	});
	test('keys the strip does not take are left to the page', async ({ page }) => {
		await open(page);
		await page.locator('.bt-sheet-tab-active').focus();
		const handled = await page.evaluate(() => {
			const tab = document.querySelector('.bt-sheet-tab-active')!;
			return ['ArrowDown', 'a', 'Tab', 'Escape'].map(key => !tab.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));
		});
		expect(handled).toEqual([false, false, false, false]);
		expect(await cell(page)).toBe('first');
	});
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
	// A page has no plugin store to send the reader to: no button, even for a block written by a newer build.
	await expect(page.locator('.bt-version-banner-btn')).toHaveCount(0);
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

test('a page with no YAML reader installed says so, instead of calling every block unreadable', async ({ page }) => {
	await page.setContent('<!doctype html><body><div id="page"></div></body>');
	await page.addStyleTag({ path: STYLES });
	// A bundle of the embed layer that installs nothing: what a host that forgot setYamlAdapter ships.
	await page.addScriptTag({ path: path.join(here, 'embed-bare.generated.js') });
	const message = await page.evaluate(async source => {
		const RT = (window as unknown as { RT: { placeholderHtml(s: string): string; mountEmbeds(r: ParentNode): Promise<unknown[]> } }).RT;
		document.getElementById('page')!.innerHTML = RT.placeholderHtml(source);
		try { await RT.mountEmbeds(document); return 'no error'; } catch (e) { return (e as Error).message; }
	}, TABLE);
	expect(message).toMatch(/setYamlAdapter/);
	expect(await page.locator('.bt-version-banner').count(), 'it is the host\'s mistake, not a block that cannot be read').toBe(0);
});

test('a block the host\'s engine fails on is said to have failed, and the other blocks and a later call are not affected', async ({ page }) => {
	const logged: string[] = [];
	page.on('console', m => { if (m.type() === 'error') logged.push(m.text()); });
	await bare(page);
	const one = (n: number) => ['---', 'version: 2', 'columns:', '  - { id: c_a, name: A }', 'rows:', `  - { id: r_1, cells: { c_a: cell${n} } }`, '---', ''].join('\n');
	await leave(page, [one(1), one(2)]);
	const outcome = await page.evaluate(async () => {
		const RT = (window as unknown as { RT: { mountEmbeds(r: ParentNode, o?: unknown): Promise<unknown[]> } }).RT;
		const failing = { renderMarkdown: (md: string, el: HTMLElement) => { if (md === 'cell1') throw new Error('engine failed on cell1'); el.textContent = md; return Promise.resolve(); } };
		try { await RT.mountEmbeds(document, failing); return 'resolved'; } catch (e) { return `rejected: ${(e as Error).message}`; }
	});
	expect(outcome, 'one block failing does not fail the call').toBe('resolved');
	const embeds = page.locator('.rich-table-embed');
	await expect(embeds.nth(0).locator('.bt-version-banner')).toBeVisible();
	await expect(embeds.nth(0).locator('.bt-unread-source')).toContainText('cell1');
	await expect(embeds.nth(1).locator('tbody td')).toHaveText('cell2');
	expect(logged.join('\n'), 'the cause is in the console for the developer').toContain('engine failed on cell1');
	// A later call, with an engine that works, draws the block that failed.
	await page.evaluate(async () => {
		const RT = (window as unknown as { RT: { mountEmbeds(r: ParentNode, o?: unknown): Promise<unknown[]> } }).RT;
		await RT.mountEmbeds(document, { retryFailed: true, renderMarkdown: (md: string, el: HTMLElement) => { el.textContent = md; return Promise.resolve(); } });
	});
	await expect(embeds.nth(0).locator('tbody td')).toHaveText('cell1');
	await expect(embeds.nth(0).locator('.bt-version-banner')).toHaveCount(0);
});

test('two calls that try a failed block again at once draw it once', async ({ page }) => {
	await bare(page);
	const wb = WORKBOOK;
	await leave(page, [wb]);
	const result = await page.evaluate(async () => {
		const RT = (window as unknown as { RT: { mountEmbeds(r: ParentNode, o?: unknown): Promise<unknown[]> } }).RT;
		// The first drawing fails, so the block holds a banner and the next calls are to draw it again.
		await RT.mountEmbeds(document, { renderMarkdown: () => { throw new Error('first try fails'); } });
		const working = { retryFailed: true, renderMarkdown: (md: string, el: HTMLElement) => new Promise<void>(r => window.setTimeout(() => { el.textContent = md; r(); }, 60)) };
		await Promise.all([RT.mountEmbeds(document, working), RT.mountEmbeds(document, working), RT.mountEmbeds(document, working)]);
		await new Promise(r => window.setTimeout(r, 300));
		return { tabBars: document.querySelectorAll('.bt-sheet-tabbar').length, tables: document.querySelectorAll('.rich-table-embed table').length, banners: document.querySelectorAll('.bt-version-banner').length };
	});
	expect(result).toEqual({ tabBars: 1, tables: 1, banners: 0 });
});

test('a block that has left the page is ended the next time the page is mounted', async ({ page }) => {
	await bare(page);
	await leave(page, [TABLE]);
	const live = () => page.evaluate(() => (window as unknown as { __n: number }).__n);
	await page.evaluate(() => {
		const w = window as unknown as { __n: number };
		w.__n = 0;
		const add = document.addEventListener.bind(document), remove = document.removeEventListener.bind(document);
		document.addEventListener = ((t: string, l: EventListenerOrEventListenerObject, o?: boolean) => { w.__n++; return add(t, l, o); }) as typeof document.addEventListener;
		document.removeEventListener = ((t: string, l: EventListenerOrEventListenerObject, o?: boolean) => { w.__n--; return remove(t, l, o); }) as typeof document.removeEventListener;
	});
	const before = await live();
	await mountAll(page);
	expect(await live(), 'a drawn table listens on the document').toBeGreaterThan(before);
	// What an editor preview or a router does: the old content goes, new content arrives, and the page is mounted again.
	await page.evaluate(() => { document.getElementById('page')!.innerHTML = '<p>another note</p>'; });
	await mountAll(page);
	expect(await live(), 'what the removed block listened to is given back').toBe(before);
});

test('a block whose rows come from a file or a query is not drawn as a table, whether or not it also names columns', async ({ page }) => {
	await bare(page);
	const withColumns = '---\nversion: 2\nxlsxSource: { path: data.xlsx }\ncolumns:\n  - { id: c_a, name: A }\nrows:\n  - { id: r_1, cells: { c_a: stale } }\n---\n';
	const tasks = '---\nversion: 2\ntasks: { query: "not done" }\ncolumns:\n  - { id: c_a, name: A }\nrows: []\n---\n';
	const secondSheet = ['---', 'version: 3', 'sheets:', '  - id: s_1', '    name: Own', '    columns:', '      - { id: c_a, name: A }', '    rows:', '      - { id: r_1, cells: { c_a: own } }',
		'  - id: s_2', '    name: From a file', '    xlsxSource: { path: data.xlsx }', '    columns:', '      - { id: c_a, name: A }', '    rows: []', '---', ''].join('\n');
	await leave(page, [withColumns, tasks, secondSheet]);
	await mountAll(page);
	const embeds = page.locator('.rich-table-embed');
	for (const i of [0, 1]) {
		await expect(embeds.nth(i).locator('.bt-version-banner')).toContainText('another file or a query');
		await expect(embeds.nth(i).locator('table')).toHaveCount(0);
	}
	// A workbook with one sheet of its own and one from a file: the sheet from the file says so, the other is drawn.
	await expect(embeds.nth(2).locator('.bt-sheet-tab')).toHaveText(['Own', 'From a file']);
	await expect(embeds.nth(2).locator('tbody td')).toHaveText('own');
	await embeds.nth(2).locator('.bt-sheet-tab', { hasText: 'From a file' }).click();
	await expect(embeds.nth(2).locator('.bt-version-banner')).toContainText('another file or a query');
	await expect(embeds.nth(2).locator('.bt-sheet-tab')).toHaveText(['Own', 'From a file']);
});

test('a block that failed is not drawn again by a page that mounts on every change, unless it is asked to', async ({ page }) => {
	const errors: string[] = [];
	page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
	await bare(page);
	await leave(page, [TABLE]);
	await page.evaluate(async () => {
		const RT = (window as unknown as { RT: { mountEmbeds(r: ParentNode, o?: unknown): Promise<unknown[]> } }).RT;
		const failing = { renderMarkdown: () => { throw new Error('always fails'); } };
		// An observer that mounts again on every change, as an editor preview or a viewer does. The banner is a change.
		new MutationObserver(() => void RT.mountEmbeds(document, failing)).observe(document.body, { childList: true, subtree: true });
		await RT.mountEmbeds(document, failing);
		for (let i = 0; i < 5; i++) { document.body.appendChild(document.createElement('p')); await new Promise(r => window.setTimeout(r, 40)); }
		await new Promise(r => window.setTimeout(r, 300));
	});
	expect(errors.filter(e => e.includes('could not be drawn')), 'it failed once and was left as a banner').toHaveLength(1);
});

test('a drawing that was waited on when the block was drawn again gives up and leaves one tab bar', async ({ page }) => {
	await bare(page);
	await leave(page, [WORKBOOK]);
	const bars = await page.evaluate(async ({ next }) => {
		const RT = (window as unknown as { RT: { mountEmbeds(r: ParentNode, o?: unknown): Promise<unknown[]>; encodeSource(s: string): string } }).RT;
		const slow = { renderMarkdown: (md: string, el: HTMLElement) => new Promise<void>(r => window.setTimeout(() => { el.textContent = md; r(); }, 120)) };
		await RT.mountEmbeds(document, slow);
		// Click the second tab: its drawing is slow. While it is awaited the block's text changes and it is drawn again.
		(document.querySelectorAll('.bt-sheet-tab')[1] as HTMLElement).click();
		await new Promise(r => window.setTimeout(r, 30));
		document.querySelector('.rich-table-embed')!.setAttribute('data-rich-table-source', RT.encodeSource(next));
		await RT.mountEmbeds(document, slow);
		await new Promise(r => window.setTimeout(r, 500));
		return { tabBars: document.querySelectorAll('.bt-sheet-tabbar').length, tabs: document.querySelectorAll('.bt-sheet-tab').length };
	}, { next: WORKBOOK.replace('name: Fruit', 'name: Fruit2') });
	expect(bars).toEqual({ tabBars: 1, tabs: 2 });
});

test('a sheet that fails to draw keeps the tabs, so the others can still be read, and drawing it again is asked for', async ({ page }) => {
	await bare(page);
	await leave(page, [WORKBOOK]);
	const state = await page.evaluate(async () => {
		const RT = (window as unknown as { RT: { mountEmbeds(r: ParentNode, o?: unknown): Promise<Array<{ failed: boolean }>> } }).RT;
		// The engine fails on the second sheet's content only.
		const engine = (md: string, el: HTMLElement) => { if (md === 'leek') throw new Error('no leek'); el.textContent = md; return Promise.resolve(); };
		const [mounted] = await RT.mountEmbeds(document, { renderMarkdown: engine });
		(document.querySelectorAll('.bt-sheet-tab')[1] as HTMLElement).click();
		await new Promise(r => window.setTimeout(r, 300));
		const onFailure = { failed: mounted!.failed, tabs: document.querySelectorAll('.bt-sheet-tab').length, banner: !!document.querySelector('.bt-version-banner') };
		(document.querySelectorAll('.bt-sheet-tab')[0] as HTMLElement).click();
		await new Promise(r => window.setTimeout(r, 300));
		return { onFailure, back: { failed: mounted!.failed, cell: document.querySelector('tbody td')?.textContent ?? null, banner: !!document.querySelector('.bt-version-banner') } };
	});
	expect(state.onFailure).toEqual({ failed: true, tabs: 2, banner: true });
	expect(state.back, 'the first sheet can be read again and the block is no longer failed').toEqual({ failed: false, cell: 'apple', banner: false });
});

type Watcher = { schedule(): void; observe(): void; stop(): void; settled(): Promise<void> };
type WatchApi = { watchEmbeds(r: ParentNode, o?: unknown): Watcher; placeholderHtml(s: string): string };

// The number of times a page is mounted is the number of times it is searched for placeholders, so a root that counts
// its searches counts the mountings, whether or not they find anything new to draw.
const countingRoot = (el: HTMLElement) => {
	const root = { searches: 0, node: el };
	const original = el.querySelectorAll.bind(el);
	el.querySelectorAll = ((sel: string) => { root.searches++; return original(sel); }) as typeof el.querySelectorAll;
	return root;
};

test('a watcher joins the calls that come close together into one mounting', async ({ page }) => {
	await bare(page);
	await leave(page, [TABLE]);
	const searches = await page.evaluate(async (counting) => {
		const root = (new Function('el', `return (${counting})(el)`))(document.getElementById('page')) as { searches: number; node: HTMLElement };
		const watcher = (window as unknown as { RT: WatchApi }).RT.watchEmbeds(root.node, { debounceMs: 60 });
		for (let i = 0; i < 6; i++) { watcher.schedule(); await new Promise(r => window.setTimeout(r, 5)); }
		await watcher.settled();
		const afterBurst = root.searches;
		watcher.stop();
		return afterBurst;
	}, countingRoot.toString());
	expect(searches, 'six calls close together are one mounting').toBe(1);
});

test('a watcher that observes the page mounts when a block arrives, and not for anything else, including what its own drawing adds', async ({ page }) => {
	await bare(page);
	const result = await page.evaluate(async ({ counting, block }) => {
		const host = document.getElementById('page')!;
		const root = (new Function('el', `return (${counting})(el)`))(host) as { searches: number; node: HTMLElement };
		const watcher = (window as unknown as { RT: WatchApi }).RT.watchEmbeds(root.node, { debounceMs: 20 });
		watcher.observe();
		const wait = (ms: number) => new Promise(r => window.setTimeout(r, ms));
		// Content that is not a block: nothing to mount.
		for (let i = 0; i < 3; i++) { host.appendChild(document.createElement('p')).textContent = `text ${i}`; await wait(5); }
		await wait(150);
		const forOtherContent = root.searches;
		// A block arrives: one mounting, and the table it draws changes the page too, which must not ask for another.
		host.insertAdjacentHTML('beforeend', (window as unknown as { RT: WatchApi }).RT.placeholderHtml(block));
		await wait(500);
		const afterBlock = root.searches;
		const tables = document.querySelectorAll('.rich-table-embed table').length;
		watcher.stop();
		return { forOtherContent, afterBlock, tables };
	}, { counting: countingRoot.toString(), block: TABLE });
	expect(result.forOtherContent, 'text arriving is not a block').toBe(0);
	expect(result.tables).toBe(1);
	expect(result.afterBlock, 'one mounting for the block; drawing it is not another').toBe(1);
});

test('a watcher that has been stopped does not mount, and the call it had waiting is dropped', async ({ page }) => {
	await bare(page);
	const result = await page.evaluate(async ({ counting, block }) => {
		const host = document.getElementById('page')!;
		const root = (new Function('el', `return (${counting})(el)`))(host) as { searches: number; node: HTMLElement };
		const watcher = (window as unknown as { RT: WatchApi }).RT.watchEmbeds(root.node, { debounceMs: 40 });
		watcher.observe();
		watcher.schedule();
		watcher.stop();
		host.insertAdjacentHTML('beforeend', (window as unknown as { RT: WatchApi }).RT.placeholderHtml(block));
		watcher.schedule();
		await new Promise(r => window.setTimeout(r, 300));
		return { searches: root.searches, tables: document.querySelectorAll('.rich-table-embed table').length };
	}, { counting: countingRoot.toString(), block: TABLE });
	expect(result).toEqual({ searches: 0, tables: 0 });
});

test('stopping a watcher lets go of its observer and its waiting timer', async ({ page }) => {
	await bare(page);
	const released = await page.evaluate(async () => {
		const w = window as unknown as { RT: WatchApi; MutationObserver: typeof MutationObserver; clearTimeout: typeof clearTimeout };
		let disconnected = 0, cleared = 0, observers = 0;
		const RealObserver = w.MutationObserver;
		w.MutationObserver = class extends RealObserver { constructor(cb: MutationCallback) { super(cb); observers++; } disconnect() { disconnected++; super.disconnect(); } } as typeof MutationObserver;
		const realClear = w.clearTimeout;
		w.clearTimeout = ((id?: number) => { cleared++; return realClear(id); }) as typeof clearTimeout;
		const watcher = w.RT.watchEmbeds(document, { debounceMs: 500 });
		watcher.observe();
		watcher.schedule();
		const before = { cleared, disconnected };
		watcher.stop();
		w.MutationObserver = RealObserver; w.clearTimeout = realClear;
		return { observers, before, after: { cleared, disconnected } };
	});
	expect(released.observers).toBe(1);
	expect(released.after.disconnected - released.before.disconnected, 'the observer is disconnected').toBe(1);
	expect(released.after.cleared - released.before.cleared, 'the waiting timer is cleared').toBe(1);
});

test('a watcher on a page in another window uses that window\'s observer and timer', async ({ page }) => {
	await bare(page);
	const used = await page.evaluate(async ({ block }) => {
		const frame = document.body.appendChild(document.createElement('iframe'));
		const inner = frame.contentWindow as Window & typeof globalThis;
		inner.document.body.innerHTML = '<div id="page"></div>';
		const seen = { observer: 0, timer: 0 };
		const Real = inner.MutationObserver;
		inner.MutationObserver = class extends Real { constructor(cb: MutationCallback) { super(cb); seen.observer++; } } as typeof MutationObserver;
		const realSet = inner.setTimeout.bind(inner);
		inner.setTimeout = ((fn: TimerHandler, ms?: number) => { seen.timer++; return realSet(fn, ms); }) as typeof setTimeout;
		const host = inner.document.getElementById('page')!;
		const watcher = (window as unknown as { RT: WatchApi }).RT.watchEmbeds(host, { debounceMs: 10 });
		watcher.observe();
		watcher.schedule();
		await watcher.settled();
		watcher.stop();
		void block;
		return seen;
	}, { block: TABLE });
	expect(used.observer, 'the observer belongs to the window the page is in').toBe(1);
	expect(used.timer, 'so does the timer').toBeGreaterThan(0);
});

/** What the built-in Markdown draws for `markdown`, as the markup it leaves in an element. */
const drawBasic = (page: Page, markdown: string) => page.evaluate(md => {
	const RT = (window as unknown as { RT: { createDefaultHost(): { renderMarkdown(m: string, el: HTMLElement, p: string, s: unknown): Promise<void> } } }).RT;
	const el = document.createElement('div');
	document.body.appendChild(el);
	return RT.createDefaultHost().renderMarkdown(md, el, '', { register() { /* nothing */ }, registerDomEvent() { /* nothing */ } }).then(() => el.innerHTML);
}, markdown);

test.describe('the Markdown a page without an engine of its own draws in a cell', () => {
	test('paragraphs, line breaks, emphasis, code, highlight and strike', async ({ page }) => {
		await bare(page);
		expect(await drawBasic(page, 'one **bold** and *slanted* and _also_ `code` ==marked== ~~gone~~\n\nsecond')).toBe(
			'<p>one <strong>bold</strong> and <em>slanted</em> and <em>also</em> <code>code</code> <mark>marked</mark> <del>gone</del></p><p>second</p>');
		expect(await drawBasic(page, 'a<br>b')).toBe('<p>a<br>b</p>');
		expect(await drawBasic(page, 'soft\nbreak')).toBe('<p>soft<br>break</p>');
	});
	test('links the way the renderer recognises them, and a wikilink with its target', async ({ page }) => {
		await bare(page);
		expect(await drawBasic(page, '[site](https://x.y) and [[Note]] and [[Note|shown]]')).toBe(
			'<p><a class="external-link" href="https://x.y" rel="noopener">site</a> and <a class="internal-link" data-href="Note">Note</a> and <a class="internal-link" data-href="Note">shown</a></p>');
	});
	test('lists, task lists and code blocks', async ({ page }) => {
		await bare(page);
		expect(await drawBasic(page, '- one\n- two\n\n1. first\n2. second')).toBe('<ul><li>one</li><li>two</li></ul><ol><li>first</li><li>second</li></ol>');
		expect(await drawBasic(page, '- [ ] todo\n- [x] done')).toBe(
			'<ul class="contains-task-list"><li class="task-list-item"><input class="task-list-item-checkbox" type="checkbox" data-task=" "> todo</li><li class="task-list-item is-checked"><input class="task-list-item-checkbox" type="checkbox" data-task="x" checked=""> done</li></ul>');
		expect(await drawBasic(page, '```python\nx = 1 < 2\n```')).toBe('<pre><code class="language-python">x = 1 &lt; 2\n</code></pre>');
		expect(await drawBasic(page, '> quoted')).toBe('<blockquote><p>quoted</p></blockquote>');
	});
	test('nothing in the text is taken for markup, and only safe links are links', async ({ page }) => {
		await bare(page);
		const html = await drawBasic(page, '<img src=x onerror=alert(1)> <script>alert(2)</script> [bad](javascript:alert(3)) [data](data:text/html,x) [ok](mailto:a@b.c)');
		expect(html).not.toMatch(/<img|<script|href="javascript|href="data/i);
		expect(html).toContain('&lt;script&gt;');
		expect(html).toContain('href="mailto:a@b.c"');
		expect(html, 'a link that is not safe is shown as its text').toContain('bad');
	});
	test('the renderer\'s own rewriting of lists and blank lines works on it', async ({ page }) => {
		await bare(page);
		const cell = ['---', 'version: 2', 'columns:', '  - { id: c_a, name: A, width: 240 }', 'rows:', '  - id: r_1', '    cells:', '      c_a: |-', '        - one', '        - two', '        ', '        after', '---', ''].join('\n');
		await leave(page, [cell]);
		await mountAll(page);
		const td = page.locator('.rich-table-embed tbody td').first();
		await expect(td.locator('.bt-list-block .bt-list-marker')).toHaveCount(2);
		await expect(td).toContainText('after');
	});
});

test.describe('the icons a page draws when its host brings none', () => {
	const drawIcon = (page: Page, name: string) => page.evaluate(n => {
		const RT = (window as unknown as { RT: { createDefaultHost(): { icon(el: HTMLElement, n: string): void } } }).RT;
		const el = document.createElement('span');
		document.body.appendChild(el);
		RT.createDefaultHost().icon(el, n);
		const svg = el.querySelector('svg');
		return { html: el.innerHTML, svg: !!svg, sized: svg?.hasAttribute('width') || svg?.hasAttribute('height'), box: svg?.getAttribute('viewBox') ?? null, stroke: svg?.getAttribute('stroke') ?? null, shapes: svg?.children.length ?? 0 };
	}, name);
	test('a known name is an svg that takes its colour and its size from the page', async ({ page }) => {
		await bare(page);
		const plus = await drawIcon(page, 'plus');
		expect(plus).toMatchObject({ svg: true, box: '0 0 24 24', stroke: 'currentColor', shapes: 2, sized: false });
	});
	test('a name it does not know is left blank, and drawing again replaces what was there', async ({ page }) => {
		await bare(page);
		expect(await drawIcon(page, 'no-such-icon-name')).toMatchObject({ svg: false, html: '' });
		const twice = await page.evaluate(() => {
			const RT = (window as unknown as { RT: { createDefaultHost(): { icon(el: HTMLElement, n: string): void } } }).RT;
			const el = document.createElement('span');
			const host = RT.createDefaultHost();
			host.icon(el, 'plus'); host.icon(el, 'minus'); host.icon(el, 'nope');
			return el.innerHTML;
		});
		expect(twice).toBe('');
	});
	test('a name that only an object inherits is not an icon', async ({ page }) => {
		await bare(page);
		for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
			expect(await drawIcon(page, name), name).toMatchObject({ svg: false, html: '' });
		}
	});
	test('the banner icons a block that cannot be drawn shows are drawn', async ({ page }) => {
		await bare(page);
		await leave(page, ['---\nversion: 99\ncolumns: []\n---\n']);
		await mountAll(page);
		await expect(page.locator('.bt-version-banner-icon svg')).toHaveCount(1);
		await expect(page.locator('.bt-version-banner-icon svg')).toHaveCSS('width', '16px');
	});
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

test.describe('what a watcher does before each mounting', () => {
	type Hooked = { watchEmbeds(r: ParentNode, o: { debounceMs: number; beforeMount?: () => void }): Watcher };
	test('it runs once before each mounting, and not for the calls a mounting joins', async ({ page }) => {
		await bare(page);
		await leave(page, [TABLE]);
		const r = await page.evaluate(async () => {
			const order: string[] = [];
			const watcher = (window as unknown as { RT: Hooked }).RT.watchEmbeds(document.getElementById('page')!, { debounceMs: 30, beforeMount: () => { order.push(`before(${document.querySelectorAll('.bt-render-root').length} drawn)`); } });
			for (let i = 0; i < 4; i++) { watcher.schedule(); await new Promise(res => window.setTimeout(res, 5)); }
			await watcher.settled();
			order.push(`after(${document.querySelectorAll('.bt-render-root').length} drawn)`);
			watcher.schedule();
			await watcher.settled();
			watcher.stop();
			return order;
		});
		expect(r, 'one call before the drawing, one before the second mounting').toEqual(['before(0 drawn)', 'after(1 drawn)', 'before(1 drawn)']);
	});
	test('a hook that throws does not stop the mounting', async ({ page }) => {
		await bare(page);
		await leave(page, [TABLE]);
		const errors: string[] = [];
		page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
		await page.evaluate(async () => {
			const watcher = (window as unknown as { RT: Hooked }).RT.watchEmbeds(document.getElementById('page')!, { debounceMs: 0, beforeMount: () => { throw new Error('the theme could not be read'); } });
			watcher.schedule();
			await watcher.settled();
			watcher.stop();
		});
		await expect(page.locator('.rich-table-embed tbody tr')).toHaveCount(2);
		expect(errors.join(' ')).toContain('the theme could not be read');
	});
	test('a mounting that was waiting behind a slow one, when the watcher is stopped, does not call it', async ({ page }) => {
		await bare(page);
		await leave(page, [oneCell('slow')]);
		const calls = await page.evaluate(async () => {
			let n = 0;
			let release: () => void = () => { /* set below */ };
			const gate = new Promise<void>(res => { release = res; });
			const RT = (window as unknown as { RT: { watchEmbeds(r: ParentNode, o: unknown): Watcher } }).RT;
			const watcher = RT.watchEmbeds(document.getElementById('page')!, {
				debounceMs: 0,
				beforeMount: () => { n++; },
				renderMarkdown: (_md: string, el: HTMLElement) => gate.then(() => { el.textContent = 'x'; }),
			});
			watcher.schedule();
			await new Promise(res => window.setTimeout(res, 40));
			// The first mounting is held at its Markdown; a second is asked for and waits behind it.
			watcher.schedule();
			await new Promise(res => window.setTimeout(res, 40));
			watcher.stop();
			release();
			await new Promise(res => window.setTimeout(res, 80));
			return n;
		});
		expect(calls, 'only the mounting that had begun').toBe(1);
	});
	test('after stop it is not called again', async ({ page }) => {
		await bare(page);
		await leave(page, [TABLE]);
		const calls = await page.evaluate(async () => {
			let n = 0;
			const watcher = (window as unknown as { RT: Hooked }).RT.watchEmbeds(document.getElementById('page')!, { debounceMs: 0, beforeMount: () => { n++; } });
			watcher.stop();
			watcher.schedule();
			await new Promise(res => window.setTimeout(res, 60));
			return n;
		});
		expect(calls).toBe(0);
	});
});
