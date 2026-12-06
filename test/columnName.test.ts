import { describe, it, expect } from 'vitest';
import { parseTable } from '../src/parser';
import { serializeTable } from '../src/serializer';

const block = (name: string) => `columns:\n  - id: c_a\n    name: ${name}\n  - id: c_b\n    name: B\nrows:\n  - id: r_1\n    cells: { c_a: x, c_b: y }\n`;

describe('a column header that YAML reads as something other than text', () => {
	it.each([['2024', '2024'], ['7', '7'], ['3.5', '3.5'], ['true', 'true'], ['false', 'false']])(
		'keeps the column when its name is written %s, and shows it as written',
		(written, shown) => {
			const m = parseTable(block(written));
			expect(m.columns.map(c => c.id)).toEqual(['c_a', 'c_b']);
			expect(m.columns[0]!.name).toBe(shown);
			expect(m.rows[0]!.cells['c_a']).toBe('x');
		},
	);

	it('writes the name back as text, so it reads the same the next time', () => {
		const once = parseTable(serializeTable(parseTable(block('2024'))));
		expect(once.columns[0]!.name).toBe('2024');
		expect(parseTable(serializeTable(once)).columns[0]!.name).toBe('2024');
	});

	it('still drops an entry that has no name at all, or one that is not text-like', () => {
		expect(parseTable('columns:\n  - id: c_a\n  - id: c_d\n    name:\n  - id: c_b\n    name: [1, 2]\n  - id: c_c\n    name: { x: 1 }\nrows: []\n').columns).toEqual([]);
	});
});
