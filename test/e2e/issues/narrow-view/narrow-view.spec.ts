import { test, expect } from '../../common/test-base';
import type { Page } from '@playwright/test';

const source = (viewWidth: number) => `---
version: 2
viewWidth: ${viewWidth}
columns:
  - { id: c_0, name: A, width: 150 }
  - { id: c_1, name: B, width: 150 }
  - { id: c_2, name: C, width: 150 }
rows:
  - { id: r_0, cells: { c_0: a } }
---
`;

const frameWidth = (page: Page) => page.locator('.bt-outer-frame').evaluate(el => el.getBoundingClientRect().width);
const rightHandle = async (page: Page) => {
	const h = (await page.locator('.bt-view-resize-r').boundingBox())!;
	return { x: h.x + h.width / 2, y: h.y + h.height / 2 };
};
const viewOps = (page: Page) => page.evaluate(() => (window.__btOps as { type: string; width?: number }[]).filter(o => o.type === 'set-view-width' || o.type === 'set-view-height'));

test('a narrow view puts away the zoom slider and then the totals, keeping the zoom buttons and the scrollbar', { tag: '@geometry' }, async ({ page, renderFull }) => {
	await renderFull(source(520));
	await expect(page.locator('.bt-status-zoom-slider')).toBeVisible();
	await expect(page.locator('.bt-status-stats')).toBeVisible();

	await renderFull(source(80));
	await expect(page.locator('.bt-status-zoom-slider')).toBeHidden();
	await expect(page.locator('.bt-status-stats')).toBeHidden();
	await expect(page.locator('.bt-status-zoom-btn')).toHaveCount(2);
	await expect(page.locator('.bt-status-zoom-btn').first()).toBeVisible();
	await expect(page.locator('.bt-status-scroll-track')).toBeVisible();
	expect(await frameWidth(page)).toBeLessThan(200);
	const bar = (await page.locator('.bt-status-bar').boundingBox())!;
	const track = (await page.locator('.bt-status-scroll-track').boundingBox())!;
	expect(track.x + track.width).toBeLessThanOrEqual(bar.x + bar.width);
	expect(track.width).toBeGreaterThanOrEqual(40);
});

test('dragging the view edge narrower is followed from the first step, down to the narrowest, which is what is saved', { tag: '@geometry' }, async ({ page, renderFull }) => {
	await renderFull(source(360));
	const start = await frameWidth(page);
	const { x, y } = await rightHandle(page);
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x - 10, y);
	await expect.poll(() => frameWidth(page)).toBeLessThan(start - 15);
	await page.mouse.move(x - 400, y, { steps: 20 });
	const narrowest = await frameWidth(page);
	await page.mouse.move(x - 500, y, { steps: 5 });
	expect(await frameWidth(page)).toBe(narrowest);
	await page.mouse.up();
	const [op] = await viewOps(page);
	const view = await page.locator('.bt-table-wrapper').evaluate(el => el.getBoundingClientRect().width);
	expect(Math.abs(op!.width! - view)).toBeLessThanOrEqual(1);
});

test('a viewWidth narrower than the narrowest view is dragged from what is seen', { tag: '@geometry' }, async ({ page, renderFull }) => {
	await renderFull(source(80));
	const start = await frameWidth(page);
	const { x, y } = await rightHandle(page);
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + 10, y);
	await expect.poll(() => frameWidth(page)).toBeGreaterThan(start + 15);
	await page.mouse.up();
});

test('a press on a resize handle that does not move writes nothing', async ({ page, renderFull }) => {
	await renderFull(source(80));
	for (const handle of ['.bt-view-resize-r', '.bt-view-resize-b', '.bt-view-resize-br']) {
		const h = (await page.locator(handle).boundingBox())!;
		await page.mouse.click(h.x + h.width / 2, h.y + h.height / 2);
	}
	expect(await viewOps(page)).toEqual([]);
});

test('a small table with no viewWidth keeps the whole status bar, and a drag starts from the frame that is seen', { tag: '@geometry' }, async ({ page, renderFull }) => {
	await renderFull(`---
version: 2
columns:
  - { id: c_0, name: A }
rows:
  - { id: r_0, cells: { c_0: a } }
---
`);
	await expect(page.locator('.bt-status-zoom-slider')).toBeVisible();
	await expect(page.locator('.bt-status-stats')).toBeVisible();
	const start = await frameWidth(page);
	const { x, y } = await rightHandle(page);
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x - 10, y);
	await expect.poll(() => frameWidth(page)).toBeLessThan(start - 15);
	expect(await frameWidth(page)).toBeGreaterThan(start - 25);
	await page.mouse.up();
});

// The scrollbar is hidden when nothing scrolls, so its room must not hold the view open: that is a blank at the left of the bar.
for (const [name, extra] of [['with no viewWidth', ''], ['with a viewWidth', 'viewWidth: 130\n']] as const) {
	test(`a small table ${name} leaves no blank in the status bar`, { tag: '@geometry' }, async ({ page, renderFull }) => {
		await renderFull(`---
version: 2
${extra}columns:
  - { id: c_0, name: A, width: 30 }
rows:
  - { id: r_0, cells: { c_0: a } }
---
`);
		await expect(page.locator('.bt-status-scroll')).toBeHidden();
		await expect.poll(() => page.locator('.bt-status-tabs').evaluate(el => el.getBoundingClientRect().width)).toBeLessThanOrEqual(2);
	});
}

test('dragging a small table narrower never widens the view', { tag: '@geometry' }, async ({ page, renderFull }) => {
	await renderFull(`---
version: 2
columns:
  - { id: c_0, name: A, width: 60 }
rows:
  - { id: r_0, cells: { c_0: a } }
---
`);
	const { x, y } = await rightHandle(page);
	await page.mouse.move(x, y);
	await page.mouse.down();
	let last = await frameWidth(page);
	for (let dx = 10; dx <= 200; dx += 10) {
		await page.mouse.move(x - dx, y);
		const now = await frameWidth(page);
		expect(now, `dragged ${dx}px`).toBeLessThanOrEqual(last + 0.5);
		last = now;
	}
	await page.mouse.up();
});

test('the status bar keeps the same space at both ends, and the corner handle stays off the text', { tag: '@geometry' }, async ({ page, renderFull }) => {
	await renderFull(source(520).replace('viewWidth: 520\n', '').replace(/width: 150/g, 'width: 40'));
	const ends = await page.evaluate(() => {
		const bar = document.querySelector('.bt-status-bar')!.getBoundingClientRect();
		const text = (sel: string) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(sel)!); return r.getBoundingClientRect(); };
		const corner = document.querySelector('.bt-view-resize-br')!.getBoundingClientRect();
		const value = text('.bt-status-zoom-value');
		return { left: text('.bt-status-stats').left - bar.left, right: bar.right - value.right, overlap: value.right - corner.left > 0.5 && value.bottom - corner.top > 0.5 };
	});
	expect(Math.abs(ends.left - ends.right)).toBeLessThanOrEqual(1.5);
	expect(ends.overlap).toBe(false);
});
