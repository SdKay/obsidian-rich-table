import type { Host, HostMenu, MenuItemSpec, Scope } from '../host';
import { renderBasicMarkdown } from './basicMarkdown';
import { ICONS } from './icons';

/**
 * A `Host` for a page that is not an app: the browser's DOM and nothing else. A host overrides what its platform does
 * better (its own menu, its own icons, its Markdown engine). Cells are Markdown: without an engine the page draws the
 * small subset in basicMarkdown.ts, which has no maths or code colouring.
 */
export interface DefaultHostOptions {
	/** Draws a cell's Markdown into `el`. Links must come out as `a.internal-link` and `a.external-link`, tasks as
	 *  `input.task-list-item-checkbox`, the way the host contract (hostContract.ts) checks. */
	renderMarkdown?: Host['renderMarkdown'];
	/** Draws a Lucide icon by name into `el`; a name it does not know is left blank. By default the icons the renderer uses are built in (icons.ts). */
	icon?: Host['icon'];
	/** Shows a short message; by default a line at the foot of the page for three seconds. */
	notify?: Host['notify'];
	/** The document menus and messages are drawn in. */
	document?: Document;
}

function createMenu(doc: Document): HostMenu {
	let closeNow: (() => void) | null = null;
	let onHide: (() => void) | null = null;
	let closed = false;
	const items: Array<MenuItemSpec | 'separator'> = [];
	const menu: HostMenu = {
		addItem(spec) { items.push(spec); return menu; },
		addSeparator() { items.push('separator'); return menu; },
		onHide(callback) { onHide = callback; return menu; },
		showAtMouseEvent(evt) {
			const el = doc.createElement('div');
			// The renderer's own floating panel: its look comes from the theme variables, its place from these two.
			el.className = 'bt-cell-panel';
			el.style.setProperty('--bt-cp-left', `${evt.clientX}px`);
			el.style.setProperty('--bt-cp-top', `${evt.clientY}px`);
			const finish = () => {
				if (closed) return;
				closed = true;
				el.remove();
				doc.removeEventListener('mousedown', outside, true);
				doc.removeEventListener('keydown', onKey, true);
				const callback = onHide;
				onHide = null;
				callback?.();
			};
			const outside = (e: MouseEvent) => { if (!el.contains(e.target as Node)) finish(); };
			const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish(); };
			for (const item of items) {
				if (item === 'separator') { el.appendChild(doc.createElement('hr')); continue; }
				const row = doc.createElement('div');
				row.className = 'bt-cp-item';
				row.textContent = (item.checked ? '✓ ' : '') + item.title;
				row.addEventListener('click', () => { item.onClick?.(); finish(); });
				el.appendChild(row);
			}
			doc.body.appendChild(el);
			closeNow = finish;
			// The click that opened the menu is still going; listening from the next turn keeps it from closing the menu.
			doc.defaultView?.setTimeout(() => {
				if (closed) return;
				doc.addEventListener('mousedown', outside, true);
				doc.addEventListener('keydown', onKey, true);
			}, 0);
		},
		hide() { closeNow?.(); },
	};
	return menu;
}

const SVG = 'http://www.w3.org/2000/svg';

/** Puts the Lucide icon `name` into `el` as an svg; one the set does not have leaves `el` empty. Size comes from the page's CSS. */
function drawIcon(doc: Document, el: HTMLElement, name: string): void {
	el.replaceChildren();
	const shapes = Object.prototype.hasOwnProperty.call(ICONS, name) ? ICONS[name] : undefined;
	if (!shapes) return;
	el.dataset.icon = name;
	const svg = doc.createElementNS(SVG, 'svg');
	for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'svg-icon lucide' })) svg.setAttribute(key, value);
	for (const [tag, attrs] of shapes) {
		const shape = doc.createElementNS(SVG, tag);
		for (const [key, value] of Object.entries(attrs)) shape.setAttribute(key, value);
		svg.appendChild(shape);
	}
	el.appendChild(svg);
}

/** A host that only needs the page. */
export function createDefaultHost(options: DefaultHostOptions = {}): Host {
	const doc = options.document ?? document;
	return {
		menu: () => createMenu(doc),
		notify: options.notify ?? (text => {
			const note = doc.createElement('div');
			note.className = 'bt-host-notice';
			note.textContent = text;
			doc.body.appendChild(note);
			doc.defaultView?.setTimeout(() => note.remove(), 3000);
		}),
		renderMarkdown: options.renderMarkdown ?? ((markdown, el) => { renderBasicMarkdown(markdown, el); return Promise.resolve(); }),
		icon: options.icon ?? ((el, name) => drawIcon(doc, el, name)),
	};
}

/** What ends with one table: the page calls `end()` when it removes the table. */
export interface EndableScope extends Scope {
	end(): void;
}

export function createScope(): EndableScope {
	const cleanups: Array<() => void> = [];
	return {
		register: cleanup => { cleanups.push(cleanup); },
		registerDomEvent: (target, type, handler) => {
			target.addEventListener(type, handler as EventListener);
			cleanups.push(() => target.removeEventListener(type, handler as EventListener));
		},
		end: () => { for (const cleanup of cleanups.splice(0).reverse()) cleanup(); },
	};
}
