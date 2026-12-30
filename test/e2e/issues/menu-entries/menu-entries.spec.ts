import type { Page } from '@playwright/test';
import { test, expect } from '../../common/test-base';
import { tableSource } from '../../common/fixtures';

// Menus the renderer builds through the host. Each is opened, its entries read back, and one chosen: the entries are
// what the user sees and the op is what choosing does.

const titles = (page: Page) => page.evaluate(() => window.RichTableReal.ShimMenu.opened.at(-1)?.items.map(i => i.title));
const checked = (page: Page) => page.evaluate(() => window.RichTableReal.ShimMenu.opened.at(-1)?.items.filter(i => i.checked).map(i => i.title));
const icons = (page: Page) => page.evaluate(() => window.RichTableReal.ShimMenu.opened.at(-1)?.items.map(i => i.icon));
const choose = (page: Page, title: string) => page.evaluate(t => window.RichTableReal.ShimMenu.opened.at(-1)!.clickItem(t), title);
const ops = (page: Page) => page.evaluate(() => window.__btOps);

const WITH_SORT = tableSource({ widths: [80, 80], rows: [{ 0: 'b', 1: '1' }, { 0: 'a', 1: '2' }] })
	.replace('rows:', 'sort: { colId: c_0, dir: desc }\nrows:');

test('the sort indicator offers both directions, marks the live one and can clear it', async ({ page, renderFull }) => {
	await renderFull(WITH_SORT);
	await page.locator('.bt-sort-active-btn').click();
	expect(await titles(page)).toEqual(['Keep sorted ascending', 'Keep sorted descending', 'Clear live sort']);
	expect(await checked(page)).toEqual(['Keep sorted descending']);
	expect(await icons(page)).toEqual(['arrow-up', 'arrow-down', 'x']);
	await choose(page, 'Keep sorted ascending');
	expect(await ops(page)).toContainEqual({ type: 'set-sort', sort: { colId: 'c_0', dir: 'asc' } });
});

test('a choice cell offers its options, marks the current one and changes to the one chosen', async ({ page, renderFull }) => {
	await renderFull(tableSource({ widths: [90], types: ['task-status'], rows: [{ 0: 'todo' }] }));
	await page.locator('.bt-choice-interactive').click();
	// A single click waits out a possible double click before it opens the menu.
	await expect.poll(() => titles(page)).toBeDefined();
	expect(await titles(page)).toEqual(['None', 'Todo', 'Pending', 'In Progress', 'Done', 'Cancel']);
	expect(await checked(page)).toEqual(['Todo']);
	await choose(page, 'Done');
	expect(await ops(page)).toContainEqual({ type: 'set-cell-content', rowId: 'r_0', colId: 'c_0', value: 'done' });
	// The menu is gone, so the pill is not left holding the table's hover.
	expect(await page.evaluate(() => window.RichTableReal.ShimMenu.opened.length)).toBe(0);
});

test('the toolbar\'s statistics menu marks what is on and choosing one sends its op', async ({ page, renderFull }) => {
	await renderFull(tableSource({ widths: [80], rows: [{ 0: '1' }, { 0: '2' }] }).replace('rows:', 'aggregate: [sum]\nrows:'));
	await page.locator('.bt-ctrl-btn[aria-label="More statistics"]').click();
	expect(await checked(page)).toEqual(['Sum']);
	await choose(page, 'Average');
	expect(await ops(page)).toContainEqual({ type: 'toggle-aggregate', agg: 'avg' });
});

test('the views menu lists the default view, offers to create one from a column and can delete the shown one', async ({ page, renderFull }) => {
	await renderFull(tableSource({ widths: [80, 80], types: ['task-status', 'date'], rows: [{ 0: 'todo', 1: '2026-01-02' }] }));
	await page.locator('.bt-ctrl-btn[aria-label="Views"]').click();
	const all = await titles(page);
	expect(all![0]).toBe('Table');
	expect(all!.some(x => x.startsWith('New kanban view'))).toBe(true);
	const idx = all!.findIndex(x => x.startsWith('New calendar view'));
	expect(idx).toBeGreaterThan(0);
	expect((await icons(page))![idx]).toBe('calendar-days');
	await choose(page, all![idx]!);
	expect(await ops(page)).toContainEqual({ type: 'create-view', viewType: 'calendar', dateColId: 'c_1' });
});

const WORKBOOK = [
	'---', 'version: 3', 'active_sheet: s_1', 'sheets:',
	'  - id: s_1', '    columns:', '      - { id: c_0, name: A, width: 80 }', '    rows:', '      - { id: r_0, cells: { c_0: x } }',
	'  - id: s_2', '    columns:', '      - { id: c_0, name: A, width: 80 }', '    rows:', '      - { id: r_0, cells: { c_0: y } }',
	'---', '',
].join('\n');

test('a sheet tab\'s menu offers rename, style and delete, and delete is for that sheet', async ({ page, renderBlock }) => {
	const block = await renderBlock(WORKBOOK);
	await page.locator('.bt-sheet-tab').nth(1).dispatchEvent('contextmenu');
	expect(await titles(page)).toEqual(['Rename sheet', 'Set tab style', 'Delete sheet']);
	expect(await icons(page)).toEqual(['pencil', 'palette', 'trash']);
	expect(await block.noteText()).toContain('id: s_2');
	await choose(page, 'Delete sheet');
	// The note loses the sheet the menu was opened on, and only that one.
	await expect.poll(async () => (await block.noteText()).includes('id: s_2')).toBe(false);
	expect(await block.noteText()).toContain('id: s_1');
});

test('the add button beside the sheet tabs asks for a new sheet', async ({ page, renderBlock }) => {
	const block = await renderBlock(WORKBOOK);
	const sheets = async () => ((await block.noteText()).match(/- id: s_/g) ?? []).length;
	expect(await sheets()).toBe(2);
	// The button carries the host's icon.
	expect(await page.locator('.bt-sheet-tab-add').getAttribute('data-icon')).toBe('plus');
	await page.locator('.bt-sheet-tab-add').click();
	await expect.poll(sheets).toBe(3);
});
