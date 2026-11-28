import { describe, it, expect } from 'vitest';
import { readCount, splitCountLabel } from '../src/renderPanel';

describe('the box in an insert entry', () => {
	it('splits the label where the box goes, for any word order', () => {
		expect(splitCountLabel('Insert {n} row(s) above')).toEqual({ before: 'Insert ', after: ' row(s) above' });
		expect(splitCountLabel('{n} Zeile(n) oberhalb einfügen')).toEqual({ before: '', after: ' Zeile(n) oberhalb einfügen' });
		expect(splitCountLabel('在上方插入 {n} 行')).toEqual({ before: '在上方插入 ', after: ' 行' });
	});

	it('keeps a label with no place for the box whole', () => {
		expect(splitCountLabel('Insert row')).toEqual({ before: 'Insert row', after: '' });
	});

	it.each([['3', 3], [' 7 ', 7], ['2.9', 2], ['1', 1]])('reads %j as %i', (text, n) => {
		expect(readCount(text, 100)).toBe(n);
	});

	it.each(['', ' ', '0', '-4', 'abc', '1e', 'NaN', 'Infinity', '-Infinity'])('reads %j as 1', text => {
		expect(readCount(text, 100)).toBe(1);
	});

	it('stops at the most', () => {
		expect(readCount('99999', 100)).toBe(100);
		expect(readCount('1e3', 100)).toBe(100);
	});
});
