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
