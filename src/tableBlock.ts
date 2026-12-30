import { Component, MarkdownRenderChild, Notice, Platform, TFile } from 'obsidian';
import { t } from '@sdkxyx/rich-table-render/internal';
import type { BlockNote } from '@sdkxyx/rich-table-core/internal';
import { BlockController } from '@sdkxyx/rich-table-editor';
import type { BlockSettings, Surface } from '@sdkxyx/rich-table-editor';
import type BetterTablePlugin from './main';
import type { TableModelV2, WorkbookV3 } from '@sdkxyx/rich-table-core/internal';
import { obsidianHost } from './obsidianHost';
import type { Host } from '@sdkxyx/rich-table-render/internal';
import type { StructuralOpV2 } from '@sdkxyx/rich-table-core/internal';
import { type WorkbookOpV2 } from '@sdkxyx/rich-table-core/internal';
import { injectSaved, forgetRebuild } from '@sdkxyx/rich-table-render/internal';
import { resolveDefaultTheme } from '@sdkxyx/rich-table-render/internal';
import { SearchMarks } from './searchMarks';
import type { MatchOptions } from './richSearchApi';
import { isBlockAnchor, type BlockAnchor } from './blockExtract';
import { revealCell } from './searchReveal';
import { belongsToRoot, ownCells } from '@sdkxyx/rich-table-render/internal';
import { NESTED_CACHE_KEY_MARKER } from './blockCacheKey';
import { fsPromises } from './nodeBridge';
import { captureTablePng, captureTableSvg } from './tableSnapshot';
import type { SnapshotKind, TableAction } from '@sdkxyx/rich-table-render/internal';
import { type TableOpType } from '@sdkxyx/rich-table-render/internal';
import { type BlockSource } from '@sdkxyx/rich-table-editor/internal';
import { vaultXlsxSourceKind } from './xlsxVaultFiles';
import { tasksSourceKind } from './tasks/tasksBlockSource';
import { exportModelToXlsx, exportWorkbookToXlsx } from '@sdkxyx/rich-table-xlsx';
import { XlsxSaveModal, ConfirmOverwriteModal, vaultFileExists } from './xlsxSaveModal';

/**
 * Every currently-mounted TableBlock, so a plugin-settings change (e.g. the
 * new "Left-toolbar buttons" visibility toggles) can refresh already-open
 * tables immediately instead of only taking effect on the NEXT edit or note
 * reopen. Reading View already gets this via main.ts's own
 * `previewMode.rerender(true)` after every save, which tears down and
 * rebuilds the whole preview pane — but Live Preview's CodeMirror widgets are
 * untouched by that, and settings that only affect a *rendered* affordance
 * (button visibility) don't otherwise invalidate anything CM6 would notice on
 * its own. A plain `Set`, not anything keyed — main.ts just wants "everyone,
 * refresh," and TableBlock's own `unload()` cleanup (registered below) is
 * what keeps this from ever holding a stale/torn-down instance.
 */
const liveInstances = new Set<TableBlock>();

/**
 * The block drawn from the fence that opens on `line` (0-based) of the note at `path`, inside `within`. The same
 * note can be open in several places at once (two tabs, Reading view and editing view, a hover preview), each
 * with its own block on the same line, so the view being asked about has to say which one it means. A table
 * nested in a cell shares its outer block's note and is never the answer.
 *
 * Even inside one view there can be two: Reading view builds a block again when a note is opened over itself, and
 * the old one stays attached for a while with no size. The newest one that has a size is the one on screen; with
 * `shownOnly` the old ones are not an answer at all, otherwise the newest is the fallback.
 */
export function findBlockAt(path: string, line: number, within: HTMLElement, shownOnly = false): TableBlock | null {
	let newest: TableBlock | null = null;
	let newestShown: TableBlock | null = null;
	for (const block of liveInstances) {
		if (block.notePath !== path || block.fenceLine !== line || block.isNested || !within.contains(block.containerEl)) continue;
		newest = block;
		if (block.containerEl.getClientRects().length > 0) newestShown = block;
	}
	return newestShown ?? (shownOnly ? null : newest);
}

/** Frames to wait for a note's block to exist and be drawn, about two seconds. Spent once, across both waits. */
export const BLOCK_WAIT_FRAMES = 120;

