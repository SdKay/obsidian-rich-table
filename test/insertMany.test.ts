import { describe, it, expect } from 'vitest';
import { applyStructuralOpV2, MAX_INSERT_COUNT } from '../src/operations';
import type { TableModelV2 } from '../src/model';

const base = (): TableModelV2 => ({
	version: 2,
	columns: [{ id: 'c_a', name: 'A' }, { id: 'c_b', name: 'B' }],
	rows: [{ id: 'r_1', cells: { c_a: '1' } }, { id: 'r_2', cells: { c_a: '2' } }],
	merges: [], styles: [],
} as unknown as TableModelV2);

const ids = (m: TableModelV2) => m.rows.map(r => r.id);
const colIds = (m: TableModelV2) => m.columns.map(c => c.id);
const apply = (m: TableModelV2, op: Parameters<typeof applyStructuralOpV2>[1]): TableModelV2 => { applyStructuralOpV2(m, op); return m; };

describe('inserting several rows or columns at once', () => {
	it('puts n rows after the named row, in one step', () => {
		const m = apply(base(), { type: 'insert-row', afterRowId: 'r_1', count: 3 });
		expect(m.rows).toHaveLength(5);
		expect(ids(m)[0]).toBe('r_1');
		expect(ids(m)[4]).toBe('r_2');
		expect(new Set(ids(m)).size).toBe(5);
	});

	it('puts them at the top when there is no row to follow', () => {
		const m = apply(base(), { type: 'insert-row', afterRowId: null, count: 2 });
		expect(ids(m).slice(2)).toEqual(['r_1', 'r_2']);
		expect(m.rows[0]!.cells).toEqual({});
	});

	it('inserts one when no count is given', () => {
		expect(apply(base(), { type: 'insert-row', afterRowId: null }).rows).toHaveLength(3);
		expect(apply(base(), { type: 'insert-col', afterColId: null }).columns).toHaveLength(3);
	});

	it('puts n columns after the named column, with distinct ids', () => {
		const m = apply(base(), { type: 'insert-col', afterColId: 'c_a', count: 4 });
		expect(m.columns).toHaveLength(6);
		expect(colIds(m)[0]).toBe('c_a');
		expect(colIds(m)[5]).toBe('c_b');
		expect(new Set(colIds(m)).size).toBe(6);
	});

	it('gives every new row the alignment the row above has set for itself', () => {
		const m0 = base();
		m0.styles.push({ target: 'r_1.c_a', align: 'right' });
		const m = apply(m0, { type: 'insert-row', afterRowId: 'r_1', count: 2 });
		const [a, b] = [m.rows[1]!.id, m.rows[2]!.id];
		expect(m.styles.filter(s => s.align === 'right').map(s => s.target).sort()).toEqual([`${a}.c_a`, `${b}.c_a`, 'r_1.c_a'].sort());
	});

	it.each([0, -3, NaN, 1.5, Infinity])('takes %s as one', count => {
		expect(apply(base(), { type: 'insert-row', afterRowId: null, count }).rows).toHaveLength(3);
		expect(apply(base(), { type: 'insert-col', afterColId: null, count }).columns).toHaveLength(3);
	});

	it('stops at the most it will insert in one go', () => {
		expect(apply(base(), { type: 'insert-row', afterRowId: null, count: MAX_INSERT_COUNT + 50 }).rows).toHaveLength(2 + MAX_INSERT_COUNT);
	});
});
