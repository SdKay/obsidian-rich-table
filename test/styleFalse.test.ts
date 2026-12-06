import { describe, it, expect } from 'vitest';
import { resolveStylesV2, resolveHeaderStylesV2 } from '../src/styleTarget';
import { compileStyles } from '../src/styleIndex';
import { parseTable } from '../src/parser';
import { serializeTable } from '../src/serializer';
import { applyStructuralOpV2 } from '../src/operations';
import type { TableModelV2 } from '../src/model';

const table = (styles: unknown[]): TableModelV2 => ({
	version: 2,
	columns: [{ id: 'c_a', name: 'A' }, { id: 'c_b', name: 'B' }],
	rows: [{ id: 'r_1', cells: {} }, { id: 'r_2', cells: {} }],
	merges: [], styles,
}) as unknown as TableModelV2;

describe('a narrower rule switches off what a wider rule switched on', () => {
	const model = table([
		{ target: 'c_a', bold: true, italic: true },
		{ target: 'r_1.c_a', bold: false, italic: false },
	]);

	it('resolves a cell to not bold and not italic where the cell rule says false', () => {
		expect(resolveStylesV2(model.styles, 'r_1', 'c_a', model)).toMatchObject({ bold: false, italic: false });
		expect(resolveStylesV2(model.styles, 'r_2', 'c_a', model)).toMatchObject({ bold: true, italic: true });
	});

	it('does the same for a header cell', () => {
		const m = table([{ target: 'header', bold: true }, { target: 'header.c_a', bold: false }]);
		expect(resolveHeaderStylesV2(m.styles, 'c_a', m).bold).toBe(false);
		expect(resolveHeaderStylesV2(m.styles, 'c_b', m).bold).toBe(true);
	});

	it('is the same through the compiled index', () => {
		const style = compileStyles(model);
		expect(style(1, 0)).toMatchObject({ bold: false, italic: false });
		expect(style(2, 0)).toMatchObject({ bold: true, italic: true });
	});

	it('is kept by a read and a write of the block', () => {
		const out = serializeTable(model);
		const again = parseTable(out);
		const rule = again.styles.find(s => s.target === 'r_1.c_a');
		expect(rule).toMatchObject({ bold: false, italic: false });
	});

	it('is not dropped as an empty rule when it holds only false', () => {
		const m = table([{ target: 'r_1.c_a', bold: false }]);
		expect(parseTable(serializeTable(m)).styles).toHaveLength(1);
	});

	it('leaves a rule that never mentions bold as it was', () => {
		const m = table([{ target: 'c_a', bold: true }, { target: 'r_1.c_a', bg: '#ffeecc' }]);
		expect(resolveStylesV2(m.styles, 'r_1', 'c_a', m).bold).toBe(true);
	});
});

describe('a rule that holds only false stays when the panel edits another property', () => {
	it('keeps the false after set-range-style changes only the background', () => {
		const m = table([{ target: 'r_1.c_a', bold: false }]);
		applyStructuralOpV2(m, { type: 'set-range-style', target: 'r_1.c_a', bg: '#ffeecc', color: null, size: null, bold: false, italic: null });
		expect(m.styles[0]).toMatchObject({ bg: '#ffeecc', bold: false });
	});

	it('keeps a rule whose only content is false when the panel applies it again', () => {
		const m = table([{ target: 'r_1.c_a', bold: false }]);
		applyStructuralOpV2(m, { type: 'set-range-style', target: 'r_1.c_a', bg: null, color: null, size: null, bold: false, italic: null });
		expect(m.styles).toEqual([{ target: 'r_1.c_a', bold: false }]);
	});

	it('removes the rule once nothing is set on it', () => {
		const m = table([{ target: 'r_1.c_a', bold: false }]);
		applyStructuralOpV2(m, { type: 'set-range-style', target: 'r_1.c_a', bg: null, color: null, size: null, bold: null, italic: null });
		expect(m.styles).toHaveLength(0);
	});
});
