/**
 * "Convert to rich-table" — the editor-menu counterpart to pasting a
 * Markdown table onto a header cell (see renderCell.ts's onPasteGridHeader):
 * turns a plain GFM/Markdown pipe table already sitting in the note into a
 * rich-table block in place, instead of requiring the user to first insert an
 * empty block and then paste into it.
 */
import type { TableModelV2 } from './model';
import { genId } from './idGen';
import { parseMarkdownPipeTable, type PastedRange } from './renderClipboard';
import { serializeTable } from './serializer';
import { findAsciiTableAtCursor } from './asciiTable';

/** True when `line` sits inside a fenced code block (```` ``` ```` or `~~~`),
 *  counting fence open/close toggles from the top of the document. Guards
 *  against offering to convert a table found inside ANY code fence — most
 *  importantly a leftover pipe-table mirror inside an existing rich-table
 *  block from before it was removed (see "Backward compatibility" in
 *  CLAUDE.md) — where replacing it would nest a fence inside a fence. */
function isInsideFence(lines: string[], line: number): boolean {
	let inFence = false;
	for (let i = 0; i < line; i++) {
		if (/^\s*(```|~~~)/.test(lines[i] ?? '')) inFence = !inFence;
	}
	return inFence;
}

/**
 * Finds the Markdown table (if any) containing `cursorLine`, by expanding
 * outward while adjacent lines still contain a `|` — the same cheap
 * heuristic `parseMarkdownPipeTable` itself uses for its header/delimiter
 * lines — then validating the whole candidate range through
 * `parseMarkdownPipeTable` itself rather than re-deriving the GFM
 * delimiter-row rule here. Returns null when the cursor isn't on a table row,
 * the candidate range isn't actually a valid table, or it's inside a fence.
 */
export function findMarkdownTableAtCursor(
	lines: string[],
	cursorLine: number,
): { startLine: number; endLine: number; values: string[][] } | null {
	if (isInsideFence(lines, cursorLine)) return null;
	if (!(lines[cursorLine] ?? '').includes('|')) return null;

	let startLine = cursorLine;
	while (startLine > 0 && (lines[startLine - 1] ?? '').includes('|')) startLine--;
	let endLine = cursorLine;
	while (endLine < lines.length - 1 && (lines[endLine + 1] ?? '').includes('|')) endLine++;

	const values = parseMarkdownPipeTable(lines.slice(startLine, endLine + 1).join('\n'));
	if (!values) return null;
	return { startLine, endLine, values };
}

/** Builds a fresh v2 model from a parsed grid — the topmost row becomes
 *  column names, every row below becomes data. Without a header (`hasHeader`
 *  false) every row is data, the columns are unnamed and the header is hidden. Same shape as `buildBlankTable`
 *  (blankTable.ts), just with cell content filled in from `values` instead of
 *  left empty. A data row shorter than the header fills the missing cells
 *  with '' (`row[i] ?? ''`); a data row longer than the header drops the
 *  extra cells — the header's width is what defines the table's column count. */
export function buildTableFromGrid(values: string[][], theme?: string, hasHeader = true): TableModelV2 {
	const colIds = new Set<string>();
	const rowIds = new Set<string>();
	const header = hasHeader ? values[0] ?? [] : Array.from({ length: values[0]?.length ?? 0 }, () => '');
	const columns = header.map(name => ({ id: genId('c', colIds), name }));
	const rows = (hasHeader ? values.slice(1) : values).map(row => {
		const cells: Record<string, string> = {};
		columns.forEach((col, i) => { cells[col.id] = row[i] ?? ''; });
		return { id: genId('r', rowIds), cells };
	});
	return { version: 2, columns, rows, merges: [], styles: [], ...(hasHeader ? {} : { header: false as const }), ...(theme ? { theme } : {}) };
}

/**
 * A table out of what was copied: the first row names the columns, and every column any row reaches is kept, so a
 * header that is shorter than its rows loses none of them. A merge inside the data rows comes along; one that
 * touches the row that became the header has no place there and is left out.
 */
export function buildTableFromPaste(pasted: PastedRange, theme?: string): TableModelV2 {
	const width = pasted.values.reduce((max, row) => Math.max(max, row.length), 0);
	const model = buildTableFromGrid(pasted.values.map(row => Array.from({ length: width }, (_, i) => row[i] ?? '')), theme);
	for (const m of pasted.merges) {
		if (m.r1 < 1) continue;
		const anchorRow = model.rows[m.r1 - 1], endRow = model.rows[m.r2 - 1];
		const anchorCol = model.columns[m.c1], endCol = model.columns[m.c2];
		if (anchorRow && endRow && anchorCol && endCol) model.merges.push({ anchor: `${anchorRow.id}.${anchorCol.id}`, end: `${endRow.id}.${endCol.id}` });
	}
	return model;
}

export interface MarkdownTableConversionPlan {
	startLine: number;
	endLine: number;
	blockText: string;
}

/** Single entry point for main.ts: null when there's nothing convertible at
 *  the cursor, otherwise the exact line range to replace and the replacement
 *  text (fenced block, ready to splice in with Editor.replaceRange). */
export function planMarkdownTableConversion(
	lines: string[],
	cursorLine: number,
	theme?: string,
): MarkdownTableConversionPlan | null {
	const markdown = findMarkdownTableAtCursor(lines, cursorLine);
	const found = findAsciiTableAtCursor(lines, cursorLine) ?? (markdown && { ...markdown, hasHeader: true });
	if (!found) return null;
	const model = buildTableFromGrid(found.values, theme, found.hasHeader);
	const blockText = ['```rich-table', serializeTable(model).trimEnd(), '```'].join('\n');
	return { startLine: found.startLine, endLine: found.endLine, blockText };
}
