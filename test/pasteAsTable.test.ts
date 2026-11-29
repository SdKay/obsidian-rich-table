import { describe, it, expect } from 'vitest';
import { buildTableFromPaste } from '../src/convertMarkdownTable';

describe('a pasted table becomes a table of its own', () => {
	it('takes the first row as the column names and the rest as rows', () => {
		const m = buildTableFromPaste({ values: [['A', 'B'], ['1', '2'], ['3', '4']], merges: [] });
		expect(m.columns.map(c => c.name)).toEqual(['A', 'B']);
		expect(m.rows.map(r => Object.values(r.cells))).toEqual([['1', '2'], ['3', '4']]);
		expect(m.merges).toEqual([]);
	});

	it('keeps a column the header row has no name for', () => {
		const m = buildTableFromPaste({ values: [['A'], ['1', '2', '3']], merges: [] });
		expect(m.columns.map(c => c.name)).toEqual(['A', '', '']);
		expect(Object.values(m.rows[0]!.cells)).toEqual(['1', '2', '3']);
	});

	it('fills what a short row lacks with nothing', () => {
		const m = buildTableFromPaste({ values: [['A', 'B'], ['1']], merges: [] });
		expect(Object.values(m.rows[0]!.cells)).toEqual(['1', '']);
	});

	it('keeps the merges of the data rows, moved up by the row that became the header', () => {
		const m = buildTableFromPaste({ values: [['A', 'B'], ['x', 'y'], ['x', 'z']], merges: [{ r1: 1, c1: 0, r2: 2, c2: 0 }] });
		expect(m.merges).toEqual([{ anchor: `${m.rows[0]!.id}.${m.columns[0]!.id}`, end: `${m.rows[1]!.id}.${m.columns[0]!.id}` }]);
	});

	it('drops a merge that reaches the header row', () => {
		const m = buildTableFromPaste({ values: [['A', 'B'], ['x', 'y']], merges: [{ r1: 0, c1: 0, r2: 1, c2: 0 }, { r1: 0, c1: 0, r2: 0, c2: 1 }] });
		expect(m.merges).toEqual([]);
	});

	it('gives every row and column its own id', () => {
		const m = buildTableFromPaste({ values: [['A', 'B', 'C'], ['1', '2', '3'], ['4', '5', '6']], merges: [] });
		expect(new Set([...m.columns.map(c => c.id), ...m.rows.map(r => r.id)]).size).toBe(5);
	});

	it('gives the theme to the table when there is one', () => {
		expect(buildTableFromPaste({ values: [['A'], ['1']], merges: [] }, 'grid').theme).toBe('grid');
	});
});

import { pastedTable } from '../src/editorPaste';

describe('the table a clipboard holds', () => {
	it('reads a Markdown table when there is no HTML one', () => {
		expect(pastedTable({ html: '', text: '| A | B |\n|---|---|\n| 1 | 2 |' })).toEqual({ values: [['A', 'B'], ['1', '2']], merges: [] });
	});

	// An HTML table needs a DOM, so it is covered by the browser tests (paste-table.spec.ts).

	it.each([['', ''], ['', 'just a sentence'], ['<p>hello</p>', 'hello'], ['', '| lonely pipes |']])('finds no table in %j / %j', (html, text) => {
		expect(pastedTable({ html, text })).toBeNull();
	});
});
