import { describe, it, expect } from 'vitest';
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Rich Search asks for text through modules that must run without Obsidian (and may one day run outside it).
 * Bundling them with `obsidian` marked external shows any import of it, however deep.
 */
async function importsObsidian(entry: string): Promise<boolean> {
	const result = await build({
		entryPoints: [entry], bundle: true, write: false, platform: 'node', format: 'esm',
		external: ['obsidian'], logLevel: 'silent', loader: { '.yaml': 'text' },
	});
	return /from\s*["']obsidian["']|require\(["']obsidian["']\)/.test(result.outputFiles[0]?.text ?? '');
}

describe('what runs outside Obsidian does not depend on it', () => {
	it('blockExtract.ts', async () => {
		expect(await importsObsidian('src/blockExtract.ts')).toBe(false);
	});

	it('xlsxExtract.ts', async () => {
		expect(await importsObsidian('src/xlsxExtract.ts')).toBe(false);
	});

	it('core.ts, which the package and the command-line tool are built from', async () => {
		expect(await importsObsidian('src/core.ts')).toBe(false);
	});

	it('the check itself sees an import of obsidian when there is one', async () => {
		expect(await importsObsidian('src/xlsxFileViewer.ts')).toBe(true);
	});
});

describe('the source of core.ts, type imports included', () => {
	// A type-only import is erased by the bundler, so the bundle check above cannot see it.
	async function closure(entry: string): Promise<string[]> {
		const result = await build({
			entryPoints: [entry], bundle: true, write: false, metafile: true, platform: 'neutral', format: 'esm',
			external: ['obsidian'], logLevel: 'silent', loader: { '.yaml': 'text' },
		});
		return Object.keys(result.metafile.inputs).filter(f => f.startsWith('src/'));
	}

	it('names no module of Obsidian in any file it reads', async () => {
		const files = await closure('src/core.ts');
		expect(files.length).toBeGreaterThan(10);
		const offenders = files.filter(f => /from\s*['"]obsidian['"]|import\(\s*['"]obsidian['"]\s*\)/.test(readFileSync(f, 'utf8')));
		expect(offenders).toEqual([]);
	});

	it('the check sees a type-only import when there is one', async () => {
		// The bundler erases a type-only import, so only reading the source finds it. The sample is a file that is read
		// from disk, so a file in src that one day loses its last such import cannot take the proof away.
		const dir = mkdtempSync(join(tmpdir(), 'rich-table-'));
		try {
			const file = join(dir, 'sample.ts');
			writeFileSync(file, "import type { App } from 'obsidian';\nexport const sample = (app: App) => app;\n");
			const result = await build({
				entryPoints: [file], bundle: true, write: false, metafile: true, platform: 'neutral', format: 'esm',
				external: ['obsidian'], logLevel: 'silent',
			});
			const read = Object.keys(result.metafile.inputs).filter(f => f.endsWith('sample.ts'));
			expect(read).toHaveLength(1);
			// The bundle has nothing of Obsidian in it, yet the source names it: the reason the source is read too.
			expect(await importsObsidian(file)).toBe(false);
			expect(/import type [^;]*from\s*['"]obsidian['"]/.test(readFileSync(file, 'utf8'))).toBe(true);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});
