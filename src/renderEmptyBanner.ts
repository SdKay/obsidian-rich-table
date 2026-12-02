/**
 * The guide shown in a block with nothing in it: a row of buttons, each a way to begin a table, and a preview that follows
 * the pointer. It knows nothing of what an entry does (emptyEntries.ts); the entries here are the ones every host offers.
 */
import type { Host, Scope } from './host';
import type { ChoiceRegistry } from './choiceRegistry';
import type { TableModelV2 } from './model';
import type { EmptyEntry } from './emptyEntries';
import type { PastedRange } from './renderClipboard';
import { t, pick } from './i18n';
import { parseTable } from './parser';
import { buildBlankTable } from './blankTable';
import { openGridSizePicker } from './gridSizePicker';
import { pastedTable, type ClipboardPayload } from './editorPaste';
import { renderTable } from './renderer';
import { BUILTIN_TEMPLATES } from './templates/index';

/** What the guide needs to draw the previews of its entries. */
export interface EmptyBannerContext {
	host: Host;
	scope: Scope;
	getRegistry: () => ChoiceRegistry;
	sourcePath: string;
}

/** What the entries need beyond the guide. */
export interface EntryDeps {
	host: Host;
	scope: Scope;
	/** The theme new tables get. */
	defaultTheme: () => string | undefined;
}

/** Shared by the whole-block-empty case and the per-sheet-empty case (a
 *  freshly created sheet, or any sheet a user emptied out completely) —
 *  same banner/copy, different insert targets (splice raw text into the
 *  file vs populate just the active sheet's own content).
 *
 *  Draws one button for each entry, in the order given, and a preview of
 *  each below them: hovering a button shows its entry's preview, and with
 *  nothing hovered the preview of `defaultKey` shows. Every preview is
 *  rendered once up front (all read-only) and toggled by a class, rather
 *  than rendered on each hover — cheap enough for the few entries there
 *  are, and no visible per-hover delay. What choosing an entry does is the
 *  entry's own (emptyEntries.ts); this only lays them out and keeps them
 *  from racing each other. */
