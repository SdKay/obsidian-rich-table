import { test, expect } from '../../common/test-base';
import { tableSource } from '../../common/fixtures';

// A panel taller than the room it has keeps its Apply button in view: the entries scroll, the style section does not.
const SOURCE = tableSource({ widths: [80, 80, 80], rows: [{ 0: 'a', 1: 'b', 2: 'c' }, { 0: 'd', 1: 'e', 2: 'f' }] });

test.describe('a panel taller than the window', () => {
	test('stays inside the window with its Apply button visible and the anchor uncovered', { tag: '@geometry' }, async ({ page, renderFull }) => {
		await page.setViewportSize({ width: 900, height: 420 });
		await renderFull(SOURCE);
		await page.locator('table.bt-table').hover();
		const strip = page.locator('.bt-col-selector .bt-sel-cell').nth(1);
		await expect(strip).toBeVisible();
		const anchor = (await strip.boundingBox())!;
		await strip.click();

		const panel = page.locator('.bt-cell-panel');
		await expect(panel).toHaveCount(1);
		const box = (await panel.boundingBox())!;
		const vh = page.viewportSize()!.height;
		expect(box.y).toBeGreaterThanOrEqual(0);
		expect(box.y + box.height).toBeLessThanOrEqual(vh);

		// The panel is shorter than its content, so it must scroll, and Apply must not scroll away with the entries.
		const scrolls = await panel.locator('.bt-cp-scroll').evaluate(e => e.scrollHeight > e.clientHeight);
		expect(scrolls).toBe(true);
		const apply = (await panel.locator('.bt-sp-apply').boundingBox())!;
		expect(apply.y + apply.height).toBeLessThanOrEqual(box.y + box.height);
		expect(apply.y).toBeGreaterThanOrEqual(box.y);
		await expect(panel.locator('.bt-sp-apply')).toBeInViewport({ ratio: 1 });

		// It never covers the strip it came from.
		const overlaps = anchor.x < box.x + box.width && anchor.x + anchor.width > box.x
			&& anchor.y < box.y + box.height && anchor.y + anchor.height > box.y;
		expect(overlaps).toBe(false);
	});
});
