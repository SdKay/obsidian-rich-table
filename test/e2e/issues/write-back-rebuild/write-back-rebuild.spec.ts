import { test, expect } from '../../common/test-base';
import { tableSource } from '../../common/fixtures';
import type { Page } from '@playwright/test';

// A write is followed by a rebuild, and until the new table is drawn the page holds a copy of the old one, which carries the
// state the old table had. A reading taken then proves nothing about what the new table was handed. The old root is marked
// before the write, the copy carries the mark, and a root without it is the new table.
type BlockOnPage = { __btBlock: { containerEl: HTMLElement } };
const markOldRoot = (page: Page) => page.evaluate(() => { (window as unknown as BlockOnPage).__btBlock.containerEl.querySelector('.bt-render-root')?.setAttribute('data-old-root', ''); });
const newTableDrawn = (page: Page) => page.evaluate(() => {
	const root = (window as unknown as BlockOnPage).__btBlock.containerEl.querySelector('.bt-render-root');
	return !!root && !root.hasAttribute('data-old-root');
});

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

	test('the title takes the pull its table\'s theme sets, once the tree is in place', async ({ page, renderBlock }) => {
		// A custom property reaches only what is below the element it is set on, and the title is the table's sibling, so
		// the drawing copies the value to it after the swap, when the stylesheet's value can be read.
		await renderBlock(tableSource({ widths: [80, 80], rows: [{ 0: 'one', 1: 'x' }], title: 'A title' }));
		const pull = () => page.evaluate(() => {
			const root = document.querySelector('.bt-render-root') as HTMLElement;
			const title = document.querySelector('.bt-table-title') as HTMLElement;
			return { onRoot: getComputedStyle(root).getPropertyValue('--bt-title-mb-pull').trim(), onTitle: title.style.getPropertyValue('--bt-title-mb-pull').trim() };
		});
		const got = await pull();
		expect(got.onRoot, 'the stylesheet gives the root a pull, or the check proves nothing').not.toBe('');
		expect(got.onTitle).toBe(got.onRoot);
	});

	test('the cell that is selected stays selected through a write that rebuilds the table, and a range is not carried over', async ({ page, renderBlock }) => {
		// Nothing about the selection is in the note: it is a class on the cell, and the table that is drawn after a write has
		// none. The table that is written says which cell it was, and the new one puts it back.
		//
		// What stands on the page until the new table is drawn is a copy of the old one, which carries the selection as it was,
		// so a reading taken then proves nothing. The old root is marked before the write, the copy carries the mark, and the
		// page is read once the block's root has no mark: the new table has taken the copy's place.
		const block = await renderBlock(SOURCE);
		const selected = () => page.evaluate(() => Array.from(document.querySelectorAll('.bt-selected')).map(e => `${(e as HTMLElement).dataset.row},${(e as HTMLElement).dataset.col}`));
		const markRoot = () => markOldRoot(page);
		const drawnAgain = () => expect.poll(() => newTableDrawn(page), { message: 'the table was not drawn again' }).toBe(true);
		const write = (theme: string) => page.evaluate(t => { void (window as unknown as { __btBlock: { handleStructuralOp(op: unknown): Promise<void> } }).__btBlock.handleStructuralOp({ type: 'set-theme', theme: t }); }, theme);

		await page.locator('.bt-td[data-row="2"][data-col="1"]').first().click();
		await expect.poll(() => page.locator('.bt-editing').count()).toBe(1);
		await page.keyboard.press('Escape');
		expect(await selected(), 'one cell is selected before the write').toEqual(['2,1']);

		await markRoot();
		await write('academic');
		await expect.poll(() => block.noteText()).toContain('academic');
		await block.reprocess();
		await drawnAgain();
		expect(await selected(), 'the selection was lost by the rebuild').toEqual(['2,1']);

		// A selection over several cells is a range, which this hand-over does not carry.
		const fromCell = page.locator('.bt-td[data-row="1"][data-col="0"]').first();
		const toCell = page.locator('.bt-td[data-row="2"][data-col="1"]').first();
		await expect(fromCell).toBeVisible();
		await expect(toCell).toBeVisible();
		const from = (await fromCell.boundingBox())!;
		const to = (await toCell.boundingBox())!;
		await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
		await page.mouse.down();
		await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 4 });
		await page.mouse.up();
		await expect.poll(async () => (await selected()).length).toBeGreaterThan(1);
		await markRoot();
		await write('grid');
		await expect.poll(() => block.noteText()).toContain('grid');
		await block.reprocess();
		await drawnAgain();
		expect(await selected(), 'a range is not put back').toEqual([]);
	});

	test('a calendar stays on the month it was turned to through a write that rebuilds it', async ({ page, renderBlock }) => {
		// Turning months changes nothing in the note; the month is only on the root. A table drawn anew would show this month.
		const CALENDAR = ['---', 'version: 2', 'columns:', '  - { id: c_t, name: Title }', '  - { id: c_d, name: Day, type: date }', 'rows:',
			'  - { id: r_1, cells: { c_t: Meeting, c_d: 2031-04-12 } }', 'views:', '  - { id: v_cal, type: calendar, name: Cal, calendar: { dateColId: c_d } }', 'activeViewId: v_cal', '---', ''].join('\n');
		const block = await renderBlock(CALENDAR);
		const label = () => page.locator('.bt-cal-nav-label').first().textContent();
		await expect(page.locator('.bt-cal-nav-label')).toHaveCount(1);
		const thisMonth = await label();
		await page.locator('.bt-cal-nav .bt-ctrl-btn[aria-label="Next month"]').click();
		await page.locator('.bt-cal-nav .bt-ctrl-btn[aria-label="Next month"]').click();
		await page.locator('.bt-cal-nav .bt-ctrl-btn[aria-label="Next month"]').click();
		const turned = await label();
		expect(turned, 'the month did turn, or the check proves nothing').not.toBe(thisMonth);

		await markOldRoot(page);
		await page.evaluate(() => { void (window as unknown as { __btBlock: { handleStructuralOp(op: unknown): Promise<void> } }).__btBlock.handleStructuralOp({ type: 'set-theme', theme: 'academic' }); });
		await expect.poll(() => block.noteText()).toContain('academic');
		await block.reprocess();
		await expect.poll(() => newTableDrawn(page), { message: 'the table was not drawn again' }).toBe(true);
		expect(await label(), 'the calendar went back to this month').toBe(turned);
	});

	test('a table nested in a cell leaves nothing behind when it goes, and a table of the note leaves its copy for the one that replaces it', async ({ page, renderBlock }) => {
		// A table of the note is drawn again under the same key, which reads what the last one left. A nested table's key is
		// new for each drawing: nothing will ever read what it left, so it has to be let go of or every write on it would add to
		// a store that is never emptied.
		const kept = async (suffix: string) => {
			await renderBlock(SOURCE, { cacheKeySuffix: suffix });
			return page.evaluate(async () => {
				const w = window as unknown as { __btBlock: { handleStructuralOp(op: unknown): Promise<void>; unload(): void; cacheKey: string }; RichTableReal: { savedFor(key: string): unknown } };
				await w.__btBlock.handleStructuralOp({ type: 'set-theme', theme: 'academic' });
				const key = w.__btBlock.cacheKey;
				const before = w.RichTableReal.savedFor(key) !== undefined;
				w.__btBlock.unload();
				return { before, after: w.RichTableReal.savedFor(key) !== undefined };
			});
		};
		expect(await kept(''), 'a table of the note keeps its copy once it is gone').toEqual({ before: true, after: true });
		expect(await kept(':nested-1'), 'a nested table has a copy while it is written, and lets it go').toEqual({ before: true, after: false });
	});

	test('a theme or a fold is on the copy that stands in for the rebuilt table as well, so the old look does not come back for a moment', async ({ page, renderBlock }) => {
		// The copy is taken when the write is queued, before the change is applied; the change that shows at once is put on it too.
		await renderBlock(tableSource({ widths: [80, 80], rows: [{ 0: 'one', 1: 'x' }], theme: 'grid' }));
		const seen = await page.evaluate(() => {
			const w = window as unknown as { __btBlock: { handleStructuralOp(op: unknown): void; unload(): void }; __btMount: () => void };
			// The copy is taken with the first operation of a turn; what a later one of the same turn changes is put on it.
			w.__btBlock.handleStructuralOp({ type: 'set-row-height', rowId: 'r_0', height: 40 });
			w.__btBlock.handleStructuralOp({ type: 'set-theme', theme: 'academic' });
			w.__btBlock.handleStructuralOp({ type: 'toggle-collapse' });
			const host = document.getElementById('root') as HTMLElement;
			w.__btBlock.unload();
			host.replaceChildren();
			w.__btMount();
			// Read in the same turn: only the copy is on screen.
			const root = host.querySelector('.bt-render-root');
			return root ? Array.from(root.classList) : null;
		});
		expect(seen, 'the copy is on screen, or the check proves nothing').not.toBeNull();
		expect(seen).toContain('bt-theme-academic');
		expect(seen).not.toContain('bt-theme-grid');
		expect(seen).toContain('bt-collapsed');
	});

	test('a table that has been drawn is fitted to its real layout, at the first drawing and after a rebuild', { tag: '@geometry' }, async ({ page, renderBlock }) => {
		// The drawing is built apart from the page, where everything measures 0; the outer frame's box is read from the real
		// layout once the tree is in place. The renderer also fits it itself, so this holds the result, not which of the two did it.
		const block = await renderBlock(SOURCE);
		const frame = () => page.evaluate(() => {
			const f = document.querySelector('.bt-render-root-shell > .bt-outer-frame') as HTMLElement | null;
			return f ? { w: f.style.getPropertyValue('--of-w'), h: f.style.getPropertyValue('--of-h') } : null;
		});
		await expect.poll(frame).toMatchObject({ w: expect.stringMatching(/^[1-9]\d*(\.\d+)?px$/), h: expect.stringMatching(/^[1-9]\d*(\.\d+)?px$/) });
		await page.locator('.bt-td[data-row="1"][data-col="0"]').first().click();
		await expect.poll(() => page.locator('.bt-editing').count()).toBe(1);
		await page.keyboard.type('x');
		await page.keyboard.press('Enter');
		await expect.poll(() => block.noteText()).toContain('x');
		await expect.poll(frame).toMatchObject({ w: expect.stringMatching(/^[1-9]\d*(\.\d+)?px$/), h: expect.stringMatching(/^[1-9]\d*(\.\d+)?px$/) });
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

	// A write takes time (the note is read and written back), and a later batch can arrive in that time. It asks where the
	// block is, and the earlier write has not changed the note yet; if that write makes the block longer, writing the later
	// batch at the old lines leaves the tail of the old block behind it. Each case below is one way the two can overlap.
	type Timings = { vaultDelay: number; settleDelay?: number; failFirst?: boolean };
	const INSERT_ROW = { type: 'insert-row', afterRowId: null } as const;
	/** Sends the batches, `gaps[i]` milliseconds after the one before, with the vault made slow as asked; returns once the note is quiet. */
	const sendBatches = (page: import('@playwright/test').Page, batches: unknown[], gaps: number[], t: Timings) => page.evaluate(async ({ batches, gaps, t }) => {
		const w = window as unknown as { __btVault: { processDelayMs: number; processSettleDelayMs: number; failNextProcess: boolean }; __btBlock: { handleStructuralOp(op: unknown): Promise<void> } };
		w.__btVault.processDelayMs = t.vaultDelay;
		w.__btVault.processSettleDelayMs = t.settleDelay ?? 0;
		w.__btVault.failNextProcess = t.failFirst ?? false;
		const sent: Promise<void>[] = [];
		for (let i = 0; i < batches.length; i++) {
			if (gaps[i]) await new Promise(r => window.setTimeout(r, gaps[i]));
			sent.push(w.__btBlock.handleStructuralOp(batches[i]).catch(() => undefined));
		}
		await Promise.all(sent);
		await new Promise(r => window.setTimeout(r, t.vaultDelay * 4 + (t.settleDelay ?? 0) * 4 + 200));
		w.__btVault.processDelayMs = 0; w.__btVault.processSettleDelayMs = 0;
	}, { batches, gaps, t });
	/** What a whole note looks like when no block was torn: one block, its fence closed once, and no line of the old block left behind. */
	const expectWhole = (note: string) => {
		expect(note.match(/```rich-table/g), 'one block').toHaveLength(1);
		expect(note.match(/^```$/gm), 'its fence closed once').toHaveLength(1);
		expect(note.match(/c_0: one/g), 'no row of the old block is left behind').toHaveLength(1);
		expect(note.trimEnd().endsWith('```'), 'nothing of the old block after the closing fence').toBe(true);
	};

	test('a second batch that arrives before the first write is applied lands on the block, and the block is not left torn', async ({ page, renderBlock }) => {
		const block = await renderBlock(SOURCE);
		await sendBatches(page, [INSERT_ROW, { type: 'set-row-height', rowId: 'r_0', height: 77 }], [0, 20], { vaultDelay: 80 });
		const note = await block.noteText();
		expectWhole(note);
		expect(note, 'the first batch is in the note').toMatch(/cells: \{\}/);
		expect(note, 'the second batch is in the note').toContain('height: 77');
	});
	test('a second batch that arrives while the first write is being applied lands on the block', async ({ page, renderBlock }) => {
		const block = await renderBlock(SOURCE);
		await sendBatches(page, [INSERT_ROW, { type: 'set-row-height', rowId: 'r_0', height: 77 }], [0, 60], { vaultDelay: 80, settleDelay: 0 });
		const note = await block.noteText();
		expectWhole(note);
		expect(note).toContain('height: 77');
	});
	test('a second batch that arrives after the note has changed and before the first write has reported it lands on the block', async ({ page, renderBlock }) => {
		// Here the note already shows the longer block when the second batch asks where it is, so an answer that adds the first
		// write's growth to what the note says would count it twice.
		const block = await renderBlock(SOURCE);
		await sendBatches(page, [INSERT_ROW, { type: 'set-row-height', rowId: 'r_0', height: 77 }], [0, 120], { vaultDelay: 40, settleDelay: 200 });
		const note = await block.noteText();
		expectWhole(note);
		expect(note).toContain('height: 77');
	});
	test('three batches that each make the block longer or change it are all in the note, once', async ({ page, renderBlock }) => {
		const block = await renderBlock(SOURCE);
		await sendBatches(page, [INSERT_ROW, { type: 'set-row-height', rowId: 'r_0', height: 77 }, INSERT_ROW], [0, 20, 20], { vaultDelay: 80 });
		const note = await block.noteText();
		expectWhole(note);
		expect(note).toContain('height: 77');
		expect(note.match(/cells: \{\}/g), 'both inserted rows are there').toHaveLength(2);
	});
	test('a first write that fails does not tear the block, and a later batch is written', async ({ page, renderBlock }) => {
		const block = await renderBlock(SOURCE);
		await sendBatches(page, [INSERT_ROW, { type: 'set-row-height', rowId: 'r_0', height: 77 }], [0, 20], { vaultDelay: 60, failFirst: true });
		const note = await block.noteText();
		expectWhole(note);
		// The model holds both batches, and every write is the whole block: what the failed write meant to say is in the later one.
		expect(note).toContain('height: 77');
	});

	test('a whole block written behind a slow write is written at the lines the slow write leaves', async ({ page, renderBlock }) => {
		// A data source writes the whole block (writeBlock → insertBlock) and does not go through the batch queue of operations. It
		// has to wait for the writes already in the chain and then be written where the block is after them.
		const block = await renderBlock(SOURCE);
		await page.evaluate(async () => {
			const w = window as unknown as { __btVault: { processDelayMs: number }; __btBlock: { handleStructuralOp(op: unknown): Promise<void>; insertBlock(text: string): Promise<void> } };
			w.__btVault.processDelayMs = 80;
			void w.__btBlock.handleStructuralOp({ type: 'insert-row', afterRowId: null });
			await new Promise(r => window.setTimeout(r, 20));
			await w.__btBlock.insertBlock('---\nversion: 2\ncolumns:\n  - { id: c_z, name: Z }\nrows: []\n---\n');
			await new Promise(r => window.setTimeout(r, 300));
			w.__btVault.processDelayMs = 0;
		});
		const note = await block.noteText();
		expect(note.match(/```rich-table/g), 'one block').toHaveLength(1);
		expect(note.match(/^```$/gm), 'its fence closed once').toHaveLength(1);
		expect(note, 'the block that was written last is the one in the note').toContain('name: Z');
		expect(note, 'nothing of the earlier block is left behind').not.toContain('c_0: one');
		expect(note.trimEnd().endsWith('```')).toBe(true);
	});

	test('a write a data source makes to its file waits for the writes to the note that are already queued', async ({ page, renderBlock }) => {
		// An .xlsx source writes the file with chainWrite so that the file and the note are never written at the same time.
		// What is read is the note itself at the moment the file write starts: a note write that is still waiting has not changed it.
		const block = await renderBlock(SOURCE);
		const before = await block.noteText();
		const atFileWrite = await page.evaluate(async () => {
			const w = window as unknown as {
				__btVault: { processDelayMs: number; files: Map<string, string> };
				__btBlock: { handleStructuralOp(op: unknown): Promise<void>; sourceHost: { chainWrite(write: () => Promise<void>): Promise<void> } };
			};
			const notes = () => Array.from(w.__btVault.files.values()).find(t => t.includes('```rich-table')) ?? '';
			w.__btVault.processDelayMs = 150;
			void w.__btBlock.handleStructuralOp({ type: 'insert-row', afterRowId: null });
			// Past the batch's own wait, so the write is in the chain and the vault is holding it.
			await new Promise(r => window.setTimeout(r, 50));
			let seen = '';
			await w.__btBlock.sourceHost.chainWrite(async () => { seen = notes(); });
			await new Promise(r => window.setTimeout(r, 100));
			w.__btVault.processDelayMs = 0;
			return seen;
		});
		expect(await block.noteText(), 'the note write did happen').not.toBe(before);
		expect(atFileWrite, 'and the file write started only once it had').not.toBe(before);
		expect(atFileWrite).toBe(await block.noteText());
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
		// The editor is focused with its text selected, as when a cell is entered, so the user need not click it again and the
		// next keys replace the draft.
		await page.keyboard.type('next');
		expect(await page.locator('.bt-td[data-row="2"][data-col="0"] .bt-cell-editor').first().textContent(),
			'the resumed edit did not take the keys typed after the rebuild').toBe('next');
	});

	test('a date being edited is resumed by the rebuild with its box focused, not only its text', async ({ page, renderBlock }) => {
		// A date's box has no selection range to take the focus along with it, so the table has to give it the focus once its
		// tree is in the page.
		const block = await renderBlock(tableSource({
			widths: [80, 110], types: [undefined, 'date'],
			rows: [{ 0: 'a1', 1: '2026-01-15' }, { 0: 'a2', 1: '2026-02-20' }],
		}));
		await page.locator('[data-row="2"][data-col="1"]').click();
		await expect.poll(() => page.locator('[data-row="2"][data-col="1"] .bt-date-input').count()).toBe(1);
		await expect(page.locator('[data-row="2"][data-col="1"] .bt-date-input')).toBeFocused();

		await block.reprocess();

		await expect(page.locator('[data-row="2"][data-col="1"] .bt-date-input'),
			'the date box was not given the focus once the rebuilt table was in the page').toBeFocused();
	});

	test('a write made while the strips show hands the hover to the rebuilt table, and takes it back if the pointer has left', async ({ page, renderBlock }) => {
		// What the browser does on its own once the pointer is over the new table would hide whether the hand-over worked, so the
		// events counted are the synthetic ones: only the hand-over dispatches a mouseenter or a mouseleave from script.
		const block = await renderBlock(SOURCE);
		const box = (await page.locator('.bt-table').boundingBox())!;
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await expect.poll(() => page.locator('.bt-strip-visible').count()).toBeGreaterThan(0);
		await page.evaluate(() => {
			const w = window as unknown as { __synthetic: string[] };
			w.__synthetic = [];
			for (const type of ['mouseenter', 'mouseleave']) {
				document.addEventListener(type, e => { if (!e.isTrusted && (e.target as HTMLElement).classList?.contains('bt-render-root-shell')) w.__synthetic.push(type); }, true);
			}
			// A real write: the block registers the hover as it queues it, then the page rebuilds it.
			void (window as unknown as { __btBlock: { handleStructuralOp(op: unknown): Promise<void> } }).__btBlock.handleStructuralOp({ type: 'insert-row', afterRowId: null });
		});
		await expect.poll(() => block.noteText()).toContain('r_');
		await block.reprocess();
		// The rebuilt table is drawn a frame or more after the processor runs again, and the hand-over is made when it is.
		await expect.poll(() => page.evaluate(() => (window as unknown as { __synthetic: string[] }).__synthetic),
			{ message: 'the rebuilt table was not told the pointer is over it' }).toContain('mouseenter');

		// Now with the pointer away from the table when the rebuild comes: the hand-over is taken back a frame later.
		await page.mouse.move(2, 2);
		await expect.poll(() => page.locator('.bt-strip-visible').count()).toBe(0);
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await expect.poll(() => page.locator('.bt-strip-visible').count()).toBeGreaterThan(0);
		await page.evaluate(() => {
			const w = window as unknown as { __synthetic: string[]; __btBlock: { handleStructuralOp(op: unknown): Promise<void> } };
			w.__synthetic = [];
			void w.__btBlock.handleStructuralOp({ type: 'insert-row', afterRowId: null });
		});
		await page.mouse.move(2, 2);
		await expect.poll(() => block.noteText()).toContain('r_');
		await block.reprocess();
		await expect.poll(() => page.evaluate(() => (window as unknown as { __synthetic: string[] }).__synthetic),
			{ message: 'the hand-over was not taken back after the pointer left' }).toContain('mouseleave');
	});

	test('the add buttons are not shown while the drawing is being swapped into the page, and are once it is', async ({ page, renderBlock }) => {
		// Between emptying the container and the new root being in place the measured rects are not reliable, so an add
		// button shown then would sit where the old table was. (The row and column selectors have their own rule.)
		await renderBlock(SOURCE);
		const box = (await page.locator('.bt-table').boundingBox())!;
		await page.evaluate(() => { (window as unknown as { __btBlock: { isRendering: boolean } }).__btBlock.isRendering = true; });
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await page.waitForTimeout(400);
		expect(await page.locator('.bt-edge-add-row.bt-strip-visible, .bt-edge-add-col.bt-strip-visible').count(), 'an add button was shown during the swap').toBe(0);

		await page.mouse.move(2, 2);
		await page.evaluate(() => { (window as unknown as { __btBlock: { isRendering: boolean } }).__btBlock.isRendering = false; });
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await expect.poll(() => page.locator('.bt-edge-add-row.bt-strip-visible, .bt-edge-add-col.bt-strip-visible').count(), { message: 'the add buttons did not show once the swap was over' }).toBeGreaterThan(0);
	});

	test('an add button asked for just before a swap begins is not shown once the swap has', async ({ page, renderBlock }) => {
		// The button is placed two frames after it is asked for; a swap that begins in between has moved the table. Both
		// happen in one script turn, so no frame can fall between them.
		await renderBlock(SOURCE);
		await page.mouse.move(2, 2);
		await expect.poll(() => page.locator('.bt-edge-add-row.bt-strip-visible, .bt-edge-add-col.bt-strip-visible').count()).toBe(0);
		await page.evaluate(() => {
			const w = window as unknown as { __btBlock: { isRendering: boolean } };
			document.querySelector('.bt-render-root-shell')!.dispatchEvent(new MouseEvent('mouseenter'));
			w.__btBlock.isRendering = true;
		});
		await page.waitForTimeout(400);
		expect(await page.locator('.bt-edge-add-row.bt-strip-visible, .bt-edge-add-col.bt-strip-visible').count(), 'an add button was placed after the swap began').toBe(0);
	});

	test('the hover strips show on a table drawn again under a pointer that has not moved (the browser tells it; the hand-over is the one above)', { tag: '@geometry' }, async ({ page, renderBlock }) => {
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
