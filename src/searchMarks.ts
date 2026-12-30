import type { MatchOptions, OpenedHit } from './richSearchApi';
import type { SearchPanelFollower } from './searchPanel';
import { markableText, markSpans, type Marked } from '@sdkxyx/rich-table-render/internal';
import { matchText } from './searchMatch';

/**
 * What a view tells the marks about itself. The view decides which cells are its own and which of them the user opened
 * from the results; the marks decide when to draw and when to take away.
 */
export interface MarkedView {
	/** The note or file the view shows, which the search must cover for anything to be marked. */
	path(): string | null;
	/** The cells of the view whose text is matched: its own, and not those of a table drawn inside one of them. */
	cells(): readonly HTMLElement[];
	/** The query to mark when the panel cannot say what it holds (a Rich Search that predates `currentQuery`). */
	fallbackQuery(): MatchOptions | null;
	/** The cell the opened match is in, when it is a cell this view shows; null otherwise. */
	openedCell(hit: OpenedHit): HTMLElement | null;
}

/**
 * The marks the search panel asks a view to show: every match of its query on screen dimmed, and the match the user
 * opened from the results at full strength (contract 5.8 and 5.10). It holds what it has marked so that it can take it
 * away, and nothing else of the view.
 */
export class SearchMarks {
	private marked = new Map<HTMLElement, Marked>();
	private bright: HTMLElement | null = null;

	constructor(private readonly panel: SearchPanelFollower, private readonly view: MarkedView) {}

	/** Takes the marks off the page. They come back on the next `sync` if the panel still has a query. */
	clear(): void {
		for (const undo of this.marked.values()) undo();
		this.forget();
	}

	/** Lets go of the marks without touching the page, for a view whose old content is being replaced as a whole. */
	forget(): void {
		this.marked.clear();
		this.bright = null;
	}

	/**
	 * Marks every match of the panel's query in the view's cells, after taking the old marks off. The panel owns the
	 * lifetime: no query, no marks; clicking, editing and Escape change nothing.
	 */
	sync(): void {
		this.clear();
		const path = this.view.path();
		const host = this.panel.host();
		if (!host || path === null || !this.panel.covers(path)) return;
		const state = this.panel.state();
		const query = state.kind === 'query' ? state.query : state.kind === 'unknown' ? this.view.fallbackQuery() : null;
		if (!query || query.query === '') return;
		for (const cell of this.view.cells()) {
			const spans = matchText(markableText(cell), query, host);
			if (spans.length > 0) this.marked.set(cell, markSpans(cell, spans));
		}
		this.moveBright();
	}

	/**
	 * Draws the match the user opened at full strength and every other one dimmed. Only the class moves: the text is not
	 * marked again. Nothing is bright when the opened match is somewhere else or in a cell with no mark.
	 */
	moveBright(): void {
		if (this.bright) this.marked.get(this.bright)?.setActive(false);
		this.bright = null;
		const hit = this.panel.hit();
		if (!hit) return;
		const cell = this.view.openedCell(hit);
		const marked = cell ? this.marked.get(cell) : undefined;
		if (!cell || !marked) return;
		marked.setActive(true);
		this.bright = cell;
	}
}
