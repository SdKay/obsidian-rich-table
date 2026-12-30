import { describe, it, expect } from 'vitest';
import { build } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { packageSourcesPlugin } from './packageSources.mjs';

/**
 * Rich Search asks for text through modules that must run without Obsidian (and may one day run outside it).
 * Bundling them with `obsidian` marked external shows any import of it, however deep.
 */
async function importsObsidian(entry: string): Promise<boolean> {
	const result = await build({
		entryPoints: [entry], bundle: true, write: false, platform: 'node', format: 'esm',
		external: ['obsidian', 'electron', 'fs/promises'], plugins: [packageSourcesPlugin], logLevel: 'silent', loader: { '.yaml': 'text' },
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

	it('the check itself sees an import of obsidian when there is one', async () => {
		expect(await importsObsidian('src/xlsxFileViewer.ts')).toBe(true);
	});
});

describe('a type-only import', () => {
	it('is not seen by the bundle check, which is why the packages do not depend on Obsidian at all', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'rich-table-'));
		try {
			const file = join(dir, 'sample.ts');
			writeFileSync(file, "import type { App } from 'obsidian';\nexport const sample = (app: App) => app;\n");
			expect(await importsObsidian(file)).toBe(false);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});
