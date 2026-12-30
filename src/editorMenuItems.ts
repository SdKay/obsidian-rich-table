import type { Editor, Menu } from 'obsidian';
import type { MarkdownTableConversionPlan } from '@sdkxyx/rich-table-editor/internal';
import { t } from '@sdkxyx/rich-table-render/internal';
import { noteEditorOf } from './noteEditor';

/** What the entries do, given by the plugin: the menu code only decides which to show and on which editor. */
export interface EditorMenuActions {
	/** Adds the cell-text group when the menu was opened on a cell's text. */
	addHighlight(menu: Menu): void;
	/** Puts an empty rich-table block at the cursor. */
	insert(editor: Editor): void;
	/** What converting the Markdown table at the editor's cursor would do; null when the cursor is not on one. */
	planConversion(editor: Editor): MarkdownTableConversionPlan | null;
	convert(editor: Editor, plan: MarkdownTableConversionPlan): void;
}

/**
 * What a right click in a note adds to Obsidian's menu. The editor the entries act on is the note's: in Live Preview
 * the event is given the editor of the table cell that was clicked (see noteEditorOf), whose "cursor" is a position in
 * that cell's one line.
 */
export function addEditorMenuItems(menu: Menu, given: Editor, info: { editor?: Editor } | null | undefined, actions: EditorMenuActions): void {
	const editor = noteEditorOf(given, info);
	actions.addHighlight(menu);
	menu.addItem(item => item
		.setTitle(t('insertRichTableBlock'))
		.setIcon('table')
		.onClick(() => actions.insert(editor)));

	// Only offered when the cursor is on a Markdown table: unlike inserting a block, this has nothing to do anywhere else,
	// so it stays out of the menu instead of appearing as a no-op.
	const plan = actions.planConversion(editor);
	if (plan) {
		menu.addItem(item => item
			.setTitle(t('convertToRichTable'))
			.setIcon('table')
			.onClick(() => actions.convert(editor, plan)));
	}
}
