/**
 * What every `Host` must do, written as checks the renderer's own behaviour rests on. A host passes when each holds. The
 * checks need a page (a DOM and a pointer event), so they run in the browser tests; `contract(makeHost, driver)` returns
 * the failures as text, empty when the host is sound.
 *
 * `driver` is how a test acts on what a host shows, since a real host draws a menu and a test cannot click on it:
 * `choose(menu, title)` picks an item as a user would, `dismiss(menu)` closes it as a click outside would, and
 * `endScope(scope)` ends what a scope holds, as removing the table does.
 */
import type { Host, HostMenu, OpenTarget, Scope } from './host';

export interface HostDriver {
	choose(menu: HostMenu, title: string): boolean;
	dismiss(menu: HostMenu): void;
	endScope(scope: Scope): void;
	/** Resolves when a menu just shown is ready to be acted on; a host that draws its menu a moment later waits here. */
	settled?(): Promise<void>;
}

export async function contract(host: Host, driver: HostDriver, makeScope: () => Scope): Promise<string[]> {
	const failures: string[] = [];
	const check = (name: string, ok: boolean) => { if (!ok) failures.push(name); };
	const evt = new MouseEvent('contextmenu');

	// A menu tells when it has gone, once, whatever closed it.
	for (const [how, close] of [
		['an item is chosen', (m: HostMenu) => driver.choose(m, 'a')],
		['it is dismissed', (m: HostMenu) => driver.dismiss(m)],
		['hide() is called', (m: HostMenu) => m.hide()],
	] as const) {
		let hidden = 0, clicked = 0;
		const menu = host.menu().addItem({ title: 'a', onClick: () => { clicked++; } });
		menu.onHide(() => { hidden++; });
		menu.showAtMouseEvent(evt);
		await driver.settled?.();
		close(menu);
		check(`onHide runs once when ${how}`, hidden === 1);
		if (how === 'an item is chosen') check('choosing an item runs its onClick', clicked === 1);
	}

	// One hide callback: the second replaces the first.
	{
		let first = 0, second = 0;
		const menu = host.menu().addItem({ title: 'a', onClick: () => {} });
		menu.onHide(() => { first++; }).onHide(() => { second++; });
		menu.showAtMouseEvent(evt);
		menu.hide();
		check('a second onHide replaces the first', first === 0 && second === 1);
	}

	// hide() on a closed menu is harmless and silent.
	{
		let hidden = 0;
		const menu = host.menu().addItem({ title: 'a', onClick: () => {} });
		menu.onHide(() => { hidden++; });
		menu.showAtMouseEvent(evt);
		menu.hide();
		let threw = false;
		try { menu.hide(); } catch { threw = true; }
		check('hide() on a closed menu does not throw', !threw);
		check('hide() on a closed menu does not report hiding again', hidden === 1);
	}

	// An entry that only shows something closes the menu too.
	{
		let hidden = 0;
		const menu = host.menu().addItem({ title: 'shown' });
		menu.onHide(() => { hidden++; });
		menu.showAtMouseEvent(evt);
		driver.choose(menu, 'shown');
		check('choosing an entry with no onClick closes the menu', hidden === 1);
	}

	// An item that is checked and one with an icon the host does not know are accepted.
	{
		let threw = false;
		try { host.menu().addItem({ title: 'x', icon: 'no-such-icon-name', checked: true, onClick: () => {} }).addSeparator().showAtMouseEvent(evt); } catch { threw = true; }
		check('an unknown icon name and a checked item are not an error', !threw);
	}

	// Icons and markdown land in the element they are given.
	{
		const el = createSpan();
		host.icon(el, 'plus');
		check('icon() puts something in the element', el.childNodes.length > 0 || el.dataset.icon !== undefined);
	}

	// What markdown is drawn as carries the classes and attributes the renderer looks for, one construct at a time.
	{
		const draw = async (markdown: string): Promise<HTMLElement | null> => {
			const el = createDiv();
			const scope = makeScope();
			try { await host.renderMarkdown(markdown, el, 'contract.md', scope); } catch { return null; }
			finally { driver.endScope(scope); }
			return el;
		};
		const link = await draw('see [[Note]]');
		check('renderMarkdown draws without failing', link !== null);
		check('renderMarkdown draws a [[link]] as a.internal-link with its data-href', !!link?.querySelector('a.internal-link[data-href="Note"]'));
		check('renderMarkdown draws a web link as a.external-link', !!(await draw('see [out](https://example.com)'))?.querySelector('a.external-link'));
		check('renderMarkdown draws a task as input.task-list-item-checkbox', !!(await draw('- [ ] task'))?.querySelector('input.task-list-item-checkbox'));
	}

	// Where a click opens follows the modifiers, when the host says.
	if (host.openTarget) {
		const target = (init: MouseEventInit): OpenTarget => host.openTarget!(new MouseEvent('click', init));
		check('a plain click opens in the current pane', target({}) === 'current');
		check('Ctrl/Cmd opens a tab', target({ ctrlKey: true }) === 'tab' || target({ metaKey: true }) === 'tab');
		check('Ctrl+Alt opens a split', target({ ctrlKey: true, altKey: true }) === 'split' || target({ metaKey: true, altKey: true }) === 'split');
		check('Ctrl+Alt+Shift opens a window', target({ ctrlKey: true, altKey: true, shiftKey: true }) === 'window' || target({ metaKey: true, altKey: true, shiftKey: true }) === 'window');
	}

	// The scope runs what was registered when it ends, and a listener it added goes with it.
	{
		let ran = 0, heard = 0;
		const scope = makeScope();
		scope.register(() => { ran++; });
		scope.registerDomEvent(document, 'keydown', () => { heard++; });
		document.dispatchEvent(new KeyboardEvent('keydown'));
		check('a listener added through the scope hears the document', heard === 1);
		driver.endScope(scope);
		check('ending the scope runs what was registered', ran === 1);
		document.dispatchEvent(new KeyboardEvent('keydown'));
		check('ending the scope removes the listener', heard === 1);
	}

	return failures;
}
