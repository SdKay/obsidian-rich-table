import { test, expect } from '../../common/test-base';

// A key this build does not know, on the table and on what it holds, is still in the note after an edit.
const TABLE = `---
version: 2
x_top: top
columns:
  - { id: c_a, name: A, x_col: ca }
  - { id: c_b, name: B }
rows:
  - { id: r_a, x_row: ra, cells: { c_a: one, c_b: two, c_stray: s } }
  - { id: r_b, cells: { c_a: three } }
---
`;
const BOOK = `---
version: 2
x_book: 1
sheets:
  - id: s_a
    name: First
    x_sheet: 2
    columns:
      - { id: c_a, name: A, x_col: ca }
    rows:
      - { id: r_a, cells: { c_a: one } }
  - id: s_b
    name: Second
    columns:
      - { id: c_a, name: B }
    rows: []
---
`;

async function editFirstCell(page: import('@playwright/test').Page) {
	await page.locator('td.bt-td[data-row="1"][data-col="0"]').click();
	await expect(page.locator('.bt-editing')).toHaveCount(1);
	await page.keyboard.type('EDITED');
	await page.keyboard.press('Tab');
}

test('editing a cell of a table keeps its unknown keys, and the cell under a column it does not have', async ({ page, renderBlock }) => {
	const b = await renderBlock(TABLE);
	await editFirstCell(page);
	await expect.poll(() => b.noteText()).toContain('EDITED');
	const note = await b.noteText();
	for (const kept of ['x_top: top', 'x_col: ca', 'x_row: ra', 'c_stray: s']) expect(note, kept).toContain(kept);
});

test('editing a cell of a workbook keeps the keys of the workbook, a sheet and a column', async ({ page, renderBlock }) => {
	const b = await renderBlock(BOOK);
	await editFirstCell(page);
	await expect.poll(() => b.noteText()).toContain('EDITED');
	const note = await b.noteText();
	for (const kept of ['x_book: 1', 'x_sheet: 2', 'x_col: ca']) expect(note, kept).toContain(kept);
	expect(note.match(/id: s_a/g)).toHaveLength(1);
});

test('changing the live sort from the column menu keeps the keys the sort carries', async ({ page, renderBlock }) => {
	const b = await renderBlock(`---
version: 2
columns:
  - { id: c_a, name: A, width: 80 }
  - { id: c_b, name: B, width: 80 }
rows:
  - { id: r_a, cells: { c_a: one, c_b: two } }
  - { id: r_b, cells: { c_a: three, c_b: four } }
sort: { colId: c_a, dir: asc, x_sort: 9 }
---
`);
	const box = (await page.locator('.bt-table-wrapper:not(#wrapper)').boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await expect.poll(() => page.locator('.bt-col-selector').evaluate((el: HTMLElement) => el.classList.contains('bt-strip-visible'))).toBe(true);
	await page.locator('.bt-col-selector [data-idx="1"]').click();
	await page.locator('.bt-cell-panel .bt-cp-item', { hasText: 'Keep sorted descending' }).click();
	await expect.poll(() => b.noteText()).toContain('dir: desc');
	const note = await b.noteText();
	expect(note).toContain('colId: c_b');
	expect(note).toContain('x_sort: 9');
});

const SOURCE_WITH_UNKNOWN_VALUES = `---
version: 2
columns:
  - { id: c_a, name: A, width: 80, align: justify }
  - { id: c_b, name: B, width: 80 }
rows:
  - { id: r_a, cells: { c_a: one, c_b: two } }
aggregate: [sum, median]
views:
  - { id: v_g, type: gantt, x_gantt: 1 }
---
`;

test('a value this build does not know is kept through an edit, and gone when the user clears that key', async ({ page, renderBlock }) => {
	const b = await renderBlock(SOURCE_WITH_UNKNOWN_VALUES);
	await editFirstCell(page);
	await expect.poll(() => b.noteText()).toContain('EDITED');
	let note = await b.noteText();
	for (const kept of ['align: justify', 'median', 'type: gantt', 'x_gantt: 1']) expect(note, kept).toContain(kept);

	await b.reprocess();
	const box = (await page.locator('.bt-table-wrapper:not(#wrapper)').boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await expect.poll(() => page.locator('.bt-col-selector').evaluate((el: HTMLElement) => el.classList.contains('bt-strip-visible'))).toBe(true);
	await page.locator('.bt-col-selector [data-idx="0"]').click();
	await page.locator('.bt-cell-panel .bt-cp-item', { hasText: /^Align$/ }).click();
	await expect.poll(() => page.evaluate(() => window.RichTableReal.ShimMenu.opened.length)).toBeGreaterThan(0);
	expect(await page.evaluate(() => {
		const menus = window.RichTableReal.ShimMenu.opened;
		return menus[menus.length - 1]?.clickItem('Clear alignment') ?? false;
	})).toBe(true);
	await expect.poll(async () => (await b.noteText()).includes('justify')).toBe(false);
	note = await b.noteText();
	expect(note).toContain('median');
	expect(note).toContain('x_gantt: 1');
});
