/**
 * What the renderer needs from the program it runs in, and nothing else. The renderer imports no host's API: it is given
 * a `Host` and asks it. A host is Obsidian, a web view, a plain page. Every member below is there because the renderer
 * calls it; add one only with a call that needs it.
 *
 * The comments are the contract. A signature alone says there is a menu; it does not say that the menu tells you when it
 * has gone, and the renderer cannot work if it does not.
 */

/**
 * What ends with one table. A table is drawn many times, in many places, and each drawing has its own scope, so it is
 * given alongside the host and never part of it.
 */
export interface Scope {
	/** Runs `cleanup` when the scope ends. The renderer relies on it: a listener left on the document outlives its table. */
	register(cleanup: () => void): void;
	/** Adds a listener to the document, removed when the scope ends. */
	registerDomEvent<K extends keyof DocumentEventMap>(target: Document, type: K, handler: (evt: DocumentEventMap[K]) => void): void;
}

export interface MenuItemSpec {
	title: string;
	/** A Lucide icon name; one the host does not know is left blank, not an error. */
	icon?: string;
	checked?: boolean;
	/** Absent for an entry that only shows something; choosing it still closes the menu. */
	onClick?: () => void;
}

/**
 * A menu the renderer builds and shows once.
 *
 * - Choosing an item runs its `onClick`, then closes the menu.
 * - `onHide` runs exactly once when the menu has closed, whatever closed it: an item, a click outside, Escape, `hide()`.
 *   The renderer holds the pointer's hover state until it runs; a host that never calls it leaves the table stuck.
 * - `onHide` keeps one callback: a second call replaces the first.
 * - `hide()` on a menu that is already closed does nothing.
 */
export interface HostMenu {
	addItem(item: MenuItemSpec): HostMenu;
	addSeparator(): HostMenu;
	onHide(callback: () => void): HostMenu;
	/** Shows the menu at the pointer of `evt`. */
	showAtMouseEvent(evt: MouseEvent): void;
	hide(): void;
}

/** Where a click on a link asks to open its target. A click with no modifier is `current`. */
export type OpenTarget = 'current' | 'tab' | 'split' | 'window';

export interface NoteEditorOptions {
	/** Where the editor is drawn; it fills it. */
	container: HTMLElement;
	/** The editor goes with this scope if it is not destroyed first. */
	scope: Scope;
	sourcePath: string;
	value: string;
	/** A key the cell takes over from the editor; the editor does not act on it itself. */
	onKey: (key: 'Enter' | 'Escape' | 'Tab' | 'Shift-Tab') => void;
	onChange?: (value: string) => void;
}

/** An editor the host draws into a cell, with the host's own completions. */
export interface NoteEditor {
	/** The element holding the editor, for telling whether focus is still inside it. */
	readonly dom: HTMLElement;
	getValue(): string;
	focus(): void;
	/** Selects all text, or puts the caret at the end. */
	select(all: boolean): void;
	destroy(): void;
}

/**
 * What the program the renderer runs in provides. It holds nothing that belongs to one table, so one host serves every
 * table drawn in it; what is per table is the `Scope`, passed next to it.
 */
export interface Host {
	/** A new menu. */
	menu(): HostMenu;
	/** Shows a short message to the user. No result, nothing to close. */
	notify(text: string): void;
	/**
	 * Draws `markdown` into `el` the way the host draws a note, for as long as `scope` lasts. What it makes must carry the
	 * classes and attributes the renderer looks for in it: `a.internal-link`, `a.external-link`, `data-href` and
	 * `input.task-list-item-checkbox`. Syntax the host does not draw may come out as the text it was written as.
	 */
	renderMarkdown(markdown: string, el: HTMLElement, sourcePath: string, scope: Scope): Promise<void>;
	/** Puts the icon `name` (a Lucide name) into `el`. */
	icon(el: HTMLElement, name: string): void;

	/**
	 * Where a click with these modifiers asks to open, for the links the table draws itself (the jump from a row to the
	 * place it came from). A link inside a cell's markdown is the host's own to follow, as the host drew it. Without this
	 * every open is `current`.
	 */
	openTarget?(evt: MouseEvent): OpenTarget;

	/** Asks how to fill `count` cells and hands the finished values to `onFill`. Without it the table offers no fill dialog. */
	fillDialog?(count: number, onFill: (values: string[]) => void): void;
	/** Offers link completions in a text cell's editor `el`. Without it the cell is plain text. */
	linkSuggest?(el: HTMLElement, sourcePath: string): void;
	/**
	 * Edits a text cell in the host's own note editor. `enabled()` says whether the user wants it; `mount` returns null
	 * when it cannot be built, and the renderer then uses its own editor.
	 */
	noteEditor?: {
		enabled(): boolean;
		mount(options: NoteEditorOptions): NoteEditor | null;
	};
}

