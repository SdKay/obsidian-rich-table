import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ICONS } from '../src/embed/icons';

/**
 * The icons a page without an icon set draws. The names are read from the sources: an icon the renderer asks for by a
 * literal name has to be in the table, or a page that does not bring its own set shows a blank where it should be.
 * A name built at run time cannot be seen here.
 */
const walk = (dir: string): string[] => readdirSync(dir).flatMap(f => {
	const p = join(dir, f);
	if (statSync(p).isDirectory()) return f === 'i18n' || f === 'changelog' ? [] : walk(p);
	return p.endsWith('.ts') && !p.endsWith('.generated.ts') && !p.endsWith('icons.ts') ? [p] : [];
});

const CALL = /(?:host\.icon|\bsetIcon|\bicon)\w*\(\s*[^,()]+,\s*['"]([a-z0-9-]+)['"]/g;
const PROP = /\bicon:\s*['"]([a-z0-9-]+)['"]/g;
const used = new Map<string, string>();
for (const file of walk('src')) {
	const text = readFileSync(file, 'utf8');
	for (const re of [CALL, PROP]) for (const m of text.matchAll(re)) if (m[1] !== 'no-such-icon-name') used.set(m[1]!, file);
}

describe('the default icon set', () => {
	it('has every icon the renderer asks for by name', () => {
		expect(used.size).toBeGreaterThan(40);
		const missing = [...used].filter(([name]) => !(name in ICONS)).map(([name, file]) => `${name} (${file})`);
		expect(missing).toEqual([]);
	});
	it('holds only shapes that can be drawn, with plain attributes', () => {
		for (const [name, shapes] of Object.entries(ICONS)) {
			expect(shapes.length, name).toBeGreaterThan(0);
			for (const [tag, attrs] of shapes) {
				expect(['path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse'], name).toContain(tag);
				for (const [key, value] of Object.entries(attrs)) {
					expect(key, name).toMatch(/^[a-z][a-z0-9-]*$/);
					expect(key.startsWith('on'), name).toBe(false);
					expect(value, name).toMatch(/^[-0-9a-zA-Z .,]*$/);
				}
			}
		}
	});
});
