import { test, expect } from '../common/test-base';

// What a Host must do, run against the Host the browser tests use. A real host (Obsidian's) has to pass the same checks;
// those need Obsidian itself, so a developer command runs them there (hostSelfCheck.ts) and writes the result to a note.
test('the shim host keeps the contract of a Host', async ({ page, renderFull }) => {
	await renderFull('---\nversion: 2\ncolumns:\n  - { id: c_a, name: A }\nrows: []\n---\n');
	const failures = await page.evaluate(async () => {
		const R = window.RichTableReal as unknown as {
			shimHost: () => unknown;
			shimScope: () => { component: { unload(): void } };
			hostContract: (host: unknown, driver: unknown, makeScope: () => unknown, make: (tag: string) => HTMLElement) => Promise<string[]>;
		};
		const raw = (menu: unknown) => (menu as { raw: { clickItem(t: string): boolean; hide(): void } }).raw;
		return await R.hostContract(R.shimHost(), {
			choose: (menu: unknown, title: string) => raw(menu).clickItem(title),
			dismiss: (menu: unknown) => raw(menu).hide(),
			endScope: (scope: { component: { unload(): void } }) => scope.component.unload(),
		}, () => R.shimScope(), tag => document.createElement(tag));
	});
	expect(failures).toEqual([]);
});
