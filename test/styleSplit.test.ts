import { describe, it, expect } from 'vitest';
import { applyStructuralOpV2 } from '../src/operations';
import { resolveStylesV2, resolveHeaderStylesV2 } from '../src/styleTarget';
import { mustSplitForClearing } from '../src/styleSplitPlan';
import type { TableModelV2 } from '../src/model';

const ROWS = ['r_1', 'r_2', 'r_3'], COLS = ['c_a', 'c_b'];
const table = (styles: unknown[]): TableModelV2 => ({
	version: 2,
	columns: COLS.map(id => ({ id, name: id })),
	rows: ROWS.map(id => ({ id, cells: {} })),
	merges: [], styles,
}) as unknown as TableModelV2;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

/** Every cell, as its resolved style. */
function snapshot(m: TableModelV2): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const c of COLS) {
		out[`header.${c}`] = resolveHeaderStylesV2(m.styles, c, m);
		for (const r of ROWS) out[`${r}.${c}`] = resolveStylesV2(m.styles, r, c, m);
	}
	return out;
}

const RULES: [string, Record<string, unknown>][] = [
	['a whole column', { target: 'c_a', bg: '#aaaaaa', bold: true, align: 'right', size: 14, color: '#111111', italic: true }],
	['a whole row', { target: 'r_2', bg: '#aaaaaa', bold: true, align: 'center' }],
	['a column range', { target: 'c_a:c_b', bg: '#aaaaaa', size: 12 }],
	['a row range', { target: 'r_1:r_3', bg: '#aaaaaa', italic: true }],
	['a rectangle', { target: 'r_1.c_a:r_3.c_b', bg: '#aaaaaa', bold: true, align: 'left' }],
];

describe('splitting a range rule around one cell', () => {
	it.each(RULES)('%s: every other cell keeps what it had, and the excluded cell loses the rule', (_name, rule) => {
		const m = table([rule]);
		const before = snapshot(m);
		applyStructuralOpV2(m, { type: 'split-range-style', rangeTarget: rule.target as string, excludeRowId: 'r_2', excludeColId: 'c_a' });
		const after = snapshot(m);
		for (const key of Object.keys(before)) {
			if (key === 'r_2.c_a') expect(after[key], key).toEqual({});
			else expect(after[key], key).toEqual(before[key]);
		}
	});

	it('keeps a style a rule carries on keys this build does not know', () => {
		const m = table([{ target: 'c_a', bg: '#aaaaaa', extra: { x_note: 1 } }]);
		applyStructuralOpV2(m, { type: 'split-range-style', rangeTarget: 'c_a', excludeRowId: 'r_2', excludeColId: 'c_a' });
		expect(m.styles.filter(s => s.extra?.x_note === 1).length).toBeGreaterThan(0);
	});

	it('gives each cell its own copy of what the rule held on keys this build does not know', () => {
		const m = table([{ target: 'c_a', bg: '#aaaaaa', extra: { x_note: { n: 1 } } }]);
		applyStructuralOpV2(m, { type: 'split-range-style', rangeTarget: 'c_a', excludeRowId: 'r_2', excludeColId: 'c_a' });
		const copies = m.styles.filter(s => s.extra?.x_note);
		expect(copies.length).toBeGreaterThan(1);
		expect(copies[0]!.extra).not.toBe(copies[1]!.extra);
	});

	it('leaves what a cell\'s own rule already says, and fills in only what it left unset', () => {
		const m = table([{ target: 'c_a', bg: '#aaaaaa', bold: true }, { target: 'r_1.c_a', bg: '#ff0000' }]);
		applyStructuralOpV2(m, { type: 'split-range-style', rangeTarget: 'c_a', excludeRowId: 'r_2', excludeColId: 'c_a' });
		expect(m.styles.find(s => s.target === 'r_1.c_a')).toMatchObject({ bg: '#ff0000', bold: true });
	});

	it('a rule that does not exist leaves the table as it was', () => {
		const m = table([{ target: 'c_a', bg: '#aaaaaa' }]);
		const before = clone(m.styles);
		applyStructuralOpV2(m, { type: 'split-range-style', rangeTarget: 'c_b', excludeRowId: 'r_1', excludeColId: 'c_b' });
		expect(m.styles).toEqual(before);
	});
});