export async function renderEmptyBanner(ctx: EmptyBannerContext, tmp: HTMLElement, entries: EmptyEntry[], defaultKey: string): Promise<void> {
	const banner = createDiv({ cls: 'bt-template-banner' });
	banner.createSpan({ cls: 'bt-template-banner-label', text: t('templatePreview') });
	const btns = banner.createDiv({ cls: 'bt-template-btns' });

	// tmp is still off-screen at this point (render() swaps it into the live
	// containerEl only after this whole method resolves) — every preview's
	// renderTable() must be AWAITED here, not fired-and-forgotten. renderTable
	// awaits one MarkdownRenderer.render() per cell, appending each row's <tr>
	// as it resolves; if that were still in flight at swap time, the rest of
	// each row would keep appending directly into the now-LIVE DOM, visibly
	// popping in row by row instead of appearing as one finished table.
	const previewHost = createDiv({ cls: 'bt-template-preview-host' });
	const previewEls = new Map<string, HTMLElement>();
	const pending: Promise<void>[] = [];
	const draw = (el: HTMLElement, model: TableModelV2) =>
		renderTable(model, ctx.getRegistry, el, ctx.host, ctx.scope, ctx.sourcePath);
	for (const e of entries) {
		if ('hint' in e.preview) {
			// No table content exists to preview before a file is even chosen —
			// a plain text hint in the same preview slot every other button uses,
			// not a rendered table.
			const el = previewHost.createDiv({ cls: 'bt-template-preview-item bt-template-preview-text', text: e.preview.hint });
			previewEls.set(e.key, el);
		} else {
			const el = previewHost.createDiv({ cls: 'bt-template-preview-item' });
			previewEls.set(e.key, el);
			pending.push(draw(el, e.preview.model));
		}
	}

	// A dedicated overlay rather than relying on previewHost.is-inserting's
	// own cursor/pointer-events: a rendered data cell has its own explicit
	// `cursor: text` edit hint (bt-td-editable), which an ancestor's cursor
	// value can't reliably override once the descendant's own rule applies
	// to it directly — and even where it could, a stationary pointer's
	// cursor icon doesn't repaint on a pure class/style change without a
	// real subsequent pointer move (browsers only re-hit-test cursor on
	// actual movement). Re-enabling pointer-events on just this element
	// (see styles.css) makes IT the actual hit-tested target the instant
	// it appears, so it reliably owns the wait cursor regardless of what's
	// rendered underneath.
	previewHost.createDiv({ cls: 'bt-template-preview-lock' });
	await Promise.all(pending);

	const showPreview = (key: string) => {
		for (const [k, el] of previewEls) el.toggleClass('is-active', k === key);
	};
	showPreview(defaultKey);

	// One-way latch: the actual insert (vault.process write → Obsidian's file
	// watcher detects the change → this block gets reprocessed as non-empty)
	// has real latency that's entirely Obsidian's own scheduling, not
	// anything renderTable() does — so the banner stays clickable during
	// that gap unless something explicitly blocks it. Without this, clicking
	// a second (different) button before the first insert lands fires a
	// second independent write, racing the first. Once any insert starts,
	// lock the whole button row — there's nothing to unlock later since a
	// successful insert always tears this exact banner down anyway.
	//
	// previewHost is locked too, not just banner — it's a sibling, not a
	// descendant (see the append(banner, previewHost) below), so it needs
	// its own is-inserting class or the preview table underneath stays
	// fully interactive (hover strips, cell selection) for the entire
	// insert-latency gap, which is confusing since that exact table is
	// about to be replaced by a real one anyway.
	let inserting = false;
	const lockAndInsert = (fn: () => Promise<void>) => {
		if (inserting) return;
		inserting = true;
		banner.addClass('is-inserting');
		previewHost.addClass('is-inserting');
		void fn();
	};

	// An entry that opens something floating (the size picker) holds the
	// preview while it is open: the pointer leaving the button for the
	// picker would otherwise send the preview back to the default.
	let held = false;

	for (const e of entries) {
		const button = btns.createEl('button', { cls: 'bt-template-btn', text: e.label });
		button.dataset.previewKey = e.key;
		e.bind({
			button,
			insert: lockAndInsert,
			showPreview: () => showPreview(e.key),
			redraw: (model) => {
				const el = previewEls.get(e.key);
				if (!el) return;
				el.empty();
				void draw(el, model);
			},
			holdPreview: () => {
				held = true;
				// Letting go sends the preview back to the default, unless an insert has begun: then it stays on
				// what was chosen, which is about to be written.
				return () => { held = false; if (!inserting) showPreview(defaultKey); };
			},
			inserting: () => inserting,
		});
	}

	// Delegated (not per-button) so moving directly between two adjacent
	// buttons doesn't flash back to the default preview in between. Also
	// guarded by `inserting`: adding is-inserting sets the button row to
	// pointer-events:none synchronously inside the click handler, and doing
	// that while the mouse still sits over the just-clicked button makes
	// the browser re-hit-test and fire a synthetic mouseleave on it right
	// away — without this guard that flipped the frozen preview back to
	// the default template (rich-table) instead of staying on whichever one
	// was actually confirmed and is now being written.
	btns.addEventListener('mouseover', (evt: MouseEvent) => {
		if (held || inserting) return;
		const btn = (evt.target as HTMLElement).closest<HTMLElement>('.bt-template-btn');
		const key = btn?.dataset.previewKey;
		if (key) showPreview(key);
	});
	btns.addEventListener('mouseleave', () => { if (!held && !inserting) showPreview(defaultKey); });

	tmp.append(banner, previewHost);
}

