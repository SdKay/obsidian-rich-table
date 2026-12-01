/**
 * A `Host` for the browser tests, built on the shim of Obsidian that the tests already use. It is the first host: the
 * renderer is given this where the plugin gives it Obsidian's.
 */
import type { Host, HostMenu, MenuItemSpec } from '../../../src/host';
import { Component, Menu, MarkdownRenderer, getLanguage, setIcon } from './obsidian-shim';

export function shimMenu(): HostMenu & { raw: Menu } {
	const raw = new Menu();
	const menu: HostMenu & { raw: Menu } = {
		raw,
		addItem(spec: MenuItemSpec) {
			raw.addItem(item => {
				item.setTitle(spec.title);
				if (spec.icon) item.setIcon(spec.icon);
				if (spec.checked !== undefined) item.setChecked(spec.checked);
				item.onClick(() => { spec.onClick(); raw.hide(); });
			});
			return menu;
		},
		addSeparator() { raw.addSeparator(); return menu; },
		onHide(callback) { raw.onHide(callback); return menu; },
		showAtMouseEvent(evt) { raw.showAtMouseEvent(evt); },
		hide() { raw.hide(); },
	};
	return menu;
}

export function shimHost(component: Component = new Component()): Host & { component: Component } {
	component.load();
	return {
		component,
		menu: () => shimMenu(),
		notify: text => { void text; },
		renderMarkdown: (markdown, el, sourcePath, scope) => {
			void scope;
			return MarkdownRenderer.render(null, markdown, el, sourcePath, component);
		},
		icon: (el, name) => setIcon(el, name),
		language: () => getLanguage(),
		scope: {
			register: cleanup => component.register(cleanup),
			registerDomEvent: (target, type, handler) => component.registerDomEvent(target, type, handler as EventListener),
		},
	};
}
