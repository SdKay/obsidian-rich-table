import { test, expect } from '../../common/test-base';
import { tableSource } from '../../common/fixtures';

// A reader that does not know a column's type shows what the cells hold; a date column shows a real date or nothing.

test('a column whose type this build does not know shows its cells as text, with no warning', async ({ page, renderFull }) => {
	await renderFull(tableSource({ widths: [0, 0], types: ['no-such-type', 'task-status'], rows: [{ 0: 'maybe', 1: 'todo' }, { 0: 'later', 1: 'nonsense' }] }));
	const cells = page.locator('td.bt-td[data-col="0"]');
	await expect(cells.nth(0)).toHaveText('maybe');
	await expect(cells.nth(1)).toHaveText('later');
	await expect(cells.locator('.bt-choice')).toHaveCount(0);
	await expect(cells.locator('.bt-choice-unknown')).toHaveCount(0);
});

test('a known type still warns about a value it does not list', async ({ page, renderFull }) => {
	await renderFull(tableSource({ widths: [0], types: ['task-status'], rows: [{ 0: 'todo' }, { 0: 'nonsense' }] }));
	const cells = page.locator('td.bt-td[data-col="0"]');
	await expect(cells.nth(0).locator('.bt-choice-unknown')).toHaveCount(0);
	await expect(cells.nth(1).locator('.bt-choice-unknown')).toHaveCount(1);
});

test('a date column shows a date that is written without zeros, and nothing for text that is no date', async ({ page, renderFull }) => {
	await renderFull(tableSource({ widths: [0], types: ['date'], rows: [{ 0: '"2026-8-5"' }, { 0: '"2026-08-05"' }, { 0: 'hello' }, { 0: '"2026-13-45"' }, { 0: '"2026-02-30"' }] }));
	const cells = page.locator('td.bt-td[data-col="0"]');
	const texts = (await cells.allInnerTexts()).map(s => s.trim());
	expect(texts[0]).toBe(texts[1]);
	expect(texts[0]).toMatch(/2026/);
	expect(texts.slice(2)).toEqual(['—', '—', '—']);
});