/**
 * Like `findBlockAt`, but waits for the block: a note that was just opened builds its blocks section by
 * section, so in Reading view the one asked for may not exist yet, its section info is null until it is
 * attached, and a block that is not laid out yet has no size. Gives up after `frames`, or as soon as
 * `stillWanted` says the note is no longer the one on screen. Only on the last frame is a block without a
 * size accepted, for a note that is not on screen at all.
 */
export async function waitForBlockAt(path: string, line: number, within: HTMLElement, stillWanted: () => boolean, frames = BLOCK_WAIT_FRAMES): Promise<{ block: TableBlock; framesLeft: number } | null> {
	for (let left = frames; left > 0; left--) {
		if (!stillWanted()) return null;
		const block = findBlockAt(path, line, within, left > 1);
		if (block) return { block, framesLeft: left };
		await new Promise<void>(r => window.requestAnimationFrame(() => r()));
	}
	return null;
}

/** Re-renders every currently-mounted table in place — main.ts's saveSettings
 *  calls this after every settings save, alongside its existing Reading View
 *  rerender, so a Live Preview table reflects e.g. a newly hidden/shown
 *  left-toolbar button without needing an edit or a note reopen to trigger one. */
export function refreshAllTableBlocks(): void {
	for (const block of liveInstances) void block.refresh();
}

export class TableBlock extends MarkdownRenderChild {
	/** The table held, for what reads it from outside (a test, a search). */
	get model(): TableModelV2 | null { return this.ctl.model; }
	private get workbook(): WorkbookV3 | null { return this.ctl.workbook; }
	// True during the atomic DOM swap in render() — strips must not show while
	// containerEl is being rebuilt (stale or double-root rects are unreliable).
	get isRendering(): boolean { return this.ctl.isRendering; }
	set isRendering(v: boolean) { this.ctl.isRendering = v; }
	/** What the block asks of the program it runs in, as the renderer is promised it. Holds nothing of its own but the app. */
	private readonly host: Host = obsidianHost(this.plugin.app);
	/** What the block reads of the user's settings, asked for on every use so a change follows at once. */
	private readonly settings: BlockSettings = {
		themeSetting: () => this.plugin.settings.defaultTheme,
		newTableTheme: () => resolveDefaultTheme(this.plugin.settings.defaultTheme),
		singleClickEdit: () => this.plugin.settings.singleClickEdit,
		allowReadingViewEdit: () => this.plugin.settings.allowReadingViewEdit,
		hiddenCtrlColButtons: (scenario) => this.plugin.settings.ctrlColHiddenButtons[scenario],
	};
	private readonly ctl: BlockController = new BlockController({
		note: this.note,
		cacheKey: this.cacheKey,
		container: () => this.containerEl,
		defaultTheme: () => this.settings.newTableTheme(),
		redraw: () => this.render(),
		sourceKinds: [vaultXlsxSourceKind(this.plugin.app), tasksSourceKind(this.plugin.tasks, this.plugin.app)],
		sourcePath: this.sourcePath,
		source: this.source,
		host: this.host,
		settings: this.settings,
		surface: () => this.surface(),
		choices: () => this.plugin.choiceRegistry,
		actions: (source, isEmpty, can) => this.tableActions(source, isEmpty, can),
		sheetHint: () => this.hitSheetId,
		afterCommit: () => this.onCommitted(),
		openStore: () => { window.open('obsidian://show-plugin?id=rich-table'); },
	});
	/** Whether the block is on a page that is only read or one that can be edited in place. Asked again after the block is attached: it is not known before. */
	private surface(): Surface {
		return this.containerEl.closest('.markdown-reading-view') ? 'reading' : 'live';
	}
	// The marks the search panel's query has put on this block's cells, and the query that came with the
	// hit it was opened from (used only by a Rich Search that cannot say when a search ends).
	private readonly marks = new SearchMarks(this.plugin.searchPanel, {
		path: () => this.sourcePath,
		cells: () => {
			const root = this.containerEl.querySelector<HTMLElement>('.bt-render-root');
			if (!root) return [];
			// Cells of a table nested in one of ours belong to that block.
			return Array.from(root.querySelectorAll<HTMLElement>('table.bt-table')).flatMap(table => (belongsToRoot(table, root) ? ownCells(table) : []));
		},
		fallbackQuery: () => this.hitQuery,
		openedCell: hit => {
			// It is this block's only when the fence line is the same, so another block of the note, even with an equal
			// anchor, stays dimmed.
			if (!hit.block || this.isNested || hit.path !== this.sourcePath || hit.block.fromLine !== this.fenceLine) return null;
			const root = this.containerEl.querySelector<HTMLElement>('.bt-render-root');
			return root ? this.openedCell(root, hit.block.anchor) : null;
		},
	});
	/** The query that came with the hit. Marks follow the panel's own query; this is only used when it has none. */
	private hitQuery: MatchOptions | null = null;
	// The sheet a search hit asked to see. Applied on every draw of this instance and never written to the
	// note by itself; a later edit on that sheet saves it as the active one, as any edit would.
	private hitSheetId: string | undefined;

