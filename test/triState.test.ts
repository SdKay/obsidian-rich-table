import { describe, it, expect } from 'vitest';
import { triStateOf, nextTriState, triStateValue, triStateShows } from '../src/triState';

describe('triState', () => {
	it('reads a rule\'s own value: absent is inherit, true is on, false is off', () => {
		expect([undefined, true, false].map(triStateOf)).toEqual(['inherit', 'on', 'off']);
	});

	it('a click goes inherit, on, off, and back to inherit', () => {
		expect(nextTriState('inherit')).toBe('on');
		expect(nextTriState('on')).toBe('off');
		expect(nextTriState('off')).toBe('inherit');
	});

	it('hands the reducer null for inherit, so a rule\'s own value is removed', () => {
		expect((['inherit', 'on', 'off'] as const).map(triStateValue)).toEqual([null, true, false]);
	});

	it('shows what the wider rules give only when it is inherit', () => {
		expect(triStateShows('inherit', true)).toBe(true);
		expect(triStateShows('inherit', undefined)).toBe(false);
		expect(triStateShows('inherit', false)).toBe(false);
		expect(triStateShows('on', false)).toBe(true);
		expect(triStateShows('off', true)).toBe(false);
	});

	it('a state read from a value is handed back as the same value', () => {
		for (const v of [undefined, true, false]) expect(triStateValue(triStateOf(v))).toBe(v ?? null);
	});
});
