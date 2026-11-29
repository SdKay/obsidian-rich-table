import { test, expect } from '../../common/test-base';
import type { Page } from '@playwright/test';
import { tableSource } from '../../common/fixtures';

// An empty block, and a sheet with no columns, can begin as the table that was copied: one button reads the clipboard.
const HTML = '<table><tbody><tr><td>Name</td><td>Qty</td></tr><tr><td rowspan="2">apple</td><td>1</td></tr><tr><td>2</td></tr></tbody></table>';
const TEXT = 'Name\tQty\napple\t1\napple\t2';

const paste = (page: Page) => page.locator('.bt-template-btn[data-preview-key="paste"]');
const note = (page: Page) => page.evaluate(() => {
	const w = window as unknown as { __btVault: { files: Map<string, string> }; __btNote: string };
	return w.__btVault.files.get(w.__btNote) ?? '';
});
const putOnClipboard = (page: Page, html: string, text: string) => page.evaluate(async ({ html, text }) => {
	await navigator.clipboard.write([new ClipboardItem({
		'text/html': new Blob([html], { type: 'text/html' }),
		'text/plain': new Blob([text], { type: 'text/plain' }),
	})]);
}, { html, text });

test('the button turns the table on the clipboard into the block, merges and all', async ({ page, context, renderBlock }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await renderBlock('');
	await putOnClipboard(page, HTML, TEXT);
	await paste(page).click();
	await expect.poll(() => note(page)).toContain('name: Name');
	const written = await note(page);
	expect(written).toContain('name: Qty');
	expect(written).toContain('c_');
	expect(written).toContain('merges:');
	expect(written.match(/apple/g)).toHaveLength(2);
});

test('a Markdown table on the clipboard works too', async ({ page, context, renderBlock }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await renderBlock('');
	await putOnClipboard(page, '', '| A | B |\n|---|---|\n| 1 | 2 |');
	await paste(page).click();
	await expect.poll(() => note(page)).toContain('name: A');
	expect(await note(page)).not.toContain('merges:');
});

test('with no table on the clipboard it says so and writes nothing', async ({ page, context, renderBlock }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	const b = await renderBlock('');
	await putOnClipboard(page, '', 'just a sentence');
	await paste(page).click();
	await expect.poll(() => b.getNotices()).toEqual(['The clipboard holds no table']);
	expect(await note(page)).not.toContain('columns:');
	await expect(paste(page)).toBeVisible();
});

test('a new sheet offers it too, and fills just that sheet', async ({ page, context, renderBlock }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	const b = await renderBlock(tableSource({ widths: [60], rows: [{ 0: 'stays' }] }));
	// The plugin's own way to a second sheet: the toolbar button, which makes an empty one.
	await page.locator('.bt-ctrl-btn[aria-label="New sheet"]').click();
	await expect.poll(async () => ((await note(page)).match(/- id: s_/g) ?? []).length).toBe(2);
	await b.reprocess();
	await expect(paste(page)).toBeVisible();
	await putOnClipboard(page, HTML, TEXT);
	await paste(page).click();
	await expect.poll(() => note(page)).toContain('name: Name');
	const written = await note(page);
	expect(written).toContain('stays');
	expect(written).toContain('merges:');
	expect(written.match(/id: s_/g)).toHaveLength(2);
});