describe('whether a cell must be split out of the rules around it', () => {
	const col = { target: 'c_a', bg: '#aaaaaa', color: '#222222', size: 14, bold: true };

	it('is not needed to set a value, to switch bold or italic off, or to change nothing', () => {
		const m = table([col]);
		expect(mustSplitForClearing(m, 'r_1', 'c_a', { bg: '#ff0000', color: '#222222', size: 14, bold: null, italic: null })).toBe(false);
		expect(mustSplitForClearing(m, 'r_1', 'c_a', { bg: '#aaaaaa', color: '#222222', size: 14, bold: false, italic: null })).toBe(false);
		expect(mustSplitForClearing(m, 'r_1', 'c_a', { bg: '#aaaaaa', color: '#222222', size: 14, bold: null, italic: null })).toBe(false);
	});

	it('is needed to drop a background, a text colour or a size a wider rule gives', () => {
		const m = table([col]);
		expect(mustSplitForClearing(m, 'r_1', 'c_a', { bg: null, color: '#222222', size: 14, bold: null, italic: null })).toBe(true);
		expect(mustSplitForClearing(m, 'r_1', 'c_a', { bg: '#aaaaaa', color: null, size: 14, bold: null, italic: null })).toBe(true);
		expect(mustSplitForClearing(m, 'r_1', 'c_a', { bg: '#aaaaaa', color: '#222222', size: null, bold: null, italic: null })).toBe(true);
	});

	it('is not needed to drop what no wider rule gives', () => {
		const m = table([{ target: 'c_a', bold: true }]);
		expect(mustSplitForClearing(m, 'r_1', 'c_a', { bg: null, color: null, size: null, bold: null, italic: null })).toBe(false);
	});

	it('does not count the cell\'s own rule as a wider rule', () => {
		const m = table([{ target: 'r_1.c_a', bg: '#aaaaaa' }]);
		expect(mustSplitForClearing(m, 'r_1', 'c_a', { bg: null, color: null, size: null, bold: null, italic: null })).toBe(false);
	});
});

describe('what Apply does to a cell under a wider rule, op by op', () => {
	/** The ops the panel's Apply would send, run against the model. */
	async function applyPanel(m: TableModelV2, rowIdx: number, colIdx: number, panel: [string | null, string | null, number | null, boolean | null, boolean | null]): Promise<void> {
		const { buildCellStyleContext } = await import('../src/renderCellStyle');
		const run = (op: Parameters<typeof applyStructuralOpV2>[1]) => { applyStructuralOpV2(m, op); };
		buildCellStyleContext(rowIdx, colIdx, m, run as never).applyStyle(...panel);
	}
	const other = (m: TableModelV2) => resolveStylesV2(m.styles, 'r_2', 'c_a', m);

	it('turning bold off for one cell leaves the rest of the column bold', async () => {
		const m = table([{ target: 'c_a', bg: '#aaaaaa', bold: true }]);
		await applyPanel(m, 1, 0, ['#aaaaaa', null, null, false, null]);
		expect(resolveStylesV2(m.styles, 'r_1', 'c_a', m)).toMatchObject({ bg: '#aaaaaa', bold: false });
		expect(other(m)).toMatchObject({ bg: '#aaaaaa', bold: true });
		expect(m.styles.find(s => s.target === 'c_a')).toBeDefined();
	});

	it('leaving bold as no opinion keeps the cell bold from its column', async () => {
		const m = table([{ target: 'c_a', bg: '#aaaaaa', bold: true }]);
		await applyPanel(m, 1, 0, ['#ff0000', null, null, null, null]);
		expect(resolveStylesV2(m.styles, 'r_1', 'c_a', m)).toMatchObject({ bg: '#ff0000', bold: true });
		expect(other(m)).toMatchObject({ bg: '#aaaaaa', bold: true });
	});

	it('taking the column\'s background off one cell leaves it on the others, and keeps their bold', async () => {
		const m = table([{ target: 'c_a', bg: '#aaaaaa', bold: true }]);
		await applyPanel(m, 1, 0, [null, null, null, null, null]);
		const cell = resolveStylesV2(m.styles, 'r_1', 'c_a', m);
		expect(cell.bg).toBeUndefined();
		expect(other(m)).toMatchObject({ bg: '#aaaaaa', bold: true });
		expect(resolveStylesV2(m.styles, 'r_3', 'c_a', m)).toMatchObject({ bg: '#aaaaaa', bold: true });
	});

	it('does the same under a whole row, and under both a row and a column', async () => {
		const m = table([{ target: 'c_a', bg: '#aaaaaa' }, { target: 'r_1', color: '#222222', size: 12 }]);
		await applyPanel(m, 1, 0, [null, null, null, null, null]);
		const cell = resolveStylesV2(m.styles, 'r_1', 'c_a', m);
		expect(cell.bg).toBeUndefined(); expect(cell.color).toBeUndefined(); expect(cell.size).toBeUndefined();
		expect(resolveStylesV2(m.styles, 'r_2', 'c_a', m)).toMatchObject({ bg: '#aaaaaa' });
		expect(resolveStylesV2(m.styles, 'r_1', 'c_b', m)).toMatchObject({ color: '#222222', size: 12 });
	});

	it('applying without changing anything leaves what every cell shows as it was', async () => {
		const m = table([{ target: 'c_a', bg: '#aaaaaa', color: '#222222', size: 14, bold: true }]);
		const before = snapshot(m);
		await applyPanel(m, 1, 0, ['#aaaaaa', '#222222', 14, null, null]);
		expect(snapshot(m)).toEqual(before);
	});
});
