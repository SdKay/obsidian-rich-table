import { test, expect } from '../../common/test-base';

const SOURCE = `---
version: 2
viewWidth: 120
columns:
  - { id: c_0, name: A, width: 100 }
  - { id: c_1, name: B, width: 100 }
rows:
  - { id: r_0, cells: { c_0: a, c_1: b } }
---
`;

test('the row adder stays inside the view while the table scrolls sideways', { tag: '@geometry' }, async ({ page, renderFull }) => {
	await renderFull(SOURCE);
	const wrapper = page.locator('.bt-table-wrapper');
	await wrapper.hover();
	const adder = page.locator('.bt-edge-add-row');
	await expect(adder).toBeVisible();
	for (const x of [0, 30, 10000]) {
		await wrapper.evaluate((el, x) => { el.scrollLeft = x; }, x);
		const view = (await wrapper.boundingBox())!;
		const box = (await adder.boundingBox())!;
		expect(box.x, `scrollLeft ${x}`).toBeGreaterThanOrEqual(view.x - 0.5);
		expect(box.x + box.width, `scrollLeft ${x}`).toBeLessThanOrEqual(view.x + view.width + 0.5);
		expect(box.width).toBeGreaterThan(0);
	}
});
