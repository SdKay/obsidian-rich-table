/**
 * A `Host` for the browser tests, built on the shim of Obsidian that the tests already use. It is the first host: the
 * renderer is given this where the plugin gives it Obsidian's.
 */
import type { Host, HostMenu, MenuItemSpec, OpenTarget, Scope } from '../../../../rich-table/packages/render/src/host';
import type { App } from 'obsidian';
import { Component, Keymap, Menu, MarkdownRenderer, setIcon } from './obsidian-shim';
import { FillSequenceModal } from '../../../src/fillSequenceModal';
import { mountNativeCellEditor, nativeEditorEnabled } from '../../../src/nativeCellEditor';
import { WikilinkInputSuggest } from '../../../src/wikilinkInputSuggest';

export function shimMenu(): HostMenu & { raw: Menu } {
	const raw = new Menu();
	const menu: HostMenu & { raw: Menu } = {
		raw,
		addItem(spec: MenuItemSpec) {
			raw.addItem(item => {
				item.setTitle(spec.title);
				if (spec.icon) item.setIcon(spec.icon);
				if (spec.checked !== undefined) item.setChecked(spec.checked);
				item.onClick(() => { spec.onClick?.(); raw.hide(); });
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

/** The scope of a shim component: what it registered runs, and its listeners go, when the component unloads. */
export function shimScope(component: Component = new Component()): Scope & { component: Component } {
	component.load();
	return {
		component,
		register: cleanup => component.register(cleanup),
		registerDomEvent: (target, type, handler) => component.registerDomEvent(target, type, handler as EventListener),
	};
}

/** The renderer's optional host features are the plugin's own modules over the shim, so the tests that drive them run the real code. */
export function shimHost(): Host {
	const app = {} as App;
	return {
		menu: () => shimMenu(),
		notify: text => { void text; },
		renderMarkdown: (markdown, el, sourcePath, scope) => {
			void scope;
			return MarkdownRenderer.render(null, markdown, el, sourcePath, null);
		},
		icon: (el, name) => setIcon(el, name),
		openTarget: evt => {
			const where = Keymap.isModEvent(evt);
			return where === false ? 'current' : where === true ? 'tab' : (where as OpenTarget);
		},
		fillDialog: (count, onFill) => { new FillSequenceModal(app, count, onFill).open(); },
		linkSuggest: (el, sourcePath) => { new WikilinkInputSuggest(app, el as HTMLDivElement, sourcePath); },
		noteEditor: {
			enabled: nativeEditorEnabled,
			mount: options => mountNativeCellEditor(app, options),
		},
	};
}
