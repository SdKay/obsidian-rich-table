import { describe, it, expect } from 'vitest';
import { parseTable, parseWorkbook } from '../src/parser';
import { serializeTable, serializeWorkbook } from '../src/serializer';
import { applyStructuralOpV2 } from '../src/operations';
import { parse as yamlParse } from 'yaml';

const body = (text: string) => yamlParse(text.replace(/^---\n/, '').replace(/\n---\n?$/, '')) as Record<string, any>;

const TABLE = `---
version: 2
x_top: { deep: [1, 2] }
title: T
columns:
  - { id: c_a, name: A, x_col: 2 }
  - { id: c_b, name: B }
rows:
  - { id: r_a, x_row: 3, cells: { c_a: one, c_b: two } }
  - { id: r_b, cells: { c_a: three } }
merges:
  - { anchor: r_a.c_a, end: r_a.c_b, x_merge: 4 }
styles:
  - { target: r_a.c_a, bold: true, x_style: 5 }
views:
  - { id: v_1, name: V, type: kanban, kanban: { groupByColId: c_a }, x_view: 7 }
---
`;

describe('a key this build does not know is written back', () => {
	const written = () => body(serializeTable(parseTable(TABLE)));

	it('on the table, a column, a row, a merge, a style and a view', () => {
		const out = written();
		expect(out.x_top).toEqual({ deep: [1, 2] });
		expect(out.columns[0].x_col).toBe(2);
		expect(out.rows[0].x_row).toBe(3);
		expect(out.merges[0].x_merge).toBe(4);
		expect(out.styles[0].x_style).toBe(5);
		expect(out.views[0].x_view).toBe(7);
	});

	it('without adding one to an object that had none', () => {
		const out = written();
		expect(Object.keys(out.columns[1])).toEqual(['id', 'name']);
		expect(Object.keys(out.rows[1])).toEqual(['id', 'cells']);
	});

	it('after the table has been edited', () => {
		const m = parseTable(TABLE);
		applyStructuralOpV2(m, { type: 'insert-row', afterRowId: 'r_a' });
		applyStructuralOpV2(m, { type: 'insert-col', afterColId: 'c_a' });
		applyStructuralOpV2(m, { type: 'set-cell-content', rowId: 'r_b', colId: 'c_a', value: 'edited' } as never);
		const out = body(serializeTable(m));
		expect(out.x_top).toEqual({ deep: [1, 2] });
		expect(out.columns.find((c: any) => c.id === 'c_a').x_col).toBe(2);
		expect(out.rows.find((r: any) => r.id === 'r_a').x_row).toBe(3);
		expect(out.merges[0].x_merge).toBe(4);
	});

	it('loses the unknown keys of a row that is deleted, with the row', () => {
		const m = parseTable(TABLE);
		applyStructuralOpV2(m, { type: 'delete-row', rowId: 'r_a' });
		const out = body(serializeTable(m));
		expect(JSON.stringify(out)).not.toContain('x_row');
	});

	it('never writes the same key twice, and lets the model win over a key it now has', () => {
		const m = parseTable(TABLE);
		m.columns[0]!.name = 'renamed';
		const out = body(serializeTable(m));
		expect(out.columns[0].name).toBe('renamed');
		expect(serializeTable(m).match(/x_col/g)).toHaveLength(1);
	});
});

const BOOK = `---
version: 2
x_book: 1
title: W
active_sheet: s_a
sheets:
  - id: s_a
    name: First
    x_sheet: 2
    columns:
      - { id: c_a, name: A, x_col: 3 }
    rows:
      - { id: r_a, cells: { c_a: one } }
  - id: s_b
    columns:
      - { id: c_a, name: B }
    rows: []
---
`;

describe('in a workbook', () => {
	it('a key on the workbook and on a sheet is written back', () => {
		const out = body(serializeWorkbook(parseWorkbook(BOOK)!));
		expect(out.x_book).toBe(1);
		expect(out.sheets[0].x_sheet).toBe(2);
		expect(out.sheets[0].columns[0].x_col).toBe(3);
	});

	it('what the workbook itself reads is not taken for an unknown key', () => {
		const text = serializeWorkbook(parseWorkbook(BOOK)!);
		for (const key of ['title', 'active_sheet', 'sheets']) expect(text.match(new RegExp(`^${key}:`, 'gm'))).toHaveLength(1);
		const out = body(text);
		expect(Object.keys(out.sheets[0]).filter(k => ['id', 'name', 'tabColor', 'tabTextColor'].includes(k))).toEqual(['id', 'name']);
		expect(text.match(/id: s_a/g)).toHaveLength(1);
	});
});

describe('a cell or formula under a column this table does not have is written back', () => {
	const SRC = `---
version: 2
columns:
  - { id: c_a, name: A }
rows:
  - { id: r_a, cells: { c_a: one, c_gone: stray }, formulas: { c_a: "=1+1", c_gone: "=2+2" } }
---
`;
	it('with its value, on the row it was on', () => {
		const out = body(serializeTable(parseTable(SRC)));
		expect(out.rows[0].cells.c_gone).toBe('stray');
		expect(out.rows[0].formulas.c_gone).toBe('=2+2');
	});

	it('without turning into a column or changing what the table shows', () => {
		const m = parseTable(SRC);
		expect(m.columns.map(c => c.id)).toEqual(['c_a']);
		expect(m.rows[0]!.cells.c_a).toBe('2');
	});

	it('and the column it belongs to is still the one that is written when it exists', () => {
		const out = body(serializeTable(parseTable(SRC)));
		expect(out.rows[0].cells.c_a).toBe('2');
	});

	it('is dropped with its row', () => {
		const m = parseTable(SRC);
		applyStructuralOpV2(m, { type: 'delete-row', rowId: 'r_a' });
		expect(serializeTable(m)).not.toContain('c_gone');
	});
});

describe('what a sheet reads is not kept as an unknown key, or it could never be removed', () => {
	it('a sheet whose name and tab colour are cleared is written without them', () => {
		const wb = parseWorkbook(`---\nversion: 2\nsheets:\n  - id: s_a\n    name: First\n    tabColor: "#ff0000"\n    tabTextColor: "#ffffff"\n    columns:\n      - { id: c_a, name: A }\n    rows: []\n---\n`)!;
		expect(wb.sheets[0]!.extra).toBeUndefined();
		delete wb.sheets[0]!.name; delete wb.sheets[0]!.tabColor; delete wb.sheets[0]!.tabTextColor;
		const text = serializeWorkbook(wb);
		expect(text).not.toContain('First');
		expect(text).not.toContain('tabColor');
	});

	it('the same for what the table reads: a title that is cleared stays cleared', () => {
		const m = parseTable('---\nversion: 2\ntitle: T\ncolumns:\n  - { id: c_a, name: A }\nrows: []\n---\n');
		expect(m.extra).toBeUndefined();
		delete m.title;
		expect(serializeTable(m)).not.toContain('title');
	});
});
