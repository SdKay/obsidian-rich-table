import type { Page } from '@playwright/test';
import { test, expect } from '../../common/test-base';

// Typing `[` in a cell's editor pairs it to `[]`, and a second `[` inside gives `[[]` and opens the link suggestions.
// An input method sends a bracket as composition text, in more than one `beforeinput`; the editor must not pair those.

const SOURCE = ['---', 'version: 2', 'columns:', '  - { id: c_0, name: A, width: 160 }', 'rows:', '  - { id: r_0, cells: { c_0: "" } }', '---', ''].join('\n');

const editorText = (page: Page) => page.evaluate(() => document.querySelector('.bt-cell-editor')?.textContent ?? null);

const withConfig = (page: Page, config: Record<string, unknown>) => page.addInitScript(c => { (window as unknown as { __btVaultConfig: unknown }).__btVaultConfig = c; }, config);

/** What an input method does for one key: `beforeinput` events that carry the bracket, as the flags say they are composition. */
const compose = (page: Page, init: { inputType: string; isComposing: boolean }, times: number) => page.evaluate(([init, n]) => {
	const editor = document.querySelector<HTMLElement>('.bt-cell-editor')!;
	const cancelled: boolean[] = [];
	for (let i = 0; i < n; i++) cancelled.push(!editor.dispatchEvent(new InputEvent('beforeinput', { data: '[', ...init, bubbles: true, cancelable: true })));
	return cancelled;
}, [init, times] as const);

test('a bracket typed with the keyboard is paired, and a second one gives the link brackets', async ({ page, renderBlock }) => {
	await renderBlock(SOURCE);
	await page.locator('.bt-table tbody td').first().click();
	await expect(page.locator('.bt-cell-editor')).toBeFocused();
	await page.keyboard.type('[');
	expect(await editorText(page)).toBe('[]');
	await page.keyboard.type('[');
	expect(await editorText(page)).toBe('[[]');
});

for (const [name, init] of [
	['both flags', { inputType: 'insertCompositionText', isComposing: true }],
	['only the input type', { inputType: 'insertCompositionText', isComposing: false }],
	['only the composing flag', { inputType: 'insertText', isComposing: true }],
] as const) {
	test(`a bracket sent as composition text (${name}) is left to the input method, however many times it is sent`, async ({ page, renderBlock }) => {
		await renderBlock(SOURCE);
		await page.locator('.bt-table tbody td').first().click();
		await expect(page.locator('.bt-cell-editor')).toBeFocused();
		expect(await compose(page, init, 3), 'no beforeinput of a composition is cancelled').toEqual([false, false, false]);
		expect(await editorText(page)).toBe('');
	});
}

test.describe('the pairing follows the vault\'s "auto pair brackets" option', () => {
	const typeInCell = async (page: Page, renderBlock: (s: string) => Promise<unknown>, keys: string) => {
		await renderBlock(SOURCE);
		await page.locator('.bt-table tbody td').first().click();
		await expect(page.locator('.bt-cell-editor')).toBeFocused();
		await page.keyboard.type(keys);
		return editorText(page);
	};
	test('off: a bracket is typed as it is, one or two of them', async ({ page, renderBlock }) => {
		await withConfig(page, { autoPairBrackets: false });
		expect(await typeInCell(page, renderBlock, '[')).toBe('[');
	});
	test('off: two brackets are two brackets, which still start a link', async ({ page, renderBlock }) => {
		await withConfig(page, { autoPairBrackets: false });
		expect(await typeInCell(page, renderBlock, '[[')).toBe('[[');
	});
	test('off: text typed after a bracket is not followed by a closing one', async ({ page, renderBlock }) => {
		await withConfig(page, { autoPairBrackets: false });
		expect(await typeInCell(page, renderBlock, '[a')).toBe('[a');
	});
	test('on: text typed after a bracket sits inside the pair, and typing the closing one steps over it', async ({ page, renderBlock }) => {
		await withConfig(page, { autoPairBrackets: true });
		expect(await typeInCell(page, renderBlock, '[a')).toBe('[a]');
		await page.keyboard.type(']');
		expect(await editorText(page), 'the typed bracket steps over the one that was added').toBe('[a]');
	});
	test('on, or not known: a bracket is paired', async ({ page, renderBlock }) => {
		await withConfig(page, { autoPairBrackets: true });
		expect(await typeInCell(page, renderBlock, '[')).toBe('[]');
	});
	test('an option the host cannot read leaves the pairing as it was', async ({ page, renderBlock }) => {
		expect(await typeInCell(page, renderBlock, '[')).toBe('[]');
	});
});