	constructor(
		container: HTMLElement,
		private readonly source: string,
		private readonly plugin: BetterTablePlugin,
		private readonly sourcePath: string,
		private readonly note: BlockNote,
		private readonly cacheKey: string,
	) {
		super(container);
		// See liveInstances' own doc comment — added/removed here rather than in
		// onload()/onunload() so a table that's mounted but never separately
		// unloaded (there is no other onload/onunload override on this class)
		// still gets exactly one add/remove pair, matching every other
		// per-instance registration below.
		liveInstances.add(this);
		this.register(() => { liveInstances.delete(this); });
		// Registered once here: reads the CURRENT watcher at unload time.
		this.register(() => { this.ctl.dispose(); });
		this.register(this.plugin.searchPanel.follow(change => { if (change === 'hit') this.marks.moveBright(); else this.marks.sync(); }));
		// A nested table's cacheKey (main.ts) is unique per mount — nothing will
		// ever look it up again after THIS instance is done with it, unlike a
		// top-level table's stable sourcePath:lineStart key, which the NEXT
		// instance deliberately reads via that same key. Without this, every
		// write-back on (or containing) a nested table would leave its cloned-DOM
		// renderCache entry — and its hover/edit/selection/calendar handoff
		// registrations — behind forever: a real, unbounded leak this fix would
		// otherwise introduce by removing the cacheKey COLLISION that used to
		// (incorrectly) keep reusing the same one entry/slot.
		if (this.cacheKey.includes(NESTED_CACHE_KEY_MARKER)) {
			this.register(() => { forgetRebuild(this.cacheKey); });
		}
	}

	/** The sheet currently being shown; see `activeSheetOf`. */
	private get activeModel(): TableModelV2 | null {
		return this.ctl.activeModel;
	}

	onload(): void {
		// Every write-back makes Obsidian tear down the old table's DOM and hand this
		// new instance a *blank* container, which our async render() then takes ~200ms
		// to fill (one MarkdownRenderer.render per cell). During that window the empty
		// container has zero height — which (a) drops the hover strips → the "flicker",
		// and (b) collapses the document height → the scroll position gets clobbered →
		// the table jumps out of the viewport (both confirmed by diagnostics; same root
		// cause). To keep the table visually continuous through that window, the PREVIOUS
		// instance snapshotted its live DOM at write-back time (see handleStructuralOp);
		// inject that snapshot synchronously here so the container is never blank/zero-
		// height, then render() swaps in the real content and the hover/edit handoffs
		// restore the true interactive state. (Replaces an older 40ms-delayed base-state
		// snapshot that never actually fired — it was starved by render()'s microtask chain.)
		injectSaved(this.containerEl, this.cacheKey);
		void this.render();
	}

	/** Draws the block again, in place. */
	private render(): Promise<void> {
		return this.ctl.render();
	}

	/**
	 * What the host does once a drawing is in place: the search panel is told to look at the host again (Rich Search may
	 * have been enabled, disabled or replaced) and this block's matches are marked. The rest of a commit needs only the
	 * tree.
	 */
	private onCommitted(): void {
		this.plugin.searchPanel.connect();
		this.marks.sync();
	}

	/** The 0-based line of this block's opening fence in its note, or null when it cannot be told. */
	get fenceLine(): number | null {
		return this.note.where()?.lineStart ?? null;
	}

