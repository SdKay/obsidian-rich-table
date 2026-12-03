import { test, expect } from '../../common/test-base';
import { scrollableTable, tableSource } from '../../common/fixtures';

// Cell editing end-to-end, through the real renderer.
//
// The case worth the most here is the last one. A cell's editor saves on blur —
// but a blur also fires when the editor is REMOVED, which happens on every
// write-back rebuild, and saving then would persist a value the user never
// committed and clobber whatever the rebuild was carrying. The guard is an
// `isConnected` check, and it has to be deferred by a microtask: the browser
// dispatches blur on a focused descendant as an intermediate step of removing it,
// BEFORE isConnected flips, so the same check made synchronously inside the blur
// handler always sees true. That was established empirically, took three rounds
// of diagnostic logging with the user, and had no test — because until the
// harness could run the real renderTable there was no way to write one.
test.describe('cell-edit-lifecycle', () => {
	const SOURCE = scrollableTable({ theme: 'grid' });
	const CELL = '.bt-td[data-row="1"][data-col="0"]';

	const ops = (page: import('@playwright/test').Page) =>
		page.evaluate(() => (window as unknown as { __btOps: { type: string; value?: string }[] }).__btOps);

	/** Single click enters edit in the default mode, after a short delay. */
	const startEditing = async (page: import('@playwright/test').Page) => {
		await page.locator(CELL).first().click();
		await expect.poll(() => page.locator(`${CELL}.bt-editing`).count()).toBe(1);
	};

	test('a single click enters edit mode and focuses the editor', async ({ page, renderFull }) => {
		await renderFull(SOURCE);
		await startEditing(page);
		expect(await page.evaluate(() => {
			const active = document.activeElement as HTMLElement | null;
			return !!active?.closest('.bt-editing') || (active?.classList.contains('bt-editing') ?? false);
		}), 'the editor was created but never focused, so typing would go nowhere').toBe(true);
	});

	test('an editor removed from the DOM does not save what was typed', async ({ page, renderFull }) => {
		await renderFull(SOURCE);
		await startEditing(page);
		await page.keyboard.press('Control+a');
		await page.keyboard.type('never committed');

		// Exactly what a write-back rebuild does to a mid-edit cell: the focused
		// editor is removed, which fires blur. Saving on that blur would persist a
		// value the user never committed.
		await page.evaluate((sel) => {
			document.querySelector(`${sel}.bt-editing`)?.remove();
		}, CELL);
		// A microtask is all the guard needs, but wait longer so a late save would
		// still be caught rather than merely raced.
		await page.waitForTimeout(200);

		expect(JSON.stringify(await ops(page)),
			'removing the editor saved the uncommitted draft — the isConnected guard must be deferred, since blur fires before isConnected flips')
			.not.toContain('never committed');
	});

	// The setting reaches the table through the block, which reads it when a click happens, not when it is drawn. With it
	// on, Ctrl+click on a cell opens the style panel; with it off that gesture is the double click's and Ctrl+click is not.
	test('the single-click-edit setting, as the block reads it, decides what Ctrl+click on a cell does', async ({ page, renderBlock }) => {
		await renderBlock(tableSource({ widths: [80, 80], rows: [{ 0: 'a1', 1: 'b1' }] }), { settings: { singleClickEdit: true } });
		await page.locator('[data-row="1"][data-col="0"]').click({ modifiers: ['Control'] });
		await expect(page.locator('.bt-cp-item').first()).toBeVisible();
	});

	test('with the single-click-edit setting off, Ctrl+click on a cell does not open the style panel', async ({ page, renderBlock }) => {
		await renderBlock(tableSource({ widths: [80, 80], rows: [{ 0: 'a1', 1: 'b1' }] }), { settings: { singleClickEdit: false } });
		await page.locator('[data-row="1"][data-col="0"]').click({ modifiers: ['Control'] });
		await page.waitForTimeout(400); // the classic delay is 200 ms; a panel would have opened by now
		await expect(page.locator('.bt-cp-item')).toHaveCount(0);
	});

	test('a genuine blur still saves', async ({ page, renderFull }) => {
		// The mirror of the case above: the guard must reject only removal-driven
		// blurs, not real ones. Without this, "never save on blur" would pass the
		// test above while silently losing every click-away edit.
		await renderFull(SOURCE);
		await startEditing(page);
		await page.keyboard.press('Control+a');
		await page.keyboard.type('click away');
		await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
		await expect.poll(async () => JSON.stringify(await ops(page))).toContain('click away');
	});
	// Link completion is the host's: with it, a typed `[` is answered with its closing bracket.
	test('the editor of a text cell offers the host\'s link completion', async ({ page, renderFull }) => {
		await renderFull(SOURCE);
		await startEditing(page);
		await page.keyboard.press('Control+a');
		await page.keyboard.type('[');
		expect(await page.locator(`${CELL} .bt-cell-editor`).textContent()).toBe('[]');
	});

	// The note editor can't be built in the harness (no embedRegistry), which is
	// exactly the "Obsidian changed its internals" case: the built-in editor must
	// take over, with the column width untouched by the failed attempt.
	test('with the note editor enabled but unavailable, the built-in editor takes over', { tag: '@geometry' }, async ({ page, renderFull }) => {
		await renderFull(SOURCE);
		const before = await page.evaluate(() => document.querySelector<HTMLElement>('col[data-col="0"]')?.style.width);
		await page.evaluate(() => window.RichTableReal.setNativeEditorEnabled(true));
		await startEditing(page);
		expect(await page.locator(`${CELL} .bt-cell-editor[contenteditable="true"]`).count()).toBe(1);
		expect(await page.locator(`${CELL} .bt-native-editor`).count()).toBe(0);
		expect(await page.evaluate(() => document.querySelector<HTMLElement>('col[data-col="0"]')?.style.width)).toBe(before);
	});
});
