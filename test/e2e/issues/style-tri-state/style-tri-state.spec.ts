import { test, expect } from '../../common/test-base';
import { tableSource } from '../../common/fixtures';

// Bold and italic in the style panel answer three ways: no opinion, on, and off against a wider rule.
const base = tableSource({ widths: [80, 80], rows: [{ 0: 'a1', 1: 'b1' }, { 0: 'a2', 1: 'b2' }] });
// The styles go before the closing `---`: below it nothing is read.
const withStyles = (styles: string) => base.replace(/\n---\n/, `\nstyles:\n${styles}\n---\n`);

const COLUMN_BOLD = withStyles('  - { target: c_0, bold: true }');
const CELL_NOT_BOLD = withStyles('  - { target: c_0, bold: true }\n  - { target: r_0.c_0, bold: false }');

const boldBox = (page: import('@playwright/test').Page) => page.locator('.bt-cp-style-row', { hasText: /^Bold/ }).locator('input');
const apply = (page: import('@playwright/test').Page) => page.locator('.bt-sp-apply').click();
const isBold = (page: import('@playwright/test').Page, row: number) =>
	page.locator(`[data-row="${row}"][data-col="0"]`).evaluate(el => el.classList.contains('bt-bold'));

async function open(page: import('@playwright/test').Page, row: number): Promise<void> {
	await page.locator(`[data-row="${row}"][data-col="0"]`).dblclick();
	await expect(boldBox(page)).toBeVisible();
}

test.describe('bold in the style panel has three states', () => {
	test('a cell that only inherits bold from its column opens as no opinion', async ({ page, renderFull }) => {
		await renderFull(COLUMN_BOLD);
		expect(await isBold(page, 1)).toBe(true);
		await open(page, 1);
		await expect(boldBox(page)).toHaveAttribute('data-bt-state', 'inherit');
		expect(await boldBox(page).evaluate((b: HTMLInputElement) => b.indeterminate)).toBe(true);
	});

	test('a click goes on, then off, then back to no opinion', async ({ page, renderFull }) => {
		await renderFull(COLUMN_BOLD);
		await open(page, 1);
		const states: (string | null)[] = [];
		for (let i = 0; i < 3; i++) {
			await boldBox(page).click();
			states.push(await boldBox(page).getAttribute('data-bt-state'));
		}
		expect(states).toEqual(['on', 'off', 'inherit']);
	});

	test('off against a bold column previews as not bold, and applying it writes bold false', async ({ page, renderFull }) => {
		await renderFull(COLUMN_BOLD);
		await open(page, 1);
		await boldBox(page).click();
		await boldBox(page).click();
		await expect(boldBox(page)).toHaveAttribute('data-bt-state', 'off');
		expect(await isBold(page, 1)).toBe(false);
		await apply(page);
		const ops = await page.evaluate(() => window.__btOps);
		expect(ops).toContainEqual(expect.objectContaining({ type: 'set-cell-style', rowId: 'r_0', colId: 'c_0', bold: false }));
		// The column keeps its bold for the other cells: nothing is split out of it.
		expect(ops.map(o => o.type)).not.toContain('split-range-style');
	});

	test('taking a background the column gives off one cell splits that cell out of the column', async ({ page, renderFull }) => {
		await renderFull(withStyles('  - { target: c_0, bg: "#ffeecc" }'));
		await open(page, 1);
		await page.locator('.bt-cp-style-row', { hasText: /^Background/ }).locator('input[type="checkbox"]').uncheck();
		await apply(page);
		const ops = await page.evaluate(() => window.__btOps);
		expect(ops.map(o => o.type)).toEqual(['split-range-style', 'set-cell-style']);
		expect(ops[0]).toMatchObject({ rangeTarget: 'c_0', excludeRowId: 'r_0', excludeColId: 'c_0' });
	});

	test('applying with nothing changed does not split the column', async ({ page, renderFull }) => {
		await renderFull(withStyles('  - { target: c_0, bg: "#ffeecc", bold: true }'));
		await open(page, 1);
		await apply(page);
		const ops = await page.evaluate(() => window.__btOps);
		expect(ops.map(o => o.type)).not.toContain('split-range-style');
	});

	test('on writes bold true, and no opinion writes nothing for bold', async ({ page, renderFull }) => {
		await renderFull(COLUMN_BOLD);
		await open(page, 1);
		await boldBox(page).click();
		await apply(page);
		let ops = await page.evaluate(() => window.__btOps);
		expect(ops).toContainEqual(expect.objectContaining({ type: 'set-cell-style', rowId: 'r_0', colId: 'c_0', bold: true }));

		await renderFull(COLUMN_BOLD);
		await open(page, 1);
		await apply(page);
		ops = await page.evaluate(() => window.__btOps);
		expect(ops).toContainEqual(expect.objectContaining({ type: 'set-cell-style', rowId: 'r_0', colId: 'c_0', bold: null }));
	});

	test('a cell whose own rule says false opens as off, and is not shown bold', async ({ page, renderFull }) => {
		await renderFull(CELL_NOT_BOLD);
		expect(await isBold(page, 1)).toBe(false);
		expect(await isBold(page, 2)).toBe(true);
		await open(page, 1);
		await expect(boldBox(page)).toHaveAttribute('data-bt-state', 'off');
	});

	test('closing the panel without applying restores what the cell showed', async ({ page, renderFull }) => {
		await renderFull(COLUMN_BOLD);
		await open(page, 1);
		await boldBox(page).click();
		await boldBox(page).click();
		expect(await isBold(page, 1)).toBe(false);
		await page.keyboard.press('Escape');
		expect(await isBold(page, 1)).toBe(true);
	});
});
