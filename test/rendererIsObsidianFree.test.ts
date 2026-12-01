import { describe, it, expect } from 'vitest';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

/**
 * The renderer runs on any host: it asks for what it needs through a `Host` it is given and imports nothing of
 * Obsidian, type-only imports included.
 */
const STILL_NAMES_OBSIDIAN: readonly string[] = [];

const NAMES_OBSIDIAN = /from\s*['"]obsidian['"]|import\(\s*['"]obsidian['"]\s*\)|require\(\s*['"]obsidian['"]\s*\)/;

async function closure(entry: string): Promise<string[]> {
	const result = await build({
		entryPoints: [entry], bundle: true, write: false, metafile: true, platform: 'neutral', format: 'esm',
		packages: 'external', logLevel: 'silent', loader: { '.yaml': 'text', '.css': 'empty' },
	});
	return Object.keys(result.metafile.inputs).filter(f => f.startsWith('src/')).sort();
}

describe('the renderer and what it imports', () => {
	it('name Obsidian only in the files still listed, and the list holds no file that has been cleaned', async () => {
		const files = await closure('src/renderer.ts');
		expect(files.length).toBeGreaterThan(50);
		const naming = files.filter(f => NAMES_OBSIDIAN.test(readFileSync(f, 'utf8')));
		expect(naming.filter(f => !STILL_NAMES_OBSIDIAN.includes(f)), 'files that must not name Obsidian').toEqual([]);
		expect(STILL_NAMES_OBSIDIAN.filter(f => !naming.includes(f)), 'files cleaned: take them off the list').toEqual([]);
	});

	it('lists files that are in the closure', async () => {
		const files = await closure('src/renderer.ts');
		expect(STILL_NAMES_OBSIDIAN.filter(f => !files.includes(f)), 'not in the closure at all').toEqual([]);
	});

	it('bundles for a browser with no Obsidian to resolve and no editor library of its own', async () => {
		const result = await build({
			entryPoints: ['src/renderer.ts'], bundle: true, write: false, metafile: true, platform: 'browser', format: 'esm',
			logLevel: 'silent', loader: { '.yaml': 'text', '.css': 'empty' },
		});
		const inputs = Object.keys(result.metafile.inputs);
		expect(inputs.filter(f => /node_modules\/(obsidian|@codemirror)\//.test(f)), 'a host library in the bundle').toEqual([]);
		expect(inputs.filter(f => f.startsWith('src/')).length).toBeGreaterThan(50);
	});
});
