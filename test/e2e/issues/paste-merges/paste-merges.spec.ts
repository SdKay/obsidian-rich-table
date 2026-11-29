import { test, expect } from '../../common/test-base';
import { tableSource } from '../../common/fixtures';

// A merged range copied from one table keeps its merges when it is pasted into another, whichever way the paste arrives.
const TARGET = tableSource({
	widths: [80, 80, 80],
	rows: [{ 0: 'x1' }, { 0: 'x2' }, { 0: 'x3' }, { 0: 'x4' }],
});
// What "Copy as Excel/rich-table" puts on the clipboard for a range whose first column is merged over two rows.
const HTML = '<table><tbody><tr><td rowspan="2">a1</td><td>b1</td></tr><tr><td>b2</td></tr></tbody></table>';
const TEXT = 'a1\tb1\na1\tb2';

test('pasting while a cell is being edited keeps the merge', async ({ page, renderBlock }) => {
	const b = await renderBlock(TARGET);
	await page.locator('[data-row="2"][data-col="0"]').click();
	await expect(page.locator('[data-row="2"][data-col="0"].bt-editing')).toHaveCount(1);
	await page.evaluate(({ html, text }) => {
		const data = new DataTransfer();
		data.setData('text/html', html);
		data.setData('text/plain', text);
		document.querySelector('.bt-cell-editor, .bt-inline-editor, [contenteditable="true"]')!
			.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
	}, { html: HTML, text: TEXT });
	await expect.poll(async () => (await b.noteText()).includes('b2')).toBe(true);
	expect(await b.noteText()).toContain('merges:');
});

test('pasting onto a selected cell keeps the merge', async ({ page, context, renderBlock }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	const b = await renderBlock(TARGET);
	await page.evaluate(async ({ html, text }) => {
		await navigator.clipboard.write([new ClipboardItem({
			'text/html': new Blob([html], { type: 'text/html' }),
			'text/plain': new Blob([text], { type: 'text/plain' }),
		})]);
	}, { html: HTML, text: TEXT });
	const from = (await page.locator('[data-row="2"][data-col="0"]').boundingBox())!;
	const to = (await page.locator('[data-row="3"][data-col="1"]').boundingBox())!;
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 5 });
	await page.mouse.up();
	await expect(page.locator('[data-row="2"][data-col="0"]')).toHaveClass(/bt-selected/);
	await page.keyboard.press('Control+v');
	await expect.poll(async () => (await b.noteText()).includes('b2')).toBe(true);
	expect(await b.noteText()).toContain('merges:');
});

// "Copy as Excel/rich-table" of a whole table: the header row, then the data rows, the first column merged over two data rows.
const WHOLE_HTML = '<table><tbody><tr><td>H1</td><td>H2</td></tr><tr><td rowspan="2">a1</td><td>b1</td></tr><tr><td>b2</td></tr></tbody></table>';
const WHOLE_TEXT = 'H1\tH2\na1\tb1\na1\tb2';

test('pasting a whole table onto a header cell keeps the merges of its data rows', async ({ page, renderBlock }) => {
	const b = await renderBlock(TARGET);
	await page.locator('th[data-row="0"][data-col="0"]').click();
	await expect(page.locator('th[data-row="0"][data-col="0"].bt-editing')).toHaveCount(1);
	await page.evaluate(({ html, text }) => {
		const data = new DataTransfer();
		data.setData('text/html', html);
		data.setData('text/plain', text);
		document.querySelector('.bt-cell-editor, .bt-inline-editor, [contenteditable="true"]')!
			.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
	}, { html: WHOLE_HTML, text: WHOLE_TEXT });
	await expect.poll(async () => (await b.noteText()).includes('H2')).toBe(true);
	expect(await b.noteText()).toContain('merges:');
});
