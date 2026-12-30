import { Component, Keymap, MarkdownRenderer, Menu, Notice, setIcon, type App } from 'obsidian';
import type { Host, HostMenu, MenuItemSpec, Scope } from '@sdkxyx/rich-table-render/internal';
import { FillSequenceModal } from './fillSequenceModal';
import { mountNativeCellEditor, nativeEditorEnabled } from './nativeCellEditor';
import { WikilinkInputSuggest } from './wikilinkInputSuggest';

/**
 * Obsidian's menu as the renderer is promised one. What Obsidian's own does not say is made certain here: the menu
 * closes after an item is chosen, `onHide` runs once, and `hide()` on a menu that has closed does nothing.
 */
function obsidianMenu(): HostMenu {
	const raw = new Menu();
	let hideCallback: (() => void) | null = null;
	let closed = false;

	const finish = () => {
		if (closed) return;
		closed = true;
		const callback = hideCallback;
		hideCallback = null;
		callback?.();
	};
	raw.onHide(finish);

	const menu: HostMenu = {
		addItem(spec: MenuItemSpec) {
			raw.addItem(item => {
				item.setTitle(spec.title);
				if (spec.icon) item.setIcon(spec.icon);
				if (spec.checked !== undefined) item.setChecked(spec.checked);
				item.onClick(() => spec.onClick?.());
			});
			return menu;
		},
		addSeparator() { raw.addSeparator(); return menu; },
		onHide(callback) { hideCallback = callback; return menu; },
		showAtMouseEvent(evt) { raw.showAtMouseEvent(evt); },
		hide() {
			if (!closed) raw.hide();
		},
	};
	return menu;
}

/** A scope that ends when an Obsidian component does. */
export function scopeOf(component: Component): Scope {
	return {
		register: cleanup => component.register(cleanup),
		registerDomEvent: (target, type, handler) => component.registerDomEvent(target, type, handler as EventListener),
	};
}

/** Obsidian as the host of the renderer. */
export function obsidianHost(app: App): Host {
	return {
		menu: obsidianMenu,
		notify: text => { new Notice(text); },
		renderMarkdown: (markdown, el, sourcePath, scope) => {
			// What Obsidian draws may own children (embeds, code block processors): they live in a component of their own,
			// which goes when the scope does.
			const owner = new Component();
			owner.load();
			scope.register(() => owner.unload());
			return MarkdownRenderer.render(app, markdown, el, sourcePath, owner);
		},
		icon: (el, name) => setIcon(el, name),
		openTarget: evt => {
			const where = Keymap.isModEvent(evt);
			return where === false ? 'current' : where === true ? 'tab' : where;
		},
		fillDialog: (count, onFill) => { new FillSequenceModal(app, count, onFill).open(); },
		linkSuggest: (el, sourcePath) => { new WikilinkInputSuggest(app, el as HTMLDivElement, sourcePath); },
		noteEditor: {
			enabled: nativeEditorEnabled,
			mount: options => mountNativeCellEditor(app, options),
		},
	};
}
