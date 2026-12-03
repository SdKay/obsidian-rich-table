import { describe, it, expect } from 'vitest';
import type { Editor, Menu } from 'obsidian';
import { addEditorMenuItems, type EditorMenuActions } from '../src/editorMenuItems';

// What a right click in a note adds to Obsidian's menu, given what the `editor-menu` event carries. In Live Preview the
// event is given the editor of the table cell that was clicked (one line, its text); the note's editor is in `info`.
const fake = (name: string) => ({ name }) as unknown as Editor;

function fakeMenu() {
	const items: { title: string; onClick?: () => void }[] = [];
	const menu = { addItem(cb: (i: unknown) => void) {
		const it: { title: string; onClick?: () => void } = { title: '' };
		cb({ setTitle(t: string) { it.title = t; return this; }, setIcon() { return this; }, onClick(f: () => void) { it.onClick = f; return this; } });
		items.push(it); return menu;
	} } as unknown as Menu;
	return { menu, items };
}

function actions(onTable: Editor | null) {
	const calls: string[] = [];
	const a: EditorMenuActions = {
		insert: e => calls.push(`insert@${(e as unknown as { name: string }).name}`),
		planConversion: e => (e === onTable ? { startLine: 2, endLine: 10, blockText: 'x' } : null),
		convert: (e, plan) => calls.push(`convert@${(e as unknown as { name: string }).name}:${plan.startLine}-${plan.endLine}`),
		addHighlight: () => undefined,
	};
	return { a, calls };
}

describe('the items a right click adds in a note', () => {
	it('offers "convert" for a table, asking the note\'s editor and not the table cell\'s own', () => {
		const cell = fake('cell'); const note = fake('note');
		const { menu, items } = fakeMenu(); const { a, calls } = actions(note);
		addEditorMenuItems(menu, cell, { editor: note }, a);
		const convert = items.find(i => /rich-table|convert|转换/i.test(i.title) && !/insert|插入/i.test(i.title));
		expect(convert, 'a convert entry is offered').toBeDefined();
		convert!.onClick!();
		expect(calls, 'and it acts on the note').toEqual(['convert@note:2-10']);
	});
	it('offers no "convert" when the note\'s cursor is not on a table', () => {
		const cell = fake('cell'); const note = fake('note');
		const { menu, items } = fakeMenu(); const { a } = actions(null);
		addEditorMenuItems(menu, cell, { editor: note }, a);
		expect(items).toHaveLength(1);
	});
	it('inserts into the note, not into the table cell', () => {
		const cell = fake('cell'); const note = fake('note');
		const { menu, items } = fakeMenu(); const { a, calls } = actions(null);
		addEditorMenuItems(menu, cell, { editor: note }, a);
		items[0]!.onClick!();
		expect(calls).toEqual(['insert@note']);
	});
	it('uses the editor it is given where the event has no other (Source mode)', () => {
		const only = fake('only');
		const { menu, items } = fakeMenu(); const { a, calls } = actions(only);
		addEditorMenuItems(menu, only, undefined, a);
		items.find(i => items.indexOf(i) === 1)!.onClick!();
		expect(calls).toEqual(['convert@only:2-10']);
	});
});
