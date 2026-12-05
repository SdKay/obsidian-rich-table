import { describe, it, expect } from 'vitest';
import { compareSortNumbers, compareText, dateKey, parseCellDate, parseSortNumber } from '../src/cellValue';
import { sortRowsByColumn } from '../src/renderSort';
import type { RowDefV2, ColumnDefV2 } from '../src/model';
import type { ChoiceRegistry } from '../src/choiceRegistry';

describe('which text is a date', () => {
	it.each([
		['2026-08-18', 2026, 8, 18],
		['2026-8-5', 2026, 8, 5],
		['  2026-8-5\t', 2026, 8, 5],
		['2024-02-29', 2024, 2, 29],
		['0099-01-01', 99, 1, 1],
	])('reads %j as a date', (text, year, month, day) => {
		expect(parseCellDate(text)).toEqual({ year, month, day });
	});

	it.each(['', '   ', 'hello', '2026-13-45', '2026-02-30', '2023-02-29', '2026-00-10', '2026-10-00', '26-8-5', '2026-008-5', '2026-8-5x', '2026/08/05', '2026-08-18T10:00', '2026-8'])(
		'reads %j as no date', text => {
			expect(parseCellDate(text)).toBeNull();
		});

	// The rule is the proleptic Gregorian calendar, whatever the machine's time zone is: a date a zone skipped once (30 December 2011
	// does not exist in Samoa) is a date, and the leap-year rule is the Gregorian one for every year.
	it.each([
		['2011-12-30', 2011, 12, 30], ['2000-02-29', 2000, 2, 29], ['1900-03-01', 1900, 3, 1], ['0004-02-29', 4, 2, 29],
		['1582-10-10', 1582, 10, 10], ['2026-12-31', 2026, 12, 31], ['9999-12-31', 9999, 12, 31], ['0000-01-01', 0, 1, 1],
	])('reads %j as a date', (text, year, month, day) => {
		expect(parseCellDate(text)).toEqual({ year, month, day });
	});
	it.each(['1900-02-29', '2100-02-29', '2026-13-01', '2026-13-31', '2026-99-01', '0100-02-29', '2023-04-31', '2026-06-31', '2026-02-29', '2026-09-31', '2026-11-31'])('%j is not a date', text => {
		expect(parseCellDate(text)).toBeNull();
	});

	it('judges a date by the calendar alone: it never asks the machine\'s clock or zone', () => {
		const real = globalThis.Date;
		globalThis.Date = new Proxy(real, { construct() { throw new Error('a date was judged with the machine\'s Date'); }, apply() { throw new Error('a date was judged with the machine\'s Date'); } });
		try {
			expect(parseCellDate('2011-12-30')).toEqual({ year: 2011, month: 12, day: 30 });
			expect(parseCellDate('2026-02-29')).toBeNull();
		} finally { globalThis.Date = real; }
	});
	it('orders dates by the calendar', () => {
		const key = (t: string) => dateKey(parseCellDate(t)!);
		expect(key('2026-8-5')).toBeLessThan(key('2026-08-18'));
		expect(key('2026-12-31')).toBeLessThan(key('2027-1-1'));
		expect(key('2026-8-5')).toBe(key('2026-08-05'));
	});
});

describe('which text is a number for sorting', () => {
	it.each(['0', '-0', '+5', '5.', '.5', '-.5', '007', '1.50', ' 12 '])('%j is a number', text => {
		expect(parseSortNumber(text)).not.toBeNull();
	});

	it.each(['', '-', '.', '1e3', '0x10', 'Infinity', '-Infinity', 'NaN', '1,000', '1.8/3.3', '1 2', '１２'])('%j is not', text => {
		expect(parseSortNumber(text)).toBeNull();
	});

	const cmp = (a: string, b: string) => compareSortNumbers(parseSortNumber(a)!, parseSortNumber(b)!);

	it('compares by value', () => {
		expect(cmp('2', '10')).toBeLessThan(0);
		expect(cmp('-10', '-2')).toBeLessThan(0);
		expect(cmp('-1', '1')).toBeLessThan(0);
		expect(cmp('1.5', '1.25')).toBeGreaterThan(0);
		expect(cmp('0.5', '0.50')).toBe(0);
		expect(cmp('007', '7')).toBe(0);
		expect(cmp('-0', '0')).toBe(0);
		expect(cmp('.5', '0.5')).toBe(0);
	});

	it('does not lose precision on a long number', () => {
		expect(cmp('9007199254740993', '9007199254740992')).toBeGreaterThan(0);
		expect(cmp('0.1000000000000000000001', '0.1')).toBeGreaterThan(0);
	});
});

