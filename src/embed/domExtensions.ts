/**
 * The element helpers the renderer is written against (`createDiv`, `addClass`, `setCssProps`, …). Obsidian puts them on
 * the DOM prototypes at start-up; a page that is not Obsidian has none, so a host installs them once before drawing.
 * Nothing is replaced: if the page already has `addClass`, it is taken to carry the whole set (Obsidian does) and this
 * does nothing.
 */

interface ElementOptions {
	cls?: string | string[];
	text?: string | DocumentFragment;
	attr?: Record<string, string | number | boolean | null | undefined>;
	title?: string;
	type?: string;
	value?: string;
	placeholder?: string;
	href?: string;
	prepend?: boolean;
}
type Options = ElementOptions | string | undefined;

function applyOptions<T extends HTMLElement>(el: T, o: Options): T {
	if (typeof o === 'string') {
		el.className = o;
	} else if (o) {
		if (o.cls) el.className = Array.isArray(o.cls) ? o.cls.join(' ') : o.cls;
		if (o.text !== undefined) {
			if (o.text instanceof DocumentFragment) el.appendChild(o.text);
			else el.textContent = String(o.text);
		}
		if (o.attr) {
			for (const [k, v] of Object.entries(o.attr)) {
				if (v === false || v === null || v === undefined) continue;
				el.setAttribute(k, String(v));
			}
		}
		if (o.title !== undefined) el.setAttribute('title', o.title);
		if (o.type !== undefined) el.setAttribute('type', o.type);
		if (o.value !== undefined) (el as unknown as HTMLInputElement).value = o.value;
		if (o.placeholder !== undefined) el.setAttribute('placeholder', o.placeholder);
		if (o.href !== undefined) el.setAttribute('href', o.href);
	}
	return el;
}

const classesOf = (list: unknown[]) => list.flatMap(c => String(c).split(/\s+/).filter(Boolean));

/** Puts the helpers on the DOM prototypes and the page's globals. Safe to call more than once. */
export function installDomExtensions(win: Window & typeof globalThis = window): void {
	const w = win as unknown as Record<string, unknown>;
	const doc = win.document;
	if (typeof w.activeDocument === 'undefined') w.activeDocument = doc;
	if (typeof w.activeWindow === 'undefined') w.activeWindow = win;

	const proto = win.Element.prototype as unknown as Record<string, unknown>;
	if (proto.addClass) return;

	// Appends to the receiver (or prepends when asked) and returns the new element, so calls can chain off it.
	function createEl(this: Node, tag: string, o?: Options, callback?: (el: HTMLElement) => void): HTMLElement {
		const el = applyOptions(doc.createElement(tag), o);
		if (typeof o === 'object' && o?.prepend) this.insertBefore(el, this.firstChild);
		else this.appendChild(el);
		callback?.(el);
		return el;
	}

	proto.addClass = function (this: Element, ...c: unknown[]) { this.classList.add(...classesOf(c)); };
	proto.removeClass = function (this: Element, ...c: unknown[]) { this.classList.remove(...classesOf(c)); };
	proto.toggleClass = function (this: Element, classes: string | string[], value?: boolean) {
		for (const cls of Array.isArray(classes) ? classes : classesOf([classes])) this.classList.toggle(cls, value);
	};
	proto.hasClass = function (this: Element, cls: string) { return this.classList.contains(cls); };
	proto.createEl = createEl;
	proto.createDiv = function (this: Node, o?: Options, cb?: (el: HTMLElement) => void) { return createEl.call(this, 'div', o, cb); };
	proto.createSpan = function (this: Node, o?: Options, cb?: (el: HTMLElement) => void) { return createEl.call(this, 'span', o, cb); };
	proto.setText = function (this: Element, text: string | DocumentFragment) {
		if (text instanceof DocumentFragment) { this.textContent = ''; this.appendChild(text); } else this.textContent = String(text);
	};
	proto.empty = function (this: Element) { while (this.firstChild) this.removeChild(this.firstChild); };
	proto.appendText = function (this: Element, text: string) { this.appendChild(doc.createTextNode(String(text))); };

	const html = win.HTMLElement.prototype as unknown as Record<string, unknown>;
	html.setCssProps = function (this: HTMLElement, props: Record<string, string>) {
		for (const [k, v] of Object.entries(props)) this.style.setProperty(k, v);
	};

	// The bare factories build a detached element; the renderer builds a whole table detached and swaps it in at once.
	const detached = (tag: string) => (o?: Options, cb?: (el: HTMLElement) => void) => {
		const el = applyOptions(doc.createElement(tag), o);
		cb?.(el);
		return el;
	};
	w.createDiv = detached('div');
	w.createSpan = detached('span');
	w.createEl = (tag: string, o?: Options, cb?: (el: HTMLElement) => void) => detached(tag)(o, cb);
	w.createFragment = (cb?: (frag: DocumentFragment) => void) => {
		const frag = doc.createDocumentFragment();
		cb?.(frag);
		return frag;
	};
	(win.Document.prototype as unknown as Record<string, unknown>).createDiv = function (this: Document, o?: Options, cb?: (el: HTMLElement) => void) {
		return createEl.call(this.body, 'div', o, cb);
	};
	const frag = win.DocumentFragment.prototype as unknown as Record<string, unknown>;
	frag.createEl = createEl;
	frag.createDiv = function (this: Node, o?: Options, cb?: (el: HTMLElement) => void) { return createEl.call(this, 'div', o, cb); };
	frag.createSpan = function (this: Node, o?: Options, cb?: (el: HTMLElement) => void) { return createEl.call(this, 'span', o, cb); };
}
