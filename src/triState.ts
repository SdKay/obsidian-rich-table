/** The three answers a style panel can give about bold or italic: no opinion, on, or off against a wider rule. */
export type TriState = 'inherit' | 'on' | 'off';

const ORDER: readonly TriState[] = ['inherit', 'on', 'off'];

/** The state shown for a rule's own value: absent is no opinion. */
export function triStateOf(own: boolean | undefined): TriState {
	return own === undefined ? 'inherit' : own ? 'on' : 'off';
}

/** What a click moves to. */
export function nextTriState(s: TriState): TriState {
	return ORDER[(ORDER.indexOf(s) + 1) % ORDER.length]!;
}

/** The value the panel hands to the reducer: null removes the rule's own value. */
export function triStateValue(s: TriState): boolean | null {
	return s === 'inherit' ? null : s === 'on';
}

/** Whether the text shows as bold or italic while this state is chosen, given what the wider rules give. */
export function triStateShows(s: TriState, inherited: boolean | undefined): boolean {
	return s === 'inherit' ? !!inherited : s === 'on';
}