describe('how two texts are ordered', () => {
	const sorted = (xs: string[]) => [...xs].sort(compareText);

	it('puts a number inside a text where it belongs by value', () => {
		expect(sorted(['Task 10', 'Task 2', 'Task 1'])).toEqual(['Task 1', 'Task 2', 'Task 10']);
		expect(sorted(['a10b', 'a2b', 'a2a'])).toEqual(['a2a', 'a2b', 'a10b']);
	});

	it('ignores leading zeros and ties them', () => {
		expect(compareText('a007', 'a7')).toBe(0);
		expect(compareText('a08', 'a10')).toBeLessThan(0);
	});

	it('does not tell upper from lower case', () => {
		expect(compareText('Apple', 'apple')).toBe(0);
		expect(compareText('Apple', 'banana')).toBeLessThan(0);
		expect(compareText('apple', 'Banana')).toBeLessThan(0);
	});

	it('goes by code point, not by any language', () => {
		expect(compareText('z', 'é')).toBeLessThan(0);
		expect(compareText('张', '李')).toBeLessThan(0);
		// U+1F600 is above U+FF5E although it is written with a smaller UTF-16 unit.
		expect(compareText('\u{1F600}', '～')).toBeGreaterThan(0);
	});

	it('puts a digit before a letter and a shorter text before its extension', () => {
		expect(compareText('1', 'a')).toBeLessThan(0);
		expect(compareText('a', 'a1')).toBeLessThan(0);
		expect(compareText('', 'a')).toBeLessThan(0);
		expect(compareText('ab', 'a')).toBeGreaterThan(0);
	});

	it('is the same both ways round', () => {
		const xs = ['', 'a', 'A1', 'a01', 'a2', 'a10', 'é', 'z', '9', '09', '\u{1F600}', 'ab', 'a b'];
		for (const a of xs) for (const b of xs) expect(Math.sign(compareText(a, b)) + 0).toBe(-Math.sign(compareText(b, a)) + 0);
	});
});

describe('sorting a column', () => {
	const row = (id: string, v: string): RowDefV2 => ({ id, cells: { c: v } });
	const cols: ColumnDefV2[] = [{ id: 'c', name: 'C' }];
	const noTypes = { get: () => undefined } as unknown as ChoiceRegistry;
	const order = (values: string[], dir: 'asc' | 'desc' = 'asc', columns = cols) =>
		sortRowsByColumn(values.map((v, i) => row(`r${i}`, v)), columns, 'c', dir, noTypes).map(r => r.cells['c']);

	it('puts numbers, then text, then blanks', () => {
		expect(order(['b', '', '10', 'a', '2', '  '])).toEqual(['2', '10', 'a', 'b', '', '  ']);
	});

	it('does not take 1e3, 0x10 or Infinity for numbers', () => {
		expect(order(['Infinity', '5', '1e3', '0x10'])).toEqual(['5', '0x10', '1e3', 'Infinity']);
	});

	// A column's type is text a person wrote. A name an object has of its own (`constructor`, `toString`) is not a type this
	// format defines, so the column is sorted as one of an unknown type, the same as any other name nobody registered.
	it.each(['constructor', 'toString', 'hasOwnProperty', 'valueOf', '__proto__', 'isPrototypeOf'])('a column of the type %j is sorted as one of an unregistered type', name => {
		const typed: ColumnDefV2[] = [{ id: 'c', name: 'C', type: name }];
		const plain: ColumnDefV2[] = [{ id: 'c', name: 'C', type: 'no-such-type-anyone-wrote' }];
		const values = ['b', '', '10', 'a', '2', '  '];
		expect(order(values, 'asc', typed)).toEqual(order(values, 'asc', plain));
		expect(order(values, 'desc', typed)).toEqual(order(values, 'desc', plain));
	});

	it('reverses the order inside each group only', () => {
		expect(order(['b', '', '10', 'a', '2'], 'desc')).toEqual(['10', '2', 'b', 'a', '']);
	});

	it('keeps rows that compare equal in their own order, both ways', () => {
		expect(order(['7', '07', 'A', 'a'])).toEqual(['7', '07', 'A', 'a']);
		expect(order(['7', '07', 'A', 'a'], 'desc')).toEqual(['7', '07', 'A', 'a']);
	});

	it('orders a date column by date and puts a value that is no date last', () => {
		const dates: ColumnDefV2[] = [{ id: 'c', name: 'C', type: 'date' }];
		expect(order(['2026-12-1', 'hello', '2026-8-5', '', '2026-02-30', '2026-08-18'], 'asc', dates))
			.toEqual(['2026-8-5', '2026-08-18', '2026-12-1', 'hello', '', '2026-02-30']);
	});
});