/** The entry for the table on the clipboard: one click turns it into this table. */
export function pasteEntry(deps: EntryDeps, insert: (pasted: PastedRange) => Promise<void>): EmptyEntry {
	return {
		key: 'paste',
		label: t('pasteTable'),
		preview: { hint: t('pasteTableHint') },
		bind: (ctx) => {
			ctx.button.addEventListener('click', () => {
				void (async () => {
					let payload: ClipboardPayload = { text: '', html: '' };
					try {
						for (const item of await activeWindow.navigator.clipboard.read()) {
							if (item.types.includes('text/html')) payload.html = await (await item.getType('text/html')).text();
							if (item.types.includes('text/plain')) payload.text = await (await item.getType('text/plain')).text();
						}
					} catch {
						deps.host.notify(t('pasteFailed'));
						return;
					}
					const pasted = pastedTable(payload);
					if (!pasted) { deps.host.notify(t('pasteTableEmpty')); return; }
					ctx.insert(() => insert(pasted));
				})();
			});
		},
	};
}

/** The entry for one built-in template: one click inserts it. */
export function templateEntry(tpl: (typeof BUILTIN_TEMPLATES)[number], insert: (templateId: string) => Promise<void>): EmptyEntry {
	return {
		key: tpl.id,
		label: pick(tpl.labels),
		preview: { model: parseTable(pick(tpl.content)) },
		bind: (ctx) => { ctx.button.addEventListener('click', () => ctx.insert(() => insert(tpl.id))); },
	};
}

/** The entry for a blank table: pointing at it opens the size picker, and the preview follows the size under the pointer. */
export function blankEntry(deps: EntryDeps, insert: (rows: number, cols: number) => Promise<void>): EmptyEntry {
	const PREVIEW_SIZE = 3;
	return {
		key: 'blank',
		label: t('insertBlankTable'),
		preview: { model: buildBlankTable(PREVIEW_SIZE, PREVIEW_SIZE, deps.defaultTheme()) },
		bind: (ctx) => {
			// The grid size picker renders to document.body (CONFIRMED necessary via
			// live diagnostics — see openGridSizePicker's doc comment for the
			// measured root cause: Obsidian wraps every rendered code block in a
			// `contain: paint` container, which hijacks position:fixed/absolute's
			// containing block AND clips paint to its own ~127px-tall box while the
			// block is still just this empty-state banner; no CSS position value
			// escapes that from inside it). Being outside the buttons' own DOM subtree
			// means moving the mouse up into it fires a genuine mouseleave on them,
			// which would otherwise revert the preview back to the default template
			// mid-pick. Held on the blank-table preview for as long as the picker
			// is open, regardless of where the mouse actually is; see "Hover state
			// & floating popups" for the same class of issue with the hover-strip
			// show/hide machinery.
			let release: (() => void) | null = null;
			const open = () => {
				if (release || ctx.inserting()) return; // already open — mouseenter can re-fire without a leave in between
				ctx.showPreview();
				release = ctx.holdPreview();
				openGridSizePicker({
					scope: deps.scope,
					anchor: ctx.button,
					onConfirm: (rows, cols) => ctx.insert(() => insert(rows, cols)),
					// Cheap regardless of how often the grid-hover fires: every
					// cell in buildBlankTable's output is empty, and renderDataCell's empty-
					// cell branch never awaits MarkdownRenderer — so this whole render
					// resolves within the same microtask flush, well before the next real
					// mouseover (a later browser task) could start an overlapping one. No
					// staleness guard needed as long as that stays true (it would be, e.g.,
					// if a future change gave blank cells default content to render).
					onHover: (rows, cols) => ctx.redraw(buildBlankTable(rows, cols, deps.defaultTheme())),
					onClose: () => { release?.(); release = null; },
				});
			};
			// Hover opens it directly — no click needed, matching the other buttons'
			// hover-to-preview behavior. Click stays wired too (harmless if already
			// open) so it's still reachable via keyboard focus + Enter/Space, which
			// never dispatches a real mouseenter.
			ctx.button.addEventListener('mouseenter', open);
			ctx.button.addEventListener('click', open);
		},
	};
}
