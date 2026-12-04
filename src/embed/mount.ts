import type { Host } from '../host';
import type { SheetDefV2, TableModelV2, WorkbookV3 } from '../model';
import { ChoiceRegistry } from '../choiceRegistry';
import { parseSource, readBlock } from '../parser';
import { hasYamlAdapter } from '../yamlAdapter';
import { renderTable } from '../renderer';
import { renderSheetTabBar } from '../renderSheetTabs';
import { settleRenderedTables } from '../renderAutofit';
import { t, tableVersionTooHighMsg } from '../i18n';
import { CURRENT_TABLE_VERSION } from '../tableVersion';
import { createDefaultHost, createScope, type DefaultHostOptions, type EndableScope } from './defaultHost';
import { installDomExtensions } from './domExtensions';
import { findEmbeds } from './placeholder';

/**
 * Draws the blocks a host has left in a page. The host's pipeline writes a placeholder for each ` ```rich-table `
 * fence (placeholder.ts); this finds them and draws a table into each, with the tab bar for a workbook. It draws; it
 * does not edit. A page that can write back passes `edit` (not part of this first version).
 */
export interface MountOptions extends DefaultHostOptions {
	/** A whole `Host`, when the page has one; replaces the default built from the other options. */
	host?: Host;
	/** Where the note lives, for what resolves against it (a link, an image). */
	sourcePath?: string;
	/** Installs the element helpers the renderer needs before drawing; on by default. Turn it off if the page has them. */
	installDomExtensions?: boolean;
}

export interface Mounted {
	/** The block's placeholder element. */
	element: HTMLElement;
	/** Stops the block: removes its listeners. The element is left as drawn. */
	end(): void;
	/** True when the drawing failed and the element holds a banner in place of the table; a later `mountEmbeds` draws it again. */
	readonly failed: boolean;
}

type Doc = TableModelV2 | WorkbookV3;
const sheetsOf = (doc: Doc): SheetDefV2[] => ('sheets' in doc ? doc.sheets : [doc as unknown as SheetDefV2]);
const activeIdOf = (doc: Doc): string => {
	const sheets = sheetsOf(doc);
	const wanted = 'sheets' in doc ? doc.activeSheetId : undefined;
	return sheets.find(s => s.id === wanted)?.id ?? sheets[0]?.id ?? '';
};

/**
 * Where a block would be, a banner saying why there is no table, and the block as written: a reader cannot tell a blank
 * space from a broken page. The same banner the Obsidian block draws, without its button to the plugin store.
 */
function showBanner(el: HTMLElement, host: Host, icon: string, message: string, detail?: string, source?: string): void {
	el.replaceChildren();
	const doc = el.ownerDocument;
	const banner = doc.createElement('div');
	banner.className = 'bt-version-banner';
	const iconEl = doc.createElement('span');
	iconEl.className = 'bt-version-banner-icon';
	host.icon(iconEl, icon);
	const body = doc.createElement('div');
	body.className = 'bt-version-banner-body';
	const text = doc.createElement('span');
	text.textContent = message;
	body.appendChild(text);
	if (detail) {
		const more = doc.createElement('span');
		more.className = 'bt-version-banner-detail';
		more.textContent = detail;
		body.appendChild(more);
	}
	banner.append(iconEl, body);
	el.appendChild(banner);
	if (source !== undefined) {
		const pre = doc.createElement('pre');
		pre.className = 'bt-unread-source';
		pre.textContent = source;
		el.appendChild(pre);
	}
}

