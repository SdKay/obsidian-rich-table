import { describe, it, expect } from 'vitest';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

/**
 * The renderer is being made to run on any host: it asks for what it needs through a `Host` it is given and imports
 * nothing of Obsidian, type-only imports included. This is the list of files in its closure that still do. It only
 * shrinks: a file that no longer names Obsidian must come off it, and no other may join. When it is empty the renderer
 * is free of Obsidian and the list goes.
 */
const STILL_NAMES_OBSIDIAN: readonly string[] = [
	'src/fillSequenceModal.ts',
	'src/i18n/index.ts',
	'src/nativeCellEditor.ts',
	'src/renderCalendar.ts',
	'src/renderCell.ts',
	'src/renderClipboard.ts',
	'src/renderCtrlCol.ts',
	'src/renderEditMode.ts',
	'src/renderEditorMenu.ts',
	'src/renderHover.ts',
	'src/renderHoverPin.ts',
	'src/renderKeyboard.ts',
	'src/renderOverlays.ts',
	'src/renderPanel.ts',
	'src/renderResize.ts',
	'src/renderRowJump.ts',
	'src/renderSelectorStrips.ts',
	'src/renderViews.ts',
	'src/renderer.ts',
	'src/wikilinkInputSuggest.ts',
];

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
});
