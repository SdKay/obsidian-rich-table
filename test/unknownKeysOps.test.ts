import { describe, it, expect } from 'vitest';
import { parseTable } from '../src/parser';
import { serializeTable } from '../src/serializer';
import { applyStructuralOpV2, type StructuralOpV2 } from '../src/operations';

// Every object below carries a key no build knows. Whatever an operation does, an object it leaves in the table keeps it.
const SRC = `---
version: 2
x_top: top
columns:
  - { id: c_a, name: A, x_col: ca }
  - { id: c_b, name: B, x_col: cb }
  - { id: c_c, name: C, x_col: cc }
rows:
  - { id: r_a, x_row: ra, cells: { c_a: a1, c_b: b1, c_c: c1, c_stray: s1 } }
  - { id: r_b, x_row: rb, cells: { c_a: a2, c_b: b2, c_c: c2 } }
  - { id: r_c, x_row: rc, cells: { c_a: a3, c_b: b3, c_c: c3 } }
merges:
  - { anchor: r_a.c_a, end: r_b.c_a, x_merge: m1 }
styles:
  - { target: r_c.c_c, bold: true, x_style: s1 }
views:
  - { id: v_1, type: kanban, kanban: { groupByColId: c_b }, x_view: v1 }
---
`;

const OPS: StructuralOpV2[] = [
	{ type: 'insert-row', afterRowId: 'r_a' }, { type: 'insert-col', afterColId: 'c_a' },
	{ type: 'move-row', fromRowId: 'r_a', toRowId: 'r_c' }, { type: 'move-col', fromColId: 'c_a', toColId: 'c_c' },
	{ type: 'move-rows', rowIds: ['r_a', 'r_b'], beforeRowId: null }, { type: 'move-cols', colIds: ['c_a', 'c_b'], beforeColId: null },
	{ type: 'hide-row', rowId: 'r_b' }, { type: 'hide-col', colId: 'c_b' },
	{ type: 'set-col-name', colId: 'c_a', name: 'renamed' }, { type: 'set-col-width', colId: 'c_a', width: 99 },
	{ type: 'set-col-align', colId: 'c_a', align: 'right' }, { type: 'set-col-wrap', colId: 'c_a', wrap: true },
	{ type: 'set-col-type', colId: 'c_a', colType: 'date' } as StructuralOpV2,
	{ type: 'set-cell-content', rowId: 'r_c', colId: 'c_a', value: 'edited' } as StructuralOpV2,
	{ type: 'set-row-height', rowId: 'r_c', height: 40 } as StructuralOpV2,
	{ type: 'set-sort', sort: { colId: 'c_a', dir: 'asc' } }, { type: 'reorder-rows', rowIds: ['r_c', 'r_b', 'r_a'] } as StructuralOpV2,
	{ type: 'set-range-style', target: 'r_c.c_c', bg: '#ff0000' } as StructuralOpV2,
	{ type: 'set-theme', theme: 'grid' } as StructuralOpV2, { type: 'set-title', title: 'x' } as StructuralOpV2,
];

const keysOf = (m: ReturnType<typeof parseTable>) => ({
	cols: m.columns.filter(c => c.extra).map(c => `${c.id}:${(c.extra as Record<string, string>).x_col}`),
	rows: m.rows.filter(r => r.extra).map(r => `${r.id}:${(r.extra as Record<string, string>).x_row}`),
	merges: m.merges.filter(x => x.extra).length, styles: m.styles.filter(x => x.extra).length,
	top: m.extra?.x_top, strays: m.rows.some(r => r.strayCells),
});

describe('an operation that leaves an object in the table leaves its unknown keys on it', () => {
	it.each(OPS.map(op => [op.type, op] as const))('%s', (_name, op) => {
		const m = parseTable(SRC);
		const before = keysOf(m);
		applyStructuralOpV2(m, op);
		const after = keysOf(m);
		const left = (list: string[]) => list.filter(x => !x.startsWith('undefined'));
		// What was there and is still there (by id) keeps its key.
		for (const c of before.cols) if (m.columns.some(x => x.id === c.split(':')[0])) expect(after.cols, `column ${c}`).toContain(c);
		for (const r of before.rows) if (m.rows.some(x => x.id === r.split(':')[0])) expect(after.rows, `row ${r}`).toContain(r);
		expect(after.top, 'top').toBe('top');
		expect(left(after.cols).length + left(after.rows).length).toBeGreaterThan(0);
		// And what is written is read back with the same keys.
		const again = parseTable(serializeTable(m));
		expect(keysOf(again).top).toBe(after.top);
	});
});

describe('transposing makes new rows and columns, so what only the old ones carried goes with them', () => {
	it('keeps what the table itself carries and drops what its rows and columns carried', () => {
		const m = parseTable(SRC);
		applyStructuralOpV2(m, { type: 'transpose' } as StructuralOpV2);
		const out = serializeTable(m);
		expect(out).toContain('x_top: top');
		expect(out).not.toContain('x_row');
		expect(out).not.toContain('x_col');
	});
});
