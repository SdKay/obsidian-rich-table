import { test, expect } from '../../common/test-base';
import { tableSource } from '../../common/fixtures';

// The insert entries of a row's, a column's and a header's menu hold a box for how many to insert.
const SOURCE = tableSource({
	widths: [60, 60],
	rows: [{ 0: 'a1', 1: 'b1' }, { 0: 'a2', 1: 'b2' }, { 0: 'a3', 1: 'b3' }],
});

type Op = { type: string; count?: number; afterRowId?: string | null; afterColId?: string | null };
const opsOf = (page: import('@playwright/test').Page) => page.evaluate(() => (window as unknown as { __btOps: Op[] }).__btOps);

async function hoverTable(page: import('@playwright/test').Page) {
	const box = (await page.locator('.bt-table-wrapper:not(#wrapper)').boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await expect.poll(() => page.locator('.bt-col-selector').evaluate((el: HTMLElement) => el.classList.contains('bt-strip-visible'))).toBe(true);
}

const openRowMenu = async (page: import('@playwright/test').Page, idx: number) => {
	await hoverTable(page);
	await page.locator(`.bt-row-selector [data-idx="${idx}"]`).click();
	await expect(page.locator('.bt-cell-panel')).toBeVisible();
};
const entry = (page: import('@playwright/test').Page, text: string) => page.locator('.bt-cell-panel .bt-cp-item', { hasText: text });

test('a row menu entry holds a box that starts at 1', async ({ page, renderFull }) => {
	await renderFull(SOURCE);
	await openRowMenu(page, 2);
	await expect(entry(page, 'row(s) above').locator('input')).toHaveValue('1');
	await expect(entry(page, 'row(s) below').locator('input')).toHaveValue('1');
});

test('clicking the entry after changing the number inserts that many rows above the row', async ({ page, renderFull }) => {
	await renderFull(SOURCE);
	await openRowMenu(page, 2);
	await entry(page, 'row(s) above').locator('input').fill('3');
	await entry(page, 'row(s) above').locator('.bt-cp-item-icon').click();
	expect(await opsOf(page)).toEqual([{ type: 'insert-row', afterRowId: 'r_0', count: 3 }]);
	await expect(page.locator('.bt-cell-panel')).toHaveCount(0);
});

test('Enter in the box inserts, and clicking in the box does not', async ({ page, renderFull }) => {
	await renderFull(SOURCE);
	await openRowMenu(page, 2);
	const box = entry(page, 'row(s) below').locator('input');
	await box.click();
	await box.fill('4');
	expect(await opsOf(page)).toEqual([]);
	await expect(page.locator('.bt-cell-panel')).toBeVisible();
	await box.press('Enter');
	expect(await opsOf(page)).toEqual([{ type: 'insert-row', afterRowId: 'r_1', count: 4 }]);
});

for (const [typed, inserted] of [['0', 1], ['-2', 1], ['', 1], ['2.7', 2], ['500', 100]] as const) {
	test(`a box holding "${typed}" inserts ${inserted}`, async ({ page, renderFull }) => {
		await renderFull(SOURCE);
		await openRowMenu(page, 2);
		const box = entry(page, 'row(s) above').locator('input');
		await box.fill(typed);
		await box.press('Enter');
		expect(await opsOf(page)).toEqual([{ type: 'insert-row', afterRowId: 'r_0', count: inserted }]);
	});
}

test('a column menu entry inserts the number of columns written in it', async ({ page, renderFull }) => {
	await renderFull(SOURCE);
	await hoverTable(page);
	await page.locator('.bt-col-selector [data-idx="1"]').click();
	await expect(page.locator('.bt-cell-panel')).toBeVisible();
	await entry(page, 'column(s) after').locator('input').fill('2');
	await entry(page, 'column(s) after').locator('.bt-cp-item-icon').click();
	expect(await opsOf(page)).toEqual([{ type: 'insert-col', afterColId: 'c_1', count: 2 }]);
});

test('the header cell menu inserts columns by the number in the box, and rows below the header', async ({ page, renderFull }) => {
	await renderFull(SOURCE);
	await page.locator('th[data-row="0"][data-col="1"]').dblclick();
	await expect(page.locator('.bt-cell-panel')).toBeVisible();
	await entry(page, 'column(s) before').locator('input').fill('5');
	await entry(page, 'column(s) before').locator('.bt-cp-item-icon').click();
	expect(await opsOf(page)).toEqual([{ type: 'insert-col', afterColId: 'c_0', count: 5 }]);

	await page.locator('th[data-row="0"][data-col="1"]').dblclick();
	await entry(page, 'row(s) below').locator('input').fill('2');
	await entry(page, 'row(s) below').locator('.bt-cp-item-icon').click();
	expect((await opsOf(page)).at(-1)).toEqual({ type: 'insert-row', afterRowId: null, count: 2 });
});
