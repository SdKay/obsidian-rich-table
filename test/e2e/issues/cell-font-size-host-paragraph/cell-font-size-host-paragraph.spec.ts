import { test, expect } from '../../common/test-base';

// A cell's font size must reach the paragraph its content is drawn in. A host page often sets a size on its own
// paragraphs (a blog's `.md-text p`, a theme's `.markdown-rendered p`); that rule must not win inside a cell.
const SRC = ['---', 'version: 2', 'columns:', '  - { id: c_0, name: A, width: 200 }', 'rows:',
	'  - { id: r_0, cells: { c_0: "big" } }',
	'  - { id: r_1, cells: { c_0: "plain" } }',
	'styles:', '  - { target: "r_0.c_0", size: 33 }', '---', ''].join('\n');

const sizes = (page: import('@playwright/test').Page) => page.evaluate(() =>
	[...document.querySelectorAll('tbody td')].map(td => ({ cell: getComputedStyle(td).fontSize, p: getComputedStyle(td.querySelector('p')!).fontSize })));

test('a cell\'s font size reaches its paragraph even when the host sizes its own paragraphs', { tag: '@geometry' }, async ({ page, renderFull }) => {
	await renderFull(SRC);
	await page.evaluate(() => document.getElementById('root')?.classList.add('md-text', 'markdown-rendered'));
	await page.addStyleTag({ content: '.md-text p, .markdown-rendered p, .markdown-rendered table td p { font-size: 16px; }' });
	const [big, plain] = await sizes(page);
	expect(big!.cell).toBe('33px');
	expect(big!.p, 'the paragraph follows the cell, not the host rule').toBe('33px');
	expect(plain!.p, 'a cell with no size of its own keeps the size it inherits').toBe(plain!.cell);
});