	get notePath(): string {
		return this.sourcePath;
	}

	get isNested(): boolean {
		return this.cacheKey.includes(NESTED_CACHE_KEY_MARKER);
	}

	/**
	 * Shows a search hit in this block: its sheet, then the place itself. Returns false when there is nothing
	 * to show (a gone sheet or cell, a collapsed table), which leaves the block as it is.
	 */
	async revealSearchHit(anchor: BlockAnchor, query: MatchOptions, framesLeft = BLOCK_WAIT_FRAMES): Promise<boolean> {
		this.hitQuery = query;
		if (!(await this.untilDrawn(framesLeft))) return false;
		if (anchor.kind !== 'cell' && anchor.kind !== 'header' && anchor.kind !== 'title' && anchor.kind !== 'footer' && anchor.kind !== 'sheet') return false;
		if ('sheetId' in anchor && anchor.sheetId !== undefined) {
			if (!this.workbook?.sheets.some(sh => sh.id === anchor.sheetId)) return false;
			if (this.workbook.activeSheetId !== anchor.sheetId) {
				this.hitSheetId = anchor.sheetId;
				await this.render();
			}
		}
		const root = this.containerEl.querySelector<HTMLElement>('.bt-render-root');
		if (!root) return false;
		const target = this.findHitElement(root, anchor);
		if (!target) return false;
		if (anchor.kind === 'cell' || anchor.kind === 'header') revealCell(target);
		else target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		this.marks.sync();
		return true;
	}

	/** Waits for the block's table to be on the page: a note being opened draws its blocks a little after it appears. */
	private async untilDrawn(framesLeft: number): Promise<boolean> {
		for (let i = 0; i < framesLeft; i++) {
			if (!this.isRendering && this.containerEl.querySelector('.bt-render-root')) return true;
			await new Promise<void>(r => window.requestAnimationFrame(() => r()));
		}
		return false;
	}

	private findHitElement(root: HTMLElement, anchor: BlockAnchor): HTMLElement | null {
		const own = (el: HTMLElement | null): HTMLElement | null => (el && belongsToRoot(el, root) ? el : null);
		switch (anchor.kind) {
			case 'cell':
			case 'header': {
				const rowId = anchor.kind === 'header' ? 'header' : anchor.rowId;
				const col = Array.from(root.querySelectorAll<HTMLElement>('col[data-col-id]')).find(c => c.dataset.colId === anchor.colId && belongsToRoot(c, root));
				const tr = Array.from(root.querySelectorAll<HTMLElement>('tr[data-row-id]')).find(r => r.dataset.rowId === rowId && belongsToRoot(r, root));
				if (!col || !tr) return null;
				return own(tr.querySelector<HTMLElement>(`:scope > [data-col="${col.dataset.col}"]`));
			}
			case 'title': return own(root.querySelector<HTMLElement>('.bt-table-title'));
			case 'footer': return own(root.querySelectorAll<HTMLElement>('.bt-table-footer-line')[anchor.line] ?? null);
			case 'sheet': {
				// The tabs are drawn in the order of the sheets and carry no id of their own.
				const at = this.workbook?.sheets.findIndex(sh => sh.id === anchor.sheetId) ?? -1;
				return at < 0 ? null : (this.containerEl.querySelectorAll<HTMLElement>('.bt-sheet-tab')[at] ?? null);
			}
		}
	}

	/** The cell the anchor names, if it is a cell of the sheet this block is showing. */
	private openedCell(root: HTMLElement, anchor: unknown): HTMLElement | null {
		if (!isBlockAnchor(anchor) || (anchor.kind !== 'cell' && anchor.kind !== 'header')) return null;
		if (anchor.sheetId !== undefined && anchor.sheetId !== this.workbook?.activeSheetId) return null;
		return this.findHitElement(root, anchor);
	}

	handleStructuralOp(op: StructuralOpV2): Promise<void> { return this.ctl.handleStructuralOp(op); }

	private handleWorkbookOp(op: WorkbookOpV2): Promise<void> { return this.ctl.handleWorkbookOp(op); }

	/** Where a source asks the block to write; also what a test reaches. */
	get sourceHost() { return this.ctl.sourceHost; }

