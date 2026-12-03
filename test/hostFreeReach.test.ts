import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';

/**
 * What the code a host-free layer needs may name of Obsidian. A bundler erases a type-only import, so the check on a
 * bundle (rendererIsObsidianFree.test.ts) cannot see one; this reads the sources and follows every import, types
 * included. The list holds the files that still name Obsidian; it only shrinks: a file that has been cleaned must come
 * off it, and a file that is not on it must not name Obsidian.
 */
const ENTRIES: Record<string, readonly string[]> = {
	'src/renderer.ts': [],
	'src/core.ts': [],
	'src/host.ts': [],
	'src/renderEmptyBanner.ts': [],
	'src/searchMarks.ts': ['src/richSearchApi.ts'],
	'src/blockSource.ts': ['src/blockSource.ts'],
	'src/renderSheetTabs.ts': ['src/renderSheetTabs.ts'],
};

const IMPORT = /(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\s+from\s+)?['"](\.{1,2}\/[^'"]+)['"]|import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g;
const NAMES_OBSIDIAN = /from\s*['"]obsidian['"]|import\(\s*['"]obsidian['"]\s*\)|require\(\s*['"]obsidian['"]\s*\)/;

function resolveImport(from: string, spec: string): string | null {
	const base = resolve(dirname(from), spec);
	const found = ['', '.ts', '/index.ts'].map(x => base + x).find(f => existsSync(f) && /\.ts$/.test(f));
	return found ?? null;
}

/** Every source file reachable from `entry` through any import, type-only ones included. */
function reachable(entry: string): string[] {
	const seen = new Set<string>();
	const stack = [resolve(entry)];
	while (stack.length > 0) {
		const file = stack.pop()!;
		if (seen.has(file)) continue;
		seen.add(file);
		for (const m of readFileSync(file, 'utf8').matchAll(IMPORT)) {
			const target = resolveImport(file, (m[1] ?? m[2])!);
			if (target) stack.push(target);
		}
	}
	return [...seen].map(f => relative('.', f)).sort();
}

describe('the files a host-free layer reaches, type imports included', () => {
	it.each(Object.entries(ENTRIES))('%s names Obsidian only in the files still listed', (entry, allowed) => {
		const files = reachable(entry);
		expect(files).toContain(entry);
		const naming = files.filter(f => NAMES_OBSIDIAN.test(readFileSync(f, 'utf8')));
		expect(naming.filter(f => !allowed.includes(f)), 'files that must not name Obsidian').toEqual([]);
		expect(allowed.filter(f => !naming.includes(f)), 'files cleaned: take them off the list').toEqual([]);
	});

	it('sees a type-only import that a bundle does not', () => {
		// richSearchApi.ts names Obsidian only for a type, which the bundler erases.
		const text = readFileSync('src/richSearchApi.ts', 'utf8');
		expect(/import type [^;]*from\s*['"]obsidian['"]/.test(text)).toBe(true);
		expect(reachable('src/searchMarks.ts')).toContain('src/richSearchApi.ts');
	});
});
