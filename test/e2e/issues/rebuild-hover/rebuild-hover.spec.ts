import { test, expect } from '../../common/test-base';
import { tableSource } from '../../common/fixtures';

// A write makes Obsidian draw the table anew. Under a pointer that has not moved, the new one must look like the old one
// from its first frame: no hover-only part blinking out, or fading in.
test('a rebuilt table under the pointer shows its hover controls at once', { tag: '@geometry' }, async ({ page, renderBlock }) => {
	const block = await renderBlock(tableSource({ widths: [120, 120], rows: [{ 0: 'a' }, { 0: 'b' }] }));
	const parts = ['.bt-row-selector', '.bt-col-selector', '.bt-edge-add-row', '.bt-edge-add-col', '.bt-ctrl-col', '.bt-view-scroll', '.bt-view-resize-r'];
	const shown = () => page.evaluate(parts => parts.map(sel => {
		const el = document.querySelector(sel);
		if (!el) return `${sel} missing`;
		const c = getComputedStyle(el);
		return `${sel} ${c.visibility} ${c.opacity}`;
	}), parts);
	await page.locator('tbody td').first().hover();
	await expect.poll(shown).toEqual(parts.map(sel => `${sel} visible 1`));

	// Records every state the parts pass through from the write until the new table has settled.
	await page.evaluate(parts => {
		const w = window as unknown as { __seen: Set<string> };
		w.__seen = new Set();
		const t0 = performance.now();
		const tick = () => {
			for (const sel of parts) {
				const el = document.querySelector(`.bt-render-root-shell ${sel}`);
				if (!el) continue;
				const c = getComputedStyle(el);
				w.__seen.add(`${sel} ${c.visibility} ${c.opacity}`);
			}
			if (performance.now() - t0 < 1500) requestAnimationFrame(tick);
		};
		tick();
	}, parts);
	const h = (await page.locator('.bt-view-resize-r').boundingBox())!;
	await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
	await page.mouse.down();
	await page.mouse.move(h.x + h.width / 2 - 20, h.y + h.height / 2, { steps: 4 });
	await page.mouse.up();
	await block.reprocess();
	await page.waitForTimeout(1500);
	const seen = await page.evaluate(() => [...(window as unknown as { __seen: Set<string> }).__seen]);
	expect(seen.sort()).toEqual(parts.map(sel => `${sel} visible 1`).sort());
});

test('a table rebuilt after the pointer has left it shows no hover controls', async ({ page, renderBlock }) => {
	const block = await renderBlock(tableSource({ widths: [120, 120], rows: [{ 0: 'a' }, { 0: 'b' }] }));
	await page.locator('tbody td').first().hover();
	await expect(page.locator('.bt-row-selector')).toBeVisible();
	const h = (await page.locator('.bt-view-resize-r').boundingBox())!;
	await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
	await page.mouse.down();
	await page.mouse.move(h.x + h.width / 2 - 20, h.y + h.height / 2, { steps: 4 });
	await page.mouse.up();
	await page.mouse.move(5, 600);
	await block.reprocess();
	await expect(page.locator('.bt-row-selector')).toBeHidden();
	await expect(page.locator('.bt-ctrl-col')).toHaveCSS('opacity', '0');
});