	/** liveInstances/refreshAllTableBlocks' entry point — same in-place
	 *  "re-run render() on this exact instance" shape as switchXlsxSheet just
	 *  above, since nothing here needs a fresh instance/container the way a
	 *  real write-back does: only which buttons/behaviour render() itself
	 *  chooses (from `this.plugin.settings`, read fresh on every call) needs
	 *  to change, not the underlying model. */
	async refresh(): Promise<void> {
		await this.render();
	}

	/** The toolbar buttons the kind of table offers that do not change it. */
	private tableActions(source: BlockSource | null, isEmpty: boolean, can: (type: TableOpType) => boolean): TableAction[] {
		const actions: TableAction[] = [...(source?.actions(can) ?? [])];
		actions.push({
			id: 'snapshot', label: t('snapshotButton'), place: 'last',
			run: [
				{ label: t('snapshotCopyPng'), icon: 'copy', run: () => void this.captureSnapshot('copy-png') },
				{ label: t('snapshotSavePng'), icon: 'image', run: () => void this.captureSnapshot('save-png') },
				{ label: t('snapshotSaveSvg'), icon: 'file-code', run: () => void this.captureSnapshot('save-svg') },
			],
		});
		// A table already backed by an .xlsx file has "open" and "detach" for the same purpose.
		if ((source?.exportable ?? true) && !isEmpty) {
			actions.push({ id: 'exportXlsx', label: t('exportToXlsx'), place: 'last', run: () => void this.exportToXlsx() });
		}
		return actions;
	}

	/** The left-toolbar snapshot button (renderer.ts's onSnapshot) — the ONE
	 *  action available on every table regardless of edit/lock/xlsx state.
	 *  tableSnapshot.ts does the actual DOM→image work (pure, no Obsidian API
	 *  calls of its own — "renderer.ts never touches the filesystem" extends
	 *  to this module too); this method is just the Obsidian-facing half:
	 *  clipboard for the copy action, vault.createBinary/create for the save
	 *  actions. */
	private async captureSnapshot(kind: SnapshotKind): Promise<void> {
		const root = this.ctl.root;
		if (!root) return;
		try {
			if (kind === 'copy-png') {
				const blob = await captureTablePng(root);
				await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
				new Notice(t('snapshotCopied'));
				return;
			}
			const base = this.sourcePath.split('/').pop()?.replace(/\.md$/, '') ?? 'table';
			if (kind === 'save-png') {
				const blob = await captureTablePng(root);
				const path = await this.plugin.app.fileManager.getAvailablePathForAttachment(`${base} table.png`, this.sourcePath);
				await this.plugin.app.vault.createBinary(path, await blob.arrayBuffer());
				new Notice(`${t('snapshotSaved')}: ${path}`);
			} else {
				const svg = await captureTableSvg(root);
				const path = await this.plugin.app.fileManager.getAvailablePathForAttachment(`${base} table.svg`, this.sourcePath);
				await this.plugin.app.vault.create(path, svg);
				new Notice(`${t('snapshotSaved')}: ${path}`);
			}
		} catch (err) {
			new Notice(`${t('snapshotFailed')}: ${err instanceof Error ? err.message : String(err)}`);
		}
	}

	/** The left-toolbar "Export as .xlsx" button (renderer.ts's onExportXlsx)
	 *  — only ever wired for a native (non xlsx-backed) table, see that
	 *  callback's own doc comment. Opens `XlsxSaveModal` to pick a
	 *  destination, builds the bytes via `xlsxExport.ts` (every sheet of
	 *  `this.workbook` if present, otherwise just `this.model` — deliberately
	 *  NOT `activeModel`, which would only export whichever sheet happens to
	 *  be active right now), then writes them either through
	 *  `vault.createBinary` (a vault-relative destination — the common case,
	 *  and the only one on mobile) or a raw `fs.writeFile` (a destination
	 *  outside the vault, only reachable via the native save dialog on
	 *  desktop — see `XlsxSaveModal`'s own doc comment for why an out-of-vault
	 *  path can't go through the vault API at all). */
	private async exportToXlsx(): Promise<void> {
		const defaultFolder = this.sourcePath.includes('/') ? this.sourcePath.slice(0, this.sourcePath.lastIndexOf('/')) : '';
		const noteBasename = this.sourcePath.split('/').pop()?.replace(/\.md$/, '') ?? 'table';
		const activeTitle = (this.workbook ?? this.model)?.title;
		const defaultFilename = `${(activeTitle || noteBasename).trim()}.xlsx`;

		new XlsxSaveModal(this.plugin.app, defaultFolder, defaultFilename, (result) => {
			void this.runXlsxExport(result);
		}).open();
	}

