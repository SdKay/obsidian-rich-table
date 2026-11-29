import { describe, it, expect } from 'vitest';
import { applyStructuralOpV2 } from '../src/operations';
import type { TableModelV2 } from '../src/model';

const base = (): TableModelV2 => ({
	version: 2,
	columns: [{ id: 'c_a', name: 'A' }, { id: 'c_b', name: 'B' }],
	rows: [{ id: 'r_1', cells: {} }, { id: 'r_2', cells: {} }],
	merges: [], styles: [],
} as unknown as TableModelV2);

const paste = (merges: { r1: number; c1: number; r2: number; c2: number }[], values = [['H1', 'H2'], ['a', 'b'], ['c', 'd'], ['e', 'f']]) => {
	const m = base();
	applyStructuralOpV2(m, { type: 'paste-values-with-header', anchorColId: 'c_a', values, merges });
	return m;
};

describe('pasting a whole table onto the header keeps the merges of its data rows', () => {
	it('moves a merge up by the header row it no longer has', () => {
		const m = paste([{ r1: 1, c1: 0, r2: 2, c2: 0 }]);
		expect(m.merges).toEqual([{ anchor: `${m.rows[0]!.id}.c_a`, end: `${m.rows[1]!.id}.c_a` }]);
	});

	it('keeps a merge across columns, and a block across both', () => {
		const m = paste([{ r1: 2, c1: 0, r2: 3, c2: 1 }]);
		expect(m.merges).toEqual([{ anchor: `${m.rows[1]!.id}.c_a`, end: `${m.rows[2]!.id}.c_b` }]);
	});

	it('grows the rows a merge needs, and the columns', () => {
		const m = paste([{ r1: 3, c1: 1, r2: 3, c2: 2 }], [['H1', 'H2', 'H3'], ['a', 'b', 'c'], ['d', 'e', 'f'], ['g', 'h', 'i']]);
		expect(m.rows).toHaveLength(3);
		expect(m.columns).toHaveLength(3);
		expect(m.merges).toEqual([{ anchor: `${m.rows[2]!.id}.c_b`, end: `${m.rows[2]!.id}.${m.columns[2]!.id}` }]);
	});

	it('drops a merge that touches the row that becomes the header', () => {
		expect(paste([{ r1: 0, c1: 0, r2: 1, c2: 0 }]).merges).toEqual([]);
		expect(paste([{ r1: 0, c1: 0, r2: 0, c2: 1 }]).merges).toEqual([]);
	});

	it('keeps the others when one is dropped', () => {
		const m = paste([{ r1: 0, c1: 0, r2: 0, c2: 1 }, { r1: 2, c1: 1, r2: 3, c2: 1 }]);
		expect(m.merges).toEqual([{ anchor: `${m.rows[1]!.id}.c_b`, end: `${m.rows[2]!.id}.c_b` }]);
	});

	it('replaces a merge that was already there where the new one lands, and leaves the others', () => {
		const m = base();
		m.merges.push({ anchor: 'r_1.c_a', end: 'r_2.c_a' }, { anchor: 'r_1.c_b', end: 'r_2.c_b' });
		applyStructuralOpV2(m, { type: 'paste-values-with-header', anchorColId: 'c_a', values: [['H1', 'H2'], ['a', 'b'], ['c', 'd']], merges: [{ r1: 1, c1: 1, r2: 2, c2: 1 }] });
		expect(m.merges).toEqual([
			{ anchor: 'r_1.c_a', end: 'r_2.c_a' },
			{ anchor: 'r_1.c_b', end: 'r_2.c_b' },
		]);
	});

	it('replaces an existing merge that only partly overlaps the new one', () => {
		const m = base();
		m.merges.push({ anchor: 'r_1.c_a', end: 'r_2.c_b' });
		applyStructuralOpV2(m, { type: 'paste-values-with-header', anchorColId: 'c_a', values: [['H1', 'H2'], ['a', 'b'], ['c', 'd']], merges: [{ r1: 1, c1: 1, r2: 2, c2: 1 }] });
		expect(m.merges).toEqual([{ anchor: 'r_1.c_b', end: 'r_2.c_b' }]);
	});

	it('pastes with no merges as before', () => {
		const m = base();
		applyStructuralOpV2(m, { type: 'paste-values-with-header', anchorColId: 'c_a', values: [['H1'], ['a']] });
		expect(m.merges).toEqual([]);
		expect(m.columns[0]!.name).toBe('H1');
	});
});
