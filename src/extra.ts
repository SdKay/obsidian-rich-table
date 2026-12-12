/**
 * What a reader leaves of an object it was given, and how it comes back on write. A block may carry keys this build
 * does not know; a write must not lose them (the format spec's write-back rules). Pure and free of the model, so every
 * kind of object is kept the same way.
 */

/** The keys of `raw` that are not in `known`, with their values as they were. */
export function leftover(raw: Record<string, unknown>, known: readonly string[]): Record<string, unknown> | undefined {
	const out: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(raw)) {
		if (!known.includes(key)) out[key] = value;
	}
	return Object.keys(out).length > 0 ? out : undefined;
}

/** Adds what was left over to the object about to be written, without ever overriding a key the model now has. */
export function restore(out: Record<string, unknown>, extra: Record<string, unknown> | undefined): void {
	if (!extra) return;
	for (const [key, value] of Object.entries(extra)) {
		if (!(key in out)) out[key] = value;
	}
}

/** Takes `key` out of what was kept, because the user has now set or cleared it: the old value must not come back. */
export function forget(holder: { extra?: Record<string, unknown> }, key: string): void {
	if (!holder.extra || !(key in holder.extra)) return;
	delete holder.extra[key];
	if (Object.keys(holder.extra).length === 0) delete holder.extra;
}

/**
 * `known` with the entries this build did not read put back where they were. An entry whose place is past the end now,
 * because the user removed some of the others, goes last; entries kept in the order they had.
 */
export function weave<T, U>(known: readonly T[], unknown: readonly { at: number; view: U }[]): (T | U)[] {
	const out: (T | U)[] = [...known];
	for (const { at, view } of [...unknown].sort((a, b) => a.at - b.at)) out.splice(Math.min(at, out.length), 0, view);
	return out;
}
