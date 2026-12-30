import { test, expect } from '../common/test-base';
import type { Page } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// A Host owes the renderer four things (a menu, a notice, Markdown, an icon). Everything else on it is optional, and a
// host that gives none of it must still be able to edit: what needs the missing member is not offered, and nothing throws.
// Every other test runs with the shim host, which gives all of them, so this is the only place that proves it.
const here = path.dirname(fileURLToPath(import.meta.url));
const SHELL = path.join(here, '../common/shell.html');
const POLYFILL = path.join(here, '../common/obsidian-dom-polyfill.js');
const BUNDLE = path.join(here, '../common/real-bundle.generated.js');

const SOURCE = ['---', 'version: 2', 'columns:', '  - { id: c_a, name: Item }', '  - { id: c_b, name: Qty, type: number }', 'rows:',
	...Array.from({ length: 10 }, (_, i) => `  - { id: r_${i}, cells: { c_a: item${i}, c_b: ${i} } }`), '---', ''].join('\n');

async function draw(page: Page, withOptional: boolean) {
		await page.addInitScript({ path: POLYFILL });
		await page.goto(`file://${SHELL}`);
		await page.addScriptTag({ path: BUNDLE });
		const errors: string[] = [];
		page.on('pageerror', e => errors.push(e.message.split('\n')[0]!));
		(page as unknown as { __errors: string[] }).__errors = errors;
		await page.evaluate(async ({ source, withOptional }) => {
			const R = window.RichTableReal as unknown as Record<string, (...a: unknown[]) => unknown> & { ChoiceRegistry: new (x: unknown[]) => unknown; ShimComponent: new () => { load(): void } };
			const parsed = R.parseSource(source) as { sheets?: unknown[] };
			const model = parsed;
			const full = R.shimHost() as Record<string, unknown>;
			// Exactly the four members a Host owes, taken from the full one so the menu and the Markdown are real.
			const host = withOptional ? full : { menu: full.menu, notify: full.notify, renderMarkdown: full.renderMarkdown, icon: full.icon };
			const ops: unknown[] = [];
			(window as unknown as { __ops: unknown[]; __host: unknown }).__ops = ops;
			(window as unknown as { __host: unknown }).__host = host;
			const component = new R.ShimComponent(); component.load();
			const root = document.getElementById('root')!; root.replaceChildren();
			const edits = { can: () => true, canAny: () => true, run: (op: unknown) => { ops.push(op); } };
			await (R.renderTable as unknown as (...a: unknown[]) => Promise<void>)(model, () => new R.ChoiceRegistry([]), root, host, R.shimScope(component), 'test.md', { edits, cacheKey: 'optional-members' });
		}, { source: SOURCE, withOptional });
}

test.describe('a Host with only what it owes', () => {
	test.beforeEach(async ({ page }) => { await draw(page, false); });

	test('the table is drawn and the host really has none of the optional members', async ({ page }) => {
		expect(await page.locator('tbody tr').count()).toBe(10);
		const keys = await page.evaluate(() => Object.keys((window as unknown as { __host: object }).__host).sort());
		expect(keys).toEqual(['icon', 'menu', 'notify', 'renderMarkdown']);
	});

	test('a text cell is edited with the built-in editor: no host editor, no link completions, and the value is written', async ({ page }) => {
		// Onto the table first: hovering shows the strips and moves every row, so measure after it has settled.
		await page.locator('tbody tr').nth(1).locator('td').nth(0).hover();
		await page.waitForTimeout(600);
		await page.locator('tbody tr').nth(1).locator('td').nth(0).click();
		await page.waitForTimeout(500); // a single click waits to tell itself from a double one
		expect(await page.locator('.bt-editing').count(), 'an editor opened').toBeGreaterThan(0);
		await page.keyboard.type('x');
		await page.keyboard.press('Enter');
		await page.waitForTimeout(300);
		const ops = await page.evaluate(() => (window as unknown as { __ops: Array<{ type: string }> }).__ops.map(o => o.type));
		expect(ops, 'the edit was handed to the host as an operation').toContain('set-cell-content');
		expect((page as unknown as { __errors: string[] }).__errors).toEqual([]);
	});

	test('a selected row offers no fill, and still offers what does not need the host', async ({ page }) => {
		const panel = await selectionPanelText(page);
		expect(panel, 'a panel opened for the row, with what does not need the host').toMatch(/Delete row/);
		expect(panel).not.toMatch(/Auto-fill/);
		expect((page as unknown as { __errors: string[] }).__errors).toEqual([]);
	});
});

test.describe('the same selection with a Host that gives everything', () => {
	test.beforeEach(async ({ page }) => { await draw(page, true); });
	test('offers the fill, so the test above can see it when it is there', async ({ page }) => {
		expect(await selectionPanelText(page)).toMatch(/Auto-fill/);
	});
});

/** Clicks a row in the selector strip beside the table, as a user does, and reads the panel that opens. */
async function selectionPanelText(page: Page): Promise<string> {
	await page.locator('tbody tr').nth(2).locator('td').nth(0).hover();
	await page.waitForTimeout(700);
	const track = (await page.locator('.bt-row-selector > .bt-sel-track').boundingBox())!;
	const row = (await page.locator('tbody tr').nth(2).boundingBox())!;
	await page.mouse.move(track.x + track.width / 2, row.y + row.height / 2);
	await page.waitForTimeout(300);
	await page.mouse.down();
	await page.mouse.up();
	await page.waitForTimeout(600);
	return (await page.locator('.bt-cell-panel').allInnerTexts()).join(' | ');
}