/** Draws one block into `el`. Resolves when the first drawing is done. */
export async function mountEmbed(el: HTMLElement, source: string, options: MountOptions = {}): Promise<Mounted> {
	if (options.installDomExtensions !== false) installDomExtensions(el.ownerDocument.defaultView as Window & typeof globalThis);
	const host = options.host ?? createDefaultHost({ ...options, document: el.ownerDocument });
	const scopes: EndableScope[] = [];
	let failed = false;
	const result: Mounted = { element: el, end: () => { for (const s of scopes.splice(0)) s.end(); }, get failed() { return failed; } };

	// A host's mistake, not a block's: it is thrown, so that it is found, and not drawn as a block that cannot be read.
	if (!hasYamlAdapter()) throw new Error('Rich Table: no YAML reader is installed. Call setYamlAdapter() before mounting a block, or use the script build, which brings one.');
	const read = readBlock(source);
	// An empty block has nothing to show to a reader; the Obsidian block offers a starter table, which is editing.
	if (read.kind === 'empty') { el.replaceChildren(); return result; }
	if (read.kind === 'too-new') { showBanner(el, host, 'arrow-up-circle', tableVersionTooHighMsg(read.version, CURRENT_TABLE_VERSION), undefined, source); return result; }
	if (read.kind === 'unreadable') { showBanner(el, host, 'file-question', t('blockUnreadable'), read.yamlError, source); return result; }

	const doc = parseSource(source);
	// A block whose rows come from a file or a query has none of its own, and this page cannot fetch them: say so
	// rather than draw an empty table (the format specification forbids that).
	const first = sheetsOf(doc)[0];
	if (!first || first.columns.length === 0) { showBanner(el, host, 'file-question', t('embedExternalSource'), undefined, source); return result; }

	let activeId = activeIdOf(doc);
	const sheets = sheetsOf(doc);
	const registry = () => new ChoiceRegistry([]);
	const sourcePath = options.sourcePath ?? '';

	const draw = async () => {
		result.end();
		const scope = createScope();
		scopes.push(scope);
		failed = false;
		el.replaceChildren();
		const body = el.ownerDocument.createElement('div');
		el.appendChild(body);
		const sheet = sheets.find(s => s.id === activeId) ?? sheets[0]!;
		try {
			await renderTable(sheet, registry, body, host, scope, sourcePath, { forceStatusBarPinned: sheets.length > 1 });
			if (sheets.length > 1) {
				renderSheetTabBar({
					container: el, sheets, activeSheetId: activeId, cacheKey: `embed-${sourcePath}`, host, scope,
					onSwitchSheet: id => { activeId = id; void draw(); },
				});
			}
			// What the drawing could not do while detached: the fixes that read the table's real layout. Every host needs
			// them, so they are done here rather than left for each page to remember.
			settleRenderedTables(el);
		} catch (err) {
			// The host's engine, or the page, failed on this block: say so where it would be, with the block as written, and
			// give the cause to whoever develops the page. The other blocks of the page are not touched.
			console.error('Rich Table: a block could not be drawn.', err);
			failed = true;
			result.end();
			showBanner(el, host, 'alert-triangle', t('embedDrawFailed'), err instanceof Error ? err.message : undefined, source);
		}
	};
	await draw();
	return result;
}

/** What each placeholder is drawn from, and how that drawing stands, so a page that is mounted again leaves a block that has not changed alone. */
const drawn = new WeakMap<HTMLElement, { source: string; mounted: Promise<Mounted>; state: 'drawing' | 'drawn' | 'failed' }>();
/**
 * The placeholders that hold a drawing. A drawing listens on the document, so one whose placeholder has left the page
 * (an editor preview replaced its content, a router moved on) has to be ended or its listeners stay. Nothing tells us
 * the placeholder has gone, so each `mountEmbeds` looks. Until then the drawing is held, as its listeners are.
 */
const live = new Set<HTMLElement>();

async function endGone(): Promise<void> {
	for (const element of [...live]) {
		if (element.isConnected) continue;
		live.delete(element);
		const entry = drawn.get(element);
		drawn.delete(element);
		(await entry?.mounted.catch(() => null))?.end();
	}
}

/**
 * Finds every placeholder under `root` and draws each. Safe to call as often as the page changes (an editor preview
 * redraws on every edit, a client-side router on every navigation, an observer on every change including the ones the
 * drawing makes): a block whose text is the one already drawn there, or being drawn there, is left as it is, with the
 * sheet being read; one whose text has changed, or whose last drawing failed, is ended and drawn again.
 *
 * Whether to draw is decided, and the decision recorded, in one step with nothing awaited in between: a second call that
 * arrives while a drawing is awaited has to find it, or both would draw.
 */
export async function mountEmbeds(root: ParentNode = document, options: MountOptions = {}): Promise<Mounted[]> {
	const pending: Promise<Mounted>[] = [];
	void endGone();
	for (const found of findEmbeds(root)) {
		const before = drawn.get(found.element);
		if (before && before.source === found.source && before.state !== 'failed') { pending.push(before.mounted); continue; }
		const entry = { source: found.source, state: 'drawing' as 'drawing' | 'drawn' | 'failed', mounted: null as unknown as Promise<Mounted> };
		entry.mounted = (async () => {
			// The drawing this one replaces is let finish and ended first, so the two never overlap.
			if (before) (await before.mounted.catch(() => null))?.end();
			const mounted = await mountEmbed(found.element, found.source, options);
			entry.state = mounted.failed ? 'failed' : 'drawn';
			return mounted;
		})();
		// A block that could not even be started (a page with no YAML reader) is not kept: the next call tries again.
		entry.mounted.catch(() => { if (drawn.get(found.element) === entry) drawn.delete(found.element); });
		drawn.set(found.element, entry);
		live.add(found.element);
		pending.push(entry.mounted);
	}
	return Promise.all(pending);
}