	private async runXlsxExport(result: { vaultPath?: string; absolutePath?: string }): Promise<void> {
		try {
			// A single-sheet model has no sheet-identity field of its own (that's
			// exactly what distinguishes it from a WorkbookV3's SheetDefV2 — see
			// model.ts) — reuse the same title-or-note-basename fallback exportToXlsx
			// already computed for the default FILENAME, as the one sheet's title.
			const noteBasename = this.sourcePath.split('/').pop()?.replace(/\.md$/, '') ?? 'table';
			const sheetTitle = (this.model?.title || noteBasename).trim();
			const bytes = this.workbook ? await exportWorkbookToXlsx(this.workbook)
				: this.model ? await exportModelToXlsx(this.model, sheetTitle)
				: undefined;
			if (!bytes) return;
			const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

			if (result.absolutePath) {
				await this.writeXlsxExportToAbsolutePath(result.absolutePath, buffer);
				return;
			}

			const vaultPath = result.vaultPath;
			if (!vaultPath) return;
			if (await vaultFileExists(this.plugin.app, vaultPath)) {
				new ConfirmOverwriteModal(this.plugin.app, vaultPath, () => {
					void this.writeXlsxExportOverwriting(vaultPath, buffer);
				}).open();
				return;
			}
			await this.createXlsxExportFile(vaultPath, buffer);
		} catch (err) {
			new Notice(`${t('exportXlsxFailed')}: ${err instanceof Error ? err.message : String(err)}`);
		}
	}

	/** `absolutePath` is only ever set by `XlsxSaveModal`'s native-dialog
	 *  branch, itself already gated behind `Platform.isDesktopApp` (see that
	 *  class's own doc comment) — this function's own `Platform.isDesktop`
	 *  early-exit is what `obsidianmd/no-nodejs-modules` requires as the FIRST
	 *  statement of an enclosing function before it accepts a Node builtin
	 *  `require()` at all (a guard anywhere else in the function body, even
	 *  one that's equally correct at runtime, doesn't satisfy the rule's
	 *  static check). */
	private async writeXlsxExportToAbsolutePath(absolutePath: string, buffer: ArrayBuffer): Promise<void> {
		if (!Platform.isDesktop) return;
		await fsPromises().writeFile(absolutePath, new Uint8Array(buffer));
		new Notice(`${t('exportXlsxSaved')}: ${absolutePath}`);
	}

	private async createXlsxExportFile(vaultPath: string, buffer: ArrayBuffer): Promise<void> {
		const folder = vaultPath.includes('/') ? vaultPath.slice(0, vaultPath.lastIndexOf('/')) : '';
		if (folder && !this.plugin.app.vault.getAbstractFileByPath(folder)) {
			await this.plugin.app.vault.createFolder(folder);
		}
		await this.plugin.app.vault.createBinary(vaultPath, buffer);
		new Notice(`${t('exportXlsxSaved')}: ${vaultPath}`);
	}

	private async writeXlsxExportOverwriting(vaultPath: string, buffer: ArrayBuffer): Promise<void> {
		try {
			const existing = this.plugin.app.vault.getAbstractFileByPath(vaultPath);
			if (existing instanceof TFile) await this.plugin.app.vault.modifyBinary(existing, buffer);
			else await this.createXlsxExportFile(vaultPath, buffer);
			new Notice(`${t('exportXlsxSaved')}: ${vaultPath}`);
		} catch (err) {
			new Notice(`${t('exportXlsxFailed')}: ${err instanceof Error ? err.message : String(err)}`);
		}
	}

	private defaultTheme(): string | undefined {
		return this.settings.newTableTheme();
	}

	/** A template, a blank table or a table from another file, written where the block is. */
	insertBlock(content: string): Promise<void> { return this.ctl.insertBlock(content); }
}
