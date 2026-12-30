import { test, expect } from '../../common/test-base';

// A block drawn again (a setting changed, the search moved to another sheet, a source refreshed) must end what the
// drawing it replaces registered. Otherwise each redraw adds listeners on the document and keeps the old table alive.
const BLOCK = ['---', 'version: 2', 'columns:', '  - { id: c_a, name: Item }', '  - { id: c_b, name: Qty }', 'rows:',
	...Array.from({ length: 20 }, (_, i) => `  - { id: r_${i}, cells: { c_a: item${i}, c_b: ${i} } }`), '---', ''].join('\n');

type Win = { RichTableReal: { refreshAllTableBlocks: () => void } };

/** Counts what is added to and removed from the document from now on, and how many of those are still there. */
const watchDocument = () => {
	const live: Array<{ t: string; h: unknown }> = [];
	const add = EventTarget.prototype.addEventListener, rem = EventTarget.prototype.removeEventListener;
	EventTarget.prototype.addEventListener = function (t, h, c) { if (this === document) live.push({ t, h }); return add.call(this, t, h as EventListener, c as boolean); };
	EventTarget.prototype.removeEventListener = function (t, h, c) { const i = live.findIndex(e => e.t === t && e.h === h); if (i >= 0) live.splice(i, 1); return rem.call(this, t, h as EventListener, c as boolean); };
	(window as unknown as { __live: () => number }).__live = () => live.length;
};

test.describe('redraw-ends-drawing', () => {
	test('a block drawn again keeps the document listeners of one drawing, not of every drawing so far', async ({ page, renderBlock }) => {
		await renderBlock(BLOCK);
		await page.evaluate(watchDocument);
		const live = () => page.evaluate(() => (window as unknown as { __live: () => number }).__live());
		const redraw = async (times: number) => { for (let i = 0; i < times; i++) { await page.evaluate(() => (window as unknown as Win).RichTableReal.refreshAllTableBlocks()); await page.waitForTimeout(40); } };
		await redraw(1);
		const one = await live();
		expect(one, 'a drawing registers listeners at all, or this proves nothing').toBeGreaterThan(0);
		await redraw(15);
		expect(await live()).toBe(one);
	});

	test('the table a redraw replaced can be collected', async ({ page, renderBlock }) => {
		await renderBlock(BLOCK);
		const cdp = await page.context().newCDPSession(page);
		await page.evaluate(() => { (window as unknown as { __first: WeakRef<Element> }).__first = new WeakRef(document.querySelector('table.bt-table')!); });
		for (let i = 0; i < 4; i++) { await page.evaluate(() => (window as unknown as Win).RichTableReal.refreshAllTableBlocks()); await page.waitForTimeout(50); }
		for (let i = 0; i < 4; i++) { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(80); }
		expect(await page.evaluate(() => !!(window as unknown as { __first: WeakRef<Element> }).__first.deref())).toBe(false);
	});

	test('two redraws that overlap leave the listeners of one drawing, not of both', async ({ page, renderBlock }) => {
		await renderBlock(BLOCK);
		await page.evaluate(watchDocument);
		const live = () => page.evaluate(() => (window as unknown as { __live: () => number }).__live());
		await page.evaluate(() => (window as unknown as Win).RichTableReal.refreshAllTableBlocks());
		await page.waitForTimeout(80);
		const one = await live();
		// Asked again before the first is done: both start, both finish, and only the one that lands last may stay.
		await page.evaluate(() => { const R = (window as unknown as Win).RichTableReal; R.refreshAllTableBlocks(); R.refreshAllTableBlocks(); R.refreshAllTableBlocks(); });
		await page.waitForTimeout(400);
		expect(await live()).toBe(one);
	});

	test('a block unloaded while a drawing is in flight leaves no listeners of that drawing behind', async ({ page, renderBlock }) => {
		await renderBlock(BLOCK);
		await page.evaluate(watchDocument);
		const live = () => page.evaluate(() => (window as unknown as { __live: () => number }).__live());
		// What the document holds once the block is gone, with no drawing in flight: the floor.
		await page.evaluate(() => (window as unknown as { __btBlock: { unload(): void } }).__btBlock.unload());
		await page.waitForTimeout(100);
		const floor = await live();
		await page.evaluate(() => { (window as unknown as { __btMount: () => void }).__btMount(); });
		await page.waitForTimeout(400);
		await page.evaluate(async () => {
			const b = (window as unknown as { __btBlock: { unload(): void; refresh(): Promise<void> } }).__btBlock;
			const inflight = b.refresh();
			b.unload();
			await inflight;
		});
		await page.waitForTimeout(400);
		expect(await live(), 'the drawing that was in flight when the block went registered listeners that never end').toBe(floor);
	});

	test('a block unloaded while its source is being read leaves no listeners of that drawing behind', async ({ page, renderBlock }) => {
		// The drawing is past the frame it waits for and is waiting for the vault's tasks: the block goes there.
		const tasksBlock = '---\nversion: 2\ntasks:\n  query: |\n    not done\ncolumns:\n  - { id: c_body, name: Task, field: body }\n---\n';
		await renderBlock(tasksBlock, { tasksFrom: { 'a.md': '- [ ] one\n- [ ] two' } });
		await page.evaluate(watchDocument);
		const live = () => page.evaluate(() => (window as unknown as { __live: () => number }).__live());
		await page.evaluate(() => (window as unknown as { __btBlock: { unload(): void } }).__btBlock.unload());
		await page.waitForTimeout(100);
		const floor = await live();
		// Who is still asking to be told when the vault's tasks change.
		await page.evaluate(() => {
			const w = window as unknown as { __watching: number; __btPlugin: { tasks: { onChange: (cb: () => void) => () => void } } };
			const tasks = w.__btPlugin.tasks;
			const onChange = tasks.onChange.bind(tasks);
			w.__watching = 0;
			tasks.onChange = cb => { w.__watching++; const stop = onChange(cb); return () => { w.__watching--; stop(); }; };
		});
		await page.evaluate(() => { (window as unknown as { __btMount: () => void }).__btMount(); });
		await page.waitForTimeout(400);
		await page.evaluate(async () => {
			const w = window as unknown as { __btBlock: { unload(): void; refresh(): Promise<void> }; __btPlugin: { tasks: { whenReady: () => Promise<void> } } };
			let enter: () => void = () => {};
			let release: () => void = () => {};
			const entered = new Promise<void>(r => { enter = r; });
			w.__btPlugin.tasks.whenReady = () => { enter(); return new Promise<void>(r => { release = r; }); };
			const inflight = w.__btBlock.refresh();
			await entered;          // the drawing is waiting for the vault: past its frame, before anything is drawn
			w.__btBlock.unload();
			release();
			await inflight;
		});
		await page.waitForTimeout(400);
		expect(await live(), 'the drawing that was waiting for its source when the block went registered listeners that never end').toBe(floor);
		expect(await page.evaluate(() => (window as unknown as { __watching: number }).__watching), 'the source of a block that is gone still watches the vault').toBe(0);
	});
});
