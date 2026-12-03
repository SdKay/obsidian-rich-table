import { test, expect } from '../../common/test-base';
import { tableSource } from '../../common/fixtures';

// Editing a table rewrites the note, and Obsidian responds by tearing the table's
// DOM down and running the code-block processor again over a blank container. That
// rebuild takes a couple of hundred milliseconds — one markdown render per cell —
// and everything that went wrong in this feature went wrong inside that window:
// the table flickered, the page scrolled away from it because the empty container
// had no height, and an edit in progress somewhere else was lost.
//
// None of it was reachable by a test, because reproducing it needs the processor to
// run twice over the same table with a real write in between. That's what these
// tests do.
test.describe('write-back-rebuild', () => {
	const SOURCE = tableSource({
		widths: [80, 80],
		rows: [{ 0: 'one', 1: 'x' }, { 0: 'two', 1: 'y' }, { 0: 'three', 1: 'z' }],
	});

	test('editing a cell rewrites the note in place', async ({ page, renderBlock }) => {
		const block = await renderBlock(SOURCE);
		const before = await block.noteText();
		expect(before, 'the surrounding note must be present, or the line splice below proves nothing').toContain('# note');

		await page.locator('.bt-td[data-row="1"][data-col="0"]').first().click();
		await expect.poll(() => page.locator('.bt-editing').count()).toBe(1);
		await page.keyboard.press('Control+a');
		await page.keyboard.type('edited');
		await page.keyboard.press('Enter');

		await expect.poll(() => block.noteText()).toContain('edited');
		const after = await block.noteText();
		// Only the block's contents may change — everything around it is someone
		// else's note, and the write is a line splice into it.
		expect(after.startsWith('# note\n\n```rich-table\n'), `note prologue was disturbed:\n${after.slice(0, 60)}`).toBe(true);
		expect(after.trimEnd().endsWith('```')).toBe(true);
		expect(after).not.toContain('one'); // the old value is gone, not duplicated
	});

	test('the table never goes blank across the rebuild', { tag: '@geometry' }, async ({ page, renderBlock }) => {
		const block = await renderBlock(SOURCE);

		// The placeholder that covers the rebuild is a snapshot the OUTGOING instance
		// takes when it writes — so it only exists for a rebuild that follows a write,
		// which is the only kind Obsidian performs here. Committing an edit first is
		// therefore part of the setup, not incidental.
		await page.locator('.bt-td[data-row="1"][data-col="1"]').first().click();
		await expect.poll(() => page.locator('.bt-editing').count()).toBe(1);
		await page.keyboard.press('Control+a');
		await page.keyboard.type('written');
		await page.keyboard.press('Enter');
		await expect.poll(() => block.noteText()).toContain('written');

		// Measured at the instant the rebuild begins, before the async render can have
		// filled anything in. An empty container here is what collapses the document's
		// height and scrolls the table out of view.
		const heightDuring = await page.evaluate(() => {
			const w = window as unknown as { __btBlock: { unload(): void }; __btMount: () => void };
			const host = document.getElementById('root') as HTMLElement;
			w.__btBlock.unload();
			host.replaceChildren();
			w.__btMount();
			return host.getBoundingClientRect().height;
		});
		expect(heightDuring,
			'the container was empty at the instant the rebuild began — this is what collapses the document height and scrolls the table out of view')
			.toBeGreaterThan(0);

		// And it ends up with a real table again, not just the placeholder.
		await expect.poll(() => page.locator('.bt-table .bt-td').count()).toBeGreaterThan(0);
	});

	test('the placeholder is inert — it cannot be typed into', async ({ page, renderBlock }) => {
		// The placeholder is a copy of the previous DOM, so it carries no event
		// wiring at all. If it kept an editable region, a user typing during the
		// rebuild would watch their keystrokes disappear — worse than a blank moment.
		//
		// The setup has to leave a cell mid-edit AT THE MOMENT OF THE WRITE, since
		// that's when the snapshot is taken; an earlier version of this test closed
		// the editor first, so there was no editable region in the snapshot to
		// neutralise and the assertion held no matter what.
		await renderBlock(SOURCE);
		await page.locator('.bt-td[data-row="1"][data-col="0"]').first().click();
		await expect.poll(() => page.locator('.bt-editing').count()).toBe(1);
		await page.keyboard.type('mid-edit');

		const editableInPlaceholder = await page.evaluate(() => {
			const w = window as unknown as {
				__btBlock: { unload(): void; handleStructuralOp(op: unknown): void };
				__btMount: () => void;
			};
			// A write while the editor is open — the snapshot captures it as it stands.
			w.__btBlock.handleStructuralOp({ type: 'set-row-height', rowId: 'r_0', height: 40 });
			const host = document.getElementById('root') as HTMLElement;
			w.__btBlock.unload();
			host.replaceChildren();
			w.__btMount();
			// Read synchronously: only the placeholder is on screen at this point, the
			// real render is still a few frames away.
			return document.querySelectorAll('[contenteditable="true"]').length;
		});
		expect(editableInPlaceholder,
			'the rebuild placeholder kept an editable region, so keystrokes during the rebuild would be swallowed').toBe(0);
	});

	test('operations that arrive in the same turn are written to the note once', async ({ page, renderBlock }) => {
		// Each write makes Obsidian rebuild the block, so two writes for two operations of one gesture would rebuild twice
		// and the second would be built from a note the first had already changed.
		const block = await renderBlock(SOURCE);
		const writes = () => page.evaluate(() => (window as unknown as { __btVault: { processCalls: number } }).__btVault.processCalls);
		const before = await writes();
		await page.evaluate(() => {
			const b = (window as unknown as { __btBlock: { handleStructuralOp(op: unknown): void } }).__btBlock;
			b.handleStructuralOp({ type: 'set-row-height', rowId: 'r_0', height: 41 });
			b.handleStructuralOp({ type: 'set-row-height', rowId: 'r_1', height: 53 });
		});
		await expect.poll(() => block.noteText()).toContain('height: 53');
		const note = await block.noteText();
		expect(note, 'the first operation of the turn is in the note').toContain('height: 41');
		expect(await writes() - before, 'one write for the turn').toBe(1);
	});

	test('the placeholder is taken before the write is queued, not after the wait', async ({ page, renderBlock }) => {
		// The snapshot is a clone of the live container made in the same turn as the operation. A marker put into the
		// container and taken out again in that turn is in the clone only if the clone was made in that turn; one made
		// after the wait for the batch would not have it. A reducer changes the model and never the DOM, so a changed
		// cell cannot tell the two apart.
		await renderBlock(SOURCE);
		const markedInPlaceholder = await page.evaluate(() => {
			const w = window as unknown as {
				__btBlock: { unload(): void; handleStructuralOp(op: unknown): void; containerEl: HTMLElement };
				__btMount: () => void;
			};
			const marker = document.createElement('i');
			marker.className = 'bt-test-marker';
			w.__btBlock.containerEl.appendChild(marker);
			w.__btBlock.handleStructuralOp({ type: 'set-row-height', rowId: 'r_0', height: 40 });
			marker.remove();
			const host = document.getElementById('root') as HTMLElement;
			w.__btBlock.unload();
			host.replaceChildren();
			w.__btMount();
			// Read in the same turn: only the placeholder is on screen, the real render is still frames away.
			return document.querySelectorAll('.bt-test-marker').length;
		});
		expect(markedInPlaceholder).toBe(1);
	});

	// A theme or a fold shows the moment it is asked for. Waiting for the write and the rebuild would show the old look
	// for a moment and then the new one, which reads as a flash; the class is set on the table in the same turn.
	test('a theme change shows on the table in the same turn, before the write', async ({ page, renderBlock }) => {
		await renderBlock(SOURCE);
		const classes = await page.evaluate(() => {
			const b = (window as unknown as { __btBlock: { handleStructuralOp(op: unknown): void } }).__btBlock;
			// The page also holds the fixture's own element of this class; the block's is the one in its container.
			const root = () => (b as unknown as { containerEl: HTMLElement }).containerEl.querySelector('.bt-render-root')!;
			const before = root().className;
			b.handleStructuralOp({ type: 'set-theme', theme: 'academic' });
			return { before, now: root().className };
		});
		expect(classes.before).not.toContain('bt-theme-academic');
		expect(classes.now).toContain('bt-theme-academic');
	});

	test('a theme change swaps only the theme class and leaves the table\'s other state classes', async ({ page, renderBlock }) => {
		// A theme that overwrote the whole class list would drop `bt-has-strips`, which holds the edge buttons out of the
		// flow; they then showed as stray buttons in the blank space the moment the theme was switched.
		await renderBlock(tableSource({ widths: [80, 80], rows: [{ 0: 'one', 1: 'x' }], theme: 'grid' }));
		const { kept, lost } = await page.evaluate(() => {
			const b = (window as unknown as { __btBlock: { handleStructuralOp(op: unknown): void; containerEl: HTMLElement } }).__btBlock;
			const root = () => b.containerEl.querySelector('.bt-render-root')!;
			const others = (el: Element) => Array.from(el.classList).filter(c => !c.startsWith('bt-theme-'));
			const before = others(root());
			b.handleStructuralOp({ type: 'set-theme', theme: 'academic' });
			const after = others(root());
			return { kept: before, lost: before.filter(c => !after.includes(c)) };
		});
		expect(kept, 'the table has state classes besides its theme, or this proves nothing').toContain('bt-has-strips');
		expect(lost).toEqual([]);
	});

	test('a fold shows on the table in the same turn, and keeps the theme class beside it', async ({ page, renderBlock }) => {
		await renderBlock(tableSource({ widths: [80, 80], rows: [{ 0: 'one', 1: 'x' }], theme: 'grid' }));
		const classes = await page.evaluate(() => {
			const b = (window as unknown as { __btBlock: { handleStructuralOp(op: unknown): void } }).__btBlock;
			// The page also holds the fixture's own element of this class; the block's is the one in its container.
			const root = () => (b as unknown as { containerEl: HTMLElement }).containerEl.querySelector('.bt-render-root')!;
			const before = root().className;
			b.handleStructuralOp({ type: 'toggle-collapse' });
			return { before, now: root().className };
		});
		expect(classes.before).toContain('bt-theme-grid');
		expect(classes.before).not.toContain('bt-collapsed');
		expect(classes.now).toContain('bt-collapsed');
		expect(classes.now, 'a fold must not wipe the theme').toContain('bt-theme-grid');
	});

	test('an edit in progress survives the rebuild', async ({ page, renderBlock }) => {
		// Committing one cell rewrites the note, which rebuilds the whole table —
		// including a DIFFERENT cell the user had already started editing. That edit
		// used to be destroyed by the rebuild; it is now resumed, with the draft text
		// intact.
		const block = await renderBlock(SOURCE);
		await page.locator('.bt-td[data-row="2"][data-col="0"]').first().click();
		await expect.poll(() => page.locator('.bt-td[data-row="2"][data-col="0"].bt-editing').count()).toBe(1);
		await page.keyboard.press('Control+a');
		await page.keyboard.type('half typed');

		await block.reprocess();

		await expect.poll(() => page.locator('.bt-td[data-row="2"][data-col="0"].bt-editing').count(),
			{ message: 'the in-progress edit was dropped by the rebuild' }).toBe(1);
		expect(await page.locator('.bt-td[data-row="2"][data-col="0"] .bt-cell-editor').first().textContent(),
			'the edit resumed but lost what had been typed').toContain('half typed');
	});

	test('the hover strips come back after the rebuild without waiting for a mouse move', { tag: '@geometry' }, async ({ page, renderBlock }) => {
		// The strips are driven by the root's own mouseenter, and a rebuild hands over
		// an element that has never received one — so without an explicit handoff they
		// stayed hidden until the user happened to move the pointer, which reads as a
		// flicker since the pointer is usually still sitting on the table.
		await renderBlock(SOURCE);
		const box = (await page.locator('.bt-table').boundingBox())!;
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await expect.poll(() => page.locator('.bt-strip-visible').count()).toBeGreaterThan(0);

		await page.evaluate(() => {
			const w = window as unknown as { __btBlock: { unload(): void }; __btMount: () => void };
			w.__btBlock.unload();
			(document.getElementById('root') as HTMLElement).replaceChildren();
			w.__btMount();
		});

		// No pointer movement at all between the rebuild and this assertion.
		await expect.poll(() => page.locator('.bt-strip-visible').count(),
			{ message: 'the strips did not come back until the pointer moved' }).toBeGreaterThan(0);
	});
});
