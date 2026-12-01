import { test, expect } from '../common/test-base';

// What a Host must do, run against the Host the browser tests use. A real host (Obsidian's) has to pass the same checks;
// those need Obsidian itself, so they are run by hand there and the result is recorded with the host.
test('the shim host keeps the contract of a Host', async ({ page, renderFull }) => {
	await renderFull('---\nversion: 2\ncolumns:\n  - { id: c_a, name: A }\nrows: []\n---\n');
	const failures = await page.evaluate(() => {
		const R = window.RichTableReal as unknown as {
			shimHost: () => { component: { unload(): void } };
			hostContract: (host: unknown, driver: unknown) => string[];
		};
		const host = R.shimHost();
		const raw = (menu: unknown) => (menu as { raw: { clickItem(t: string): boolean; hide(): void } }).raw;
		return R.hostContract(host, {
			choose: (menu: unknown, title: string) => raw(menu).clickItem(title),
			dismiss: (menu: unknown) => raw(menu).hide(),
			endScope: (h: { component: { unload(): void } }) => h.component.unload(),
		});
	});
	expect(failures).toEqual([]);
});
