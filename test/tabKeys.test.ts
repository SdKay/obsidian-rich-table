import { describe, it, expect } from 'vitest';
import { tabKeyTarget } from '../src/tabKeys';

/**
 * Which tab a key moves to, from the position of the tab that has focus among `count`. Null when the key is not one the
 * tab strip takes, so the page keeps it.
 */
describe('tabKeyTarget', () => {
	it('arrows move one tab and wrap at both ends', () => {
		expect(tabKeyTarget('ArrowRight', 0, 3, false)).toBe(1);
		expect(tabKeyTarget('ArrowRight', 2, 3, false)).toBe(0);
		expect(tabKeyTarget('ArrowLeft', 1, 3, false)).toBe(0);
		expect(tabKeyTarget('ArrowLeft', 0, 3, false)).toBe(2);
	});
	it('in a right-to-left strip the arrows mean the other way round', () => {
		expect(tabKeyTarget('ArrowRight', 1, 3, true)).toBe(0);
		expect(tabKeyTarget('ArrowLeft', 1, 3, true)).toBe(2);
	});
	it('Home and End go to the first and the last', () => {
		expect(tabKeyTarget('Home', 2, 4, false)).toBe(0);
		expect(tabKeyTarget('End', 0, 4, false)).toBe(3);
	});
	it('other keys are left to the page, and an empty strip takes none', () => {
		for (const key of ['ArrowUp', 'ArrowDown', 'a', 'Tab', 'Enter', ' ']) expect(tabKeyTarget(key, 0, 3, false), key).toBeNull();
		expect(tabKeyTarget('ArrowRight', 0, 0, false)).toBeNull();
	});
	it('one tab stays where it is', () => {
		expect(tabKeyTarget('ArrowRight', 0, 1, false)).toBe(0);
		expect(tabKeyTarget('End', 0, 1, false)).toBe(0);
	});
});
