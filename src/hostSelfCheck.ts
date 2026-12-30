import { Component, type App } from 'obsidian';
import type { Host, HostMenu, Scope } from '@sdkxyx/rich-table-render/internal';
import { contract, type HostDriver } from '@sdkxyx/rich-table-render/host/check';
import { obsidianHost, scopeOf } from './obsidianHost';

/**
 * Runs the contract of a `Host` against Obsidian's, for a developer. What the contract rests on cannot be shown outside
 * Obsidian (how a menu closes, which classes the markdown carries, what a modifier key asks for), so this is how it is
 * known. The command exists only when a file of this name is in the plugin's folder; a user's install has none.
 */
export const SELF_CHECK_MARKER = 'dev-host-check';

/** The menu Obsidian has drawn last. The driver acts on what is on the screen, as a user does. */
function openMenu(): HTMLElement | null {
	const menus = activeDocument.querySelectorAll<HTMLElement>('.menu');
	return menus.length > 0 ? menus[menus.length - 1]! : null;
}

const driver: HostDriver = {
	// Obsidian starts listening for a press outside its menu a moment after it shows it, so a person's click, which
	// comes later, is heard and an instant synthetic one is not.
	settled: () => new Promise(resolve => window.setTimeout(resolve, 50)),
	choose(_menu: HostMenu, title: string): boolean {
		for (const item of Array.from(openMenu()?.querySelectorAll<HTMLElement>('.menu-item') ?? [])) {
			if (item.querySelector('.menu-item-title')?.textContent === title) {
				item.dispatchEvent(new MouseEvent('click', { bubbles: true }));
				return true;
			}
		}
		return false;
	},
	// A press outside the menu closes it, as it does for a user.
	dismiss(): void {
		activeDocument.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
		activeDocument.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
	},
	endScope(scope: Scope): void {
		(scope as Scope & { component?: Component }).component?.unload();
	},
};

export async function runHostSelfCheck(app: App): Promise<string[]> {
	const host: Host = obsidianHost(app);
	const makeScope = (): Scope => {
		const component = new Component();
		component.load();
		return Object.assign(scopeOf(component), { component });
	};
	return contract(host, driver, makeScope, tag => createEl(tag));
}

/** The note the command writes: what failed, or that nothing did. */
export function selfCheckReport(version: string, failures: string[]): string {
	return [
		'# Rich Table host check',
		'',
		`Plugin ${version}, ${new Date().toISOString()}`,
		'',
		failures.length === 0 ? '**All checks passed.**' : `**${failures.length} failed:**`,
		...failures.map(f => `- ${f}`),
		'',
	].join('\n');
}
