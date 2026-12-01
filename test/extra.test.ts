import { describe, it, expect } from 'vitest';
import { leftover, restore } from '../src/extra';

describe('what a reader did not take from an object', () => {
	it('is every key it does not know', () => {
		expect(leftover({ id: 'a', x: 1, y: [2] }, ['id'])).toEqual({ x: 1, y: [2] });
	});

	it('is nothing when every key is known, whatever its value', () => {
		expect(leftover({ id: 'a', hidden: false, align: 'sideways' }, ['id', 'hidden', 'align'])).toBeUndefined();
	});

	it('keeps a value as it was, nested objects and all', () => {
		const nested = { deep: { list: [1, { z: null }] } };
		expect(leftover({ id: 'a', x: nested }, ['id'])).toEqual({ x: nested });
	});
});

describe('putting it back', () => {
	it('adds what the written object lacks', () => {
		const out: Record<string, unknown> = { id: 'a' };
		restore(out, { x: 1 });
		expect(out).toEqual({ id: 'a', x: 1 });
	});

	it('never overrides what the model now says', () => {
		const out: Record<string, unknown> = { id: 'a', align: 'right' };
		restore(out, { align: 'sideways', x: 1 });
		expect(out).toEqual({ id: 'a', align: 'right', x: 1 });
	});

	it('does nothing without leftovers', () => {
		const out: Record<string, unknown> = { id: 'a' };
		restore(out, undefined);
		expect(out).toEqual({ id: 'a' });
	});
});
