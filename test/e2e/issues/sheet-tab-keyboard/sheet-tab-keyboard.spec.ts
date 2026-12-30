import { test, expect } from '../../common/test-base';

// The keyboard use of the sheet tabs in a block that can be written back to: a switch is written as the note's
// active sheet, and focus is still on the tab after the rebuild that follows.

const book = (extra = '') => [
	'---', 'version: 3', 'active_sheet: s_1', ...(extra ? [extra] : []), 'sheets:',
	'  - id: s_1', '    name: One', '    columns:', '      - { id: c_0, name: A, width: 80 }', '    rows:', '      - { id: r_0, cells: { c_0: x } }',
	'  - id: s_2', '    name: Two', '    columns:', '      - { id: c_0, name: A, width: 80 }', '    rows:', '      - { id: r_0, cells: { c_0: y } }',
	'  - id: s_3', '    name: Three', '    columns:', '      - { id: c_0, name: A, width: 80 }', '    rows:', '      - { id: r_0, cells: { c_0: z } }',
	'---', '',
].join('\n');

const activeIn = (text: string) => /active_sheet:\s*(\S+)/.exec(text)?.[1];

test('an arrow on the selected tab writes the next sheet as active and focus stays on its tab', async ({ page, renderBlock }) => {
	const block = await renderBlock(book());
	await page.locator('.bt-sheet-tab-active').focus();
	await page.keyboard.press('ArrowRight');
	await expect.poll(async () => activeIn(await block.noteText())).toBe('s_2');
	await block.reprocess();
	await expect(page.locator('.bt-sheet-tab-active')).toHaveText('Two');
	await expect(page.locator('.bt-sheet-tab-active')).toBeFocused();
	await page.keyboard.press('End');
	await expect.poll(async () => activeIn(await block.noteText())).toBe('s_3');
	await block.reprocess();
	await expect(page.locator('.bt-sheet-tab-active')).toHaveText('Three');
	await expect(page.locator('.bt-sheet-tab-active')).toBeFocused();
});

test('a locked block still switches sheets from the keyboard, since a switch is not an edit', async ({ page, renderBlock }) => {
	const block = await renderBlock(book('locked: true'));
	await page.locator('.bt-sheet-tab-active').focus();
	await page.keyboard.press('ArrowRight');
	await expect.poll(async () => activeIn(await block.noteText())).toBe('s_2');
	await block.reprocess();
	await expect(page.locator('.bt-sheet-tab-active')).toHaveText('Two');
	await expect(page.locator('.bt-sheet-tab-active')).toBeFocused();
});

test('the arrows typed in the rename box move its caret and do not switch the sheet', async ({ page, renderBlock }) => {
	const block = await renderBlock(book());
	// A click on the selected tab, left alone, starts renaming it.
	await page.locator('.bt-sheet-tab-active').click();
	const input = page.locator('.bt-sheet-tab-input');
	await expect(input).toBeVisible();
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('End');
	await page.keyboard.press('Home');
	expect(activeIn(await block.noteText())).toBe('s_1');
	await expect(input).toBeVisible();
	await expect(input).toBeFocused();
});

test('an arrow with Ctrl, Alt or Meta is left to the browser and the page', async ({ page, renderBlock }) => {
	const block = await renderBlock(book());
	await page.locator('.bt-sheet-tab-active').focus();
	const taken = await page.evaluate(() => {
		const tab = document.querySelector('.bt-sheet-tab-active')!;
		return (['ctrlKey', 'altKey', 'metaKey'] as const).map(mod => !tab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', [mod]: true, bubbles: true, cancelable: true })));
	});
	expect(taken).toEqual([false, false, false]);
	expect(activeIn(await block.noteText())).toBe('s_1');
});

test('focus is given back to the tab once: a later rebuild leaves it where the user has put it', async ({ page, renderBlock }) => {
	const block = await renderBlock(book());
	await page.locator('.bt-sheet-tab-active').focus();
	await page.keyboard.press('ArrowRight');
	await expect.poll(async () => activeIn(await block.noteText())).toBe('s_2');
	await block.reprocess();
	await expect(page.locator('.bt-sheet-tab-active')).toBeFocused();
	await page.locator('.bt-table tbody td').first().click();
	await expect(page.locator('.bt-sheet-tab-active')).not.toBeFocused();
	await block.reprocess();
	await expect(page.locator('.bt-sheet-tab-active')).not.toBeFocused();
});

test('after a click on another tab the arrows work at once, with no second click', async ({ page, renderBlock }) => {
	const block = await renderBlock(book());
	await page.locator('.bt-sheet-tab', { hasText: 'Two' }).click();
	await expect.poll(async () => activeIn(await block.noteText())).toBe('s_2');
	await block.reprocess();
	await expect(page.locator('.bt-sheet-tab-active')).toHaveText('Two');
	await expect(page.locator('.bt-sheet-tab-active')).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await expect.poll(async () => activeIn(await block.noteText())).toBe('s_3');
	await block.reprocess();
	await expect(page.locator('.bt-sheet-tab-active')).toHaveText('Three');
	await expect(page.locator('.bt-sheet-tab-active')).toBeFocused();
});

test('a Ctrl+click that switches and starts a rename leaves the rename box focused, not the tab', async ({ page, renderBlock }) => {
	const block = await renderBlock(book());
	await page.locator('.bt-sheet-tab', { hasText: 'Two' }).click({ modifiers: ['Control'] });
	await expect.poll(async () => activeIn(await block.noteText())).toBe('s_2');
	await block.reprocess();
	await expect(page.locator('.bt-sheet-tab-input')).toBeVisible();
	await expect(page.locator('.bt-sheet-tab-input')).toBeFocused();
});

test('the copy that stands in for a rebuilt table cannot be typed into, in a rename box as in a cell', async ({ page, renderBlock }) => {
	// The copy is a clone with no event bindings; a box left writable in it would take the keys of a user who types while the
	// table is drawn again, and they would be lost.
	await renderBlock(book());
	await page.locator('.bt-sheet-tab-active').click();
	await expect(page.locator('.bt-sheet-tab-input')).toBeVisible();
	const writable = await page.evaluate(() => {
		const w = window as unknown as { __btBlock: { unload(): void; handleStructuralOp(op: unknown): void }; __btMount: () => void };
		w.__btBlock.handleStructuralOp({ type: 'set-theme', theme: 'academic' });
		const host = document.getElementById('root') as HTMLElement;
		w.__btBlock.unload();
		host.replaceChildren();
		w.__btMount();
		// Read in the same turn: only the copy is on screen, the real table is frames away.
		const boxes = Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'));
		return { boxes: boxes.length, writable: boxes.filter(b => !b.readOnly).length };
	});
	expect(writable.boxes, 'the rename box is in the copy, or the check proves nothing').toBeGreaterThan(0);
	expect(writable.writable).toBe(0);
});
