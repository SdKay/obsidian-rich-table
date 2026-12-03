import type { CtrlColButtonId, CtrlColScenario } from './model';

/**
 * What a block reads of the user's settings. Every member is a function so that each value is asked for when it is
 * needed and never kept: some are read when an event happens (a click, a key), long after the block was drawn, and must
 * follow a change of the setting at once. A property would invite `const { singleClickEdit } = settings`, which keeps one.
 */
export interface BlockSettings {
	/** The theme setting as the user left it; the theme a table names may no longer exist, and this is what it falls back to. */
	themeSetting(): string;
	/** The theme a table made now gets, with the setting resolved to a theme that exists. */
	newTableTheme(): string | undefined;
	/** A single click opens a cell for editing (otherwise a double click does). */
	singleClickEdit(): boolean;
	/** A table in Reading view may be edited. */
	allowReadingViewEdit(): boolean;
	/** The toolbar buttons the user hid, for this kind of table. */
	hiddenCtrlColButtons(scenario: CtrlColScenario): readonly CtrlColButtonId[];
}

/** Which kind of view a block is drawn in: a page that is only read, or one that can be edited in place. */
export type Surface = 'reading' | 'live';
