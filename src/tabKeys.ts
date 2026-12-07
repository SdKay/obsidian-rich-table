/**
 * The tab a key moves to in a strip of `count` tabs, from the tab at `index` that has focus; null when the strip does not
 * take the key. Arrows wrap; in a right-to-left strip they mean the other way round.
 */
export function tabKeyTarget(key: string, index: number, count: number, rtl: boolean): number | null {
	if (count <= 0) return null;
	const step = key === 'ArrowRight' ? (rtl ? -1 : 1) : key === 'ArrowLeft' ? (rtl ? 1 : -1) : 0;
	if (step !== 0) return (index + step + count) % count;
	if (key === 'Home') return 0;
	if (key === 'End') return count - 1;
	return null;
}
