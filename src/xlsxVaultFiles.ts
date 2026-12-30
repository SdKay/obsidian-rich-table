/** The vault as the files an .xlsx-backed table reads its rows from (see `XlsxFiles` in the xlsx package). */
import { FileSystemAdapter, Notice, Platform, TFile, type App, type TAbstractFile } from 'obsidian';
import { xlsxSourceKind } from '@sdkxyx/rich-table-xlsx/source';
import type { XlsxFiles } from '@sdkxyx/rich-table-xlsx';
import type { SourceKind } from '@sdkxyx/rich-table-editor/internal';
import { t } from '@sdkxyx/rich-table-render/internal';
import { openXlsxFilePicker } from './xlsxFilePicker';
import { electronShell } from './nodeBridge';

/** A file is named by its vault path. */
export function vaultXlsxFiles(app: App): XlsxFiles {
	// The files this has resolved: the vault's own object is what reading and writing take.
	const known = new Map<string, TFile>();
	const fileAt = (path: string): TFile => {
		const file = known.get(path) ?? app.vault.getAbstractFileByPath(path);
		if (!(file instanceof TFile)) throw new Error(path);
		return file;
	};
	return {
		resolve: (path, notePath) => {
			const file = app.metadataCache.getFirstLinkpathDest(path, notePath);
			if (!file) return null;
			known.set(file.path, file);
			return file.path;
		},
		read: path => app.vault.readBinary(fileAt(path)),
		write: (path, bytes) => app.vault.modifyBinary(fileAt(path), bytes),
		watch: (path, on) => {
			const refs = [
				app.vault.on('modify', (file: TAbstractFile) => { if (file.path === path) on.onChange(); }),
				app.vault.on('delete', (file: TAbstractFile) => { if (file.path === path) on.onChange(); }),
				app.vault.on('rename', (file: TAbstractFile, oldPath: string) => {
					if (oldPath !== path || !(file instanceof TFile)) return;
					known.set(file.path, file);
					on.onRename(file.path);
				}),
			];
			return () => { for (const ref of refs) app.vault.offref(ref); };
		},
		open: path => void openExternally(app, path),
		pick: choose => openXlsxFilePicker(app, file => choose(file.path)),
	};
}

/**
 * Hands the file to whatever the OS opens .xlsx with. Desktop only: `shell.openPath` and a plain filesystem path
 * (FileSystemAdapter.getFullPath) do not exist on mobile.
 */
async function openExternally(app: App, path: string): Promise<void> {
	if (!Platform.isDesktopApp) {
		new Notice(t('openInDefaultAppUnsupported'));
		return;
	}
	const adapter = app.vault.adapter;
	if (!(adapter instanceof FileSystemAdapter)) return;
	const fullPath = adapter.getFullPath(path);
	try {
		// A synchronous require (nodeBridge), not import('electron'): esbuild leaves a dynamic import of an external
		// module as a real import(), which Obsidian's loader cannot resolve.
		const err = await electronShell().openPath(fullPath);
		if (err) new Notice(`${t('openInDefaultAppFailed')}: ${err}`);
	} catch (err) {
		new Notice(`${t('openInDefaultAppFailed')}: ${err instanceof Error ? err.message : String(err)}`);
	}
}

/** Tables backed by an .xlsx file of the vault. */
export function vaultXlsxSourceKind(app: App): SourceKind {
	return xlsxSourceKind(vaultXlsxFiles(app), {
		onWriteError: err => { new Notice(`${t('xlsxWriteFailed')}: ${err instanceof Error ? err.message : String(err)}`); },
	});
}
