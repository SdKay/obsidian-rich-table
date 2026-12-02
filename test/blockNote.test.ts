import { describe, it, expect } from 'vitest';
import { spliceBlock } from '../src/blockSplice';
import type { BlockLines, BlockNote } from '../src/blockNote';

/**
 * What any `BlockNote` must do, checked on a note kept as plain text: the second implementation of the interface, and
 * the one a host with no Obsidian would write. A host passes when each of these holds for its own note.
 */
function textNote(initial: string): { note: BlockNote; text: () => string; gone: () => void } {
	let content: string | null = initial;
	const find = (): BlockLines | null => {
		if (content === null) return null;
		const lines = content.split('\n');
		const lineStart = lines.findIndex(l => l.trimStart().startsWith('```rich-table'));
		if (lineStart < 0) return null;
		const lineEnd = lines.findIndex((l, i) => i > lineStart && l.trimStart().startsWith('```'));
		return { lineStart, lineEnd };
	};
	return {
		note: {
			path: 'n.md',
			where: find,
			replace: async (lines, text) => {
				if (content === null) return 'gone';
				content = spliceBlock(content, lines.lineStart, lines.lineEnd, text);
				return 'written';
			},
		},
		text: () => content ?? '',
		gone: () => { content = null; },
	};
}

const NOTE = 'before\n```rich-table\nold\n```\nafter';

describe('a note a block is written in', () => {
	it('says where the block is, counted from the opening fence to the closing one', () => {
		expect(textNote(NOTE).note.where()).toEqual({ lineStart: 1, lineEnd: 3 });
	});

	it('replaces what is between the fences and leaves every other line', async () => {
		const n = textNote(NOTE);
		expect(await n.note.replace(n.note.where()!, 'new\nlines\n')).toBe('written');
		expect(n.text()).toBe('before\n```rich-table\nnew\nlines\n```\nafter');
	});

	it('moves the answer of where() when the block grows, so a second write lands on the same block', async () => {
		const n = textNote(NOTE);
		await n.note.replace(n.note.where()!, 'a\nb\nc\n');
		expect(n.note.where()).toEqual({ lineStart: 1, lineEnd: 5 });
		await n.note.replace(n.note.where()!, 'z\n');
		expect(n.text()).toBe('before\n```rich-table\nz\n```\nafter');
	});

	it('keeps a block under a list item at the indent of its fence', async () => {
		const n = textNote('- item\n  ```rich-table\n  old\n  ```');
		await n.note.replace(n.note.where()!, 'new\n');
		expect(n.text()).toBe('- item\n  ```rich-table\n  new\n  ```');
	});

	it('does not find a block that has left the note, and says gone when asked to write to one', async () => {
		const n = textNote(NOTE);
		const lines = n.note.where()!;
		n.gone();
		expect(n.note.where()).toBeNull();
		expect(await n.note.replace(lines, 'x\n')).toBe('gone');
	});
});