// What choosing a suggestion does to the text around it. The popup is Obsidian's; the harness stands in for it with a hook
// that picks a suggestion on the suggest an editor has.
test.describe('choosing a link suggestion in a cell', () => {
	const choose = (page: Page, linkText: string) => page.evaluate(text => {
		const editor = document.querySelector('.bt-cell-editor')!;
		const suggest = (window as unknown as { __btSuggests: Map<Element, { chooseSuggestion(item: unknown): void }> }).__btSuggests.get(editor)!;
		suggest.chooseSuggestion({ type: 'file', file: { path: `${text}.md` }, linkText: text });
	}, linkText);
	const open = async (page: Page, renderBlock: (s: string) => Promise<unknown>) => {
		await renderBlock(SOURCE);
		await page.locator('.bt-table tbody td').first().click();
		await expect(page.locator('.bt-cell-editor')).toBeFocused();
	};
	const caret = (page: Page) => page.evaluate(() => {
		const editor = document.querySelector('.bt-cell-editor')!;
		const sel = window.getSelection()!;
		const range = document.createRange();
		range.selectNodeContents(editor);
		range.setEnd(sel.anchorNode!, sel.anchorOffset);
		return range.toString().length;
	});

	test('two brackets then a chosen file give the whole link, and no bracket is left over', async ({ page, renderBlock }) => {
		await open(page, renderBlock);
		await page.keyboard.type('[[');
		expect(await editorText(page)).toBe('[[]');
		await page.keyboard.type('No');
		await choose(page, 'Note');
		expect(await editorText(page)).toBe('[[Note]]');
		expect(await caret(page), 'the caret is after the link').toBe('[[Note]]'.length);
	});
	test('the text before the link and the text after it stay', async ({ page, renderBlock }) => {
		await open(page, renderBlock);
		await page.keyboard.type('see ');
		await page.keyboard.type('[[');
		await page.keyboard.type('N');
		await choose(page, 'Note');
		await page.keyboard.type(' ok');
		expect(await editorText(page)).toBe('see [[Note]] ok');
	});
	test('an alias already typed is kept', async ({ page, renderBlock }) => {
		await open(page, renderBlock);
		await page.keyboard.type('[[');
		await page.keyboard.type('No|shown');
		await choose(page, 'Note');
		expect(await editorText(page)).toBe('[[Note|shown]]');
	});
	test('both closing brackets that are already there are taken, so choosing inside a typed link leaves it whole', async ({ page, renderBlock }) => {
		await withConfig(page, { autoPairBrackets: false });
		await open(page, renderBlock);
		await page.keyboard.type('[[x]]');
		await page.keyboard.press('ArrowLeft');
		await page.keyboard.press('ArrowLeft');
		await choose(page, 'Note');
		expect(await editorText(page)).toBe('[[Note]]');
		expect(await caret(page)).toBe('[[Note]]'.length);
	});
	test('with the vault\'s pairing off, the closing brackets are not there to be taken, and the link is still whole', async ({ page, renderBlock }) => {
		await withConfig(page, { autoPairBrackets: false });
		await open(page, renderBlock);
		await page.keyboard.type('[[No');
		expect(await editorText(page)).toBe('[[No');
		await choose(page, 'Note');
		expect(await editorText(page)).toBe('[[Note]]');
	});
});
