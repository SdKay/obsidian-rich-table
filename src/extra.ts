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
