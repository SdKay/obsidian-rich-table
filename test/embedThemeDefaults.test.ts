import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A page that is not Obsidian has none of Obsidian's variables, and `styles.css` is written against them. Every variable
 * it reads without a fallback has to come from somewhere: the defaults a page can override (themeDefaults.css), the
 * stylesheet itself, or the renderer (which sets its own geometry on the elements it draws). One that comes from nowhere
 * is transparent or inherited on a page that is not Obsidian, which nothing else would notice.
 */
const css = readFileSync('styles.css', 'utf8');
const defaults = readFileSync('src/embed/themeDefaults.css', 'utf8');

const sources = (dir: string): string[] => readdirSync(dir).flatMap(f => {
	const p = join(dir, f);
	if (statSync(p).isDirectory()) return f === 'i18n' || f === 'changelog' ? [] : sources(p);
	return p.endsWith('.ts') && !p.endsWith('.generated.ts') ? [readFileSync(p, 'utf8')] : [];
});
const code = sources('src').join('\n');

const names = (text: string, re: RegExp) => new Set([...text.matchAll(re)].map(m => m[1]!));
const read = [...css.matchAll(/var\(\s*(--[a-z0-9-]+)\s*\)/g)].map(m => m[1]!);
const defaulted = names(defaults, /^\s*(--[a-z0-9-]+)\s*:/gm);
const setByStylesheet = names(css, /(--[a-z0-9-]+)\s*:/g);
const setByRenderer = names(code, /['"`](--[a-z0-9-]+)['"`]/g);

describe('the variables the stylesheet reads on a page that is not Obsidian', () => {
	it('each has a default, is set by the stylesheet or the renderer, or has a fallback where it is read', () => {
		const orphans = [...new Set(read)].filter(n => !defaulted.has(n) && !setByStylesheet.has(n) && !setByRenderer.has(n));
		expect(orphans).toEqual([]);
	});
	it('the defaults apply to the block, the menu and the notice, and carry no specificity', () => {
		expect(defaults).toMatch(/:where\(\s*\.rich-table-embed\s*,\s*\.bt-cell-panel\s*,\s*\.bt-host-notice\s*\)\s*\{/);
		// Every rule in the file is the one `:where()` rule: another selector would carry specificity the page's rules must beat.
		const selectors = [...defaults.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)].map(m => m[1]!.trim());
		expect(selectors).toHaveLength(1);
	});
	it('a default is a value, not a reference to a variable the page may not have', () => {
		const block = defaults.slice(defaults.indexOf('{'));
		const selfReferences = [...block.matchAll(/(--[a-z0-9-]+)\s*:\s*var\(\s*(--[a-z0-9-]+)/g)].filter(m => !defaulted.has(m[2]!)).map(m => `${m[1]} -> ${m[2]}`);
		expect(selfReferences).toEqual([]);
	});
});
