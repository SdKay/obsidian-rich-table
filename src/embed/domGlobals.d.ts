// The element helpers the renderer is written against, declared for a build that has no `obsidian` types. They are
// installed at run time by domExtensions.ts (or by Obsidian itself). Only what the renderer calls is listed.
interface DomElementCreateInfo {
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

interface Element {
	addClass(...classes: string[]): void;
	removeClass(...classes: string[]): void;
	toggleClass(classes: string | string[], value?: boolean): void;
	hasClass(cls: string): boolean;
	createEl<K extends keyof HTMLElementTagNameMap>(tag: K, o?: DomElementCreateInfo | string, callback?: (el: HTMLElementTagNameMap[K]) => void): HTMLElementTagNameMap[K];
	createDiv(o?: DomElementCreateInfo | string, callback?: (el: HTMLDivElement) => void): HTMLDivElement;
	createSpan(o?: DomElementCreateInfo | string, callback?: (el: HTMLSpanElement) => void): HTMLSpanElement;
	setText(text: string | DocumentFragment): void;
	empty(): void;
	appendText(text: string): void;
}

interface DocumentFragment {
	createEl<K extends keyof HTMLElementTagNameMap>(tag: K, o?: DomElementCreateInfo | string, callback?: (el: HTMLElementTagNameMap[K]) => void): HTMLElementTagNameMap[K];
	createDiv(o?: DomElementCreateInfo | string, callback?: (el: HTMLDivElement) => void): HTMLDivElement;
	createSpan(o?: DomElementCreateInfo | string, callback?: (el: HTMLSpanElement) => void): HTMLSpanElement;
}

interface HTMLElement {
	setCssProps(props: Record<string, string>): void;
}

declare const activeDocument: Document;
declare const activeWindow: Window & typeof globalThis;
declare function createEl<K extends keyof HTMLElementTagNameMap>(tag: K, o?: DomElementCreateInfo | string, callback?: (el: HTMLElementTagNameMap[K]) => void): HTMLElementTagNameMap[K];
declare function createDiv(o?: DomElementCreateInfo | string, callback?: (el: HTMLDivElement) => void): HTMLDivElement;
declare function createSpan(o?: DomElementCreateInfo | string, callback?: (el: HTMLSpanElement) => void): HTMLSpanElement;
declare function createFragment(callback?: (frag: DocumentFragment) => void): DocumentFragment;
