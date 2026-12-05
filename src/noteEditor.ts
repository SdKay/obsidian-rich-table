import type { Editor } from 'obsidian';

/**
 * The editor that holds the note, from what an `editor-menu` event carries.
 *
 * In Live Preview a Markdown table is a widget whose cells each hold a small editor of their own, and the event is
 * given that one: one line, the cell's text, with its own cursor. The note's editor is `info.editor`. Whatever asks
 * where in the note the cursor is, or reads the note's lines, has to ask that one.
 */
export function noteEditorOf(given: Editor, info: { editor?: Editor } | null | undefined): Editor {
	return info?.editor ?? given;
}
