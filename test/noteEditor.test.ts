import { describe, it, expect } from 'vitest';
import type { Editor } from 'obsidian';
import { noteEditorOf } from '../src/noteEditor';

const editor = (name: string) => ({ name }) as unknown as Editor;

// In Live Preview a Markdown table is a widget whose cells each hold a small editor of their own, and the
// `editor-menu` event is given that one: a single line of the cell's text. The note's own editor comes with the event
// as `info.editor`; anything that asks "where in the note is the cursor" has to ask that one.
describe('the editor that holds the note', () => {
	it('is the one the event carries in `info`, not the cell\'s own that the event is given first', () => {
		const cell = editor('cell'); const note = editor('note');
		expect(noteEditorOf(cell, { editor: note })).toBe(note);
	});
	it('is the editor given when `info` has none (a note view without one, a pane that is not a note)', () => {
		const given = editor('given');
		expect(noteEditorOf(given, {})).toBe(given);
		expect(noteEditorOf(given, null)).toBe(given);
		expect(noteEditorOf(given, undefined)).toBe(given);
	});
	it('is the editor given when it is already the note\'s (Source mode)', () => {
		const same = editor('same');
		expect(noteEditorOf(same, { editor: same })).toBe(same);
	});
});
