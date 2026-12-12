import type { TableModelV2, ColumnDefV2, RowDefV2, StyleRuleV2, MergeRangeV2, AggType, ViewDefV2 } from './model';
import { genId } from './idGen';
import { forget } from './extra';
import { matchesCell, matchesHeaderCell, parseStyleTarget, serializeStyleTarget } from './styleTarget';
import { recomputeFormulas } from './formula';
import { fieldById } from './tasks/taskFields';

/**
 * Structural operations for v2 tables.
 *
 * All row/column references use stable string IDs, not positional indices.
 * afterRowId / afterColId = null means "insert at the beginning".
 * Row operations never include the header row (rows[] is data rows only).
 */
/** The most rows or columns one insert adds; a slip of the finger in the count box must not bury the table. */
export const MAX_INSERT_COUNT = 100;

/** How many an insert adds: a whole number from 1 to MAX_INSERT_COUNT, and 1 for anything else. */
function insertCount(count: number | undefined): number {
	return count !== undefined && Number.isInteger(count) && count >= 1 ? Math.min(count, MAX_INSERT_COUNT) : 1;
}

export type StructuralOpV2 =
	| { type: 'insert-row';      afterRowId: string | null; count?: number }
	| { type: 'delete-row';      rowId: string }
	| { type: 'move-row';        fromRowId: string; toRowId: string }
	| { type: 'move-rows';       rowIds: string[]; beforeRowId: string | null }
	| { type: 'hide-row';        rowId: string }
	| { type: 'show-row-group';  rowIds: string[] }
	| { type: 'insert-col';      afterColId: string | null; count?: number }
	| { type: 'delete-col';      colId: string }
	| { type: 'move-col';        fromColId: string; toColId: string }
	| { type: 'move-cols';       colIds: string[]; beforeColId: string | null }
	| { type: 'hide-col';        colId: string }
	| { type: 'show-col-group';  colIds: string[] }
	| { type: 'merge-cells';     anchorRowId: string; anchorColId: string; endRowId: string; endColId: string }
	| { type: 'unmerge-cells';   anchorRowId: string; anchorColId: string }
	/** Splits an unmerged cell into two stacked rows: inserts a real row right after
	 *  `rowId`, then extends/creates a merge for every OTHER column at `rowId` so
	 *  their content keeps looking like one unbroken block. No-ops if the target
	 *  cell is already part of a merge. */
	| { type: 'split-cell-row';  rowId: string; colId: string }
	/** Column-axis mirror of `split-cell-row`: inserts a column, extends/creates a
	 *  merge for every OTHER row at `colId`. */
	| { type: 'split-cell-col';  rowId: string; colId: string }
	| { type: 'set-cell-content'; rowId: string; colId: string; value: string }
	/** Writes `values[i]` into `cells[i]` as plain cell content — the result of an
	 *  auto-fill, indistinguishable from typing. A cell's formula is dropped (or the
	 *  recompute would put the old result back), and a cell covered by a merge but not
	 *  its anchor is skipped: its value is never rendered. */
	| { type: 'fill-cells'; cells: { rowId: string; colId: string }[]; values: string[] }
	/** Sets or clears (formula: null) a cell's formula source. The cached
	 *  computed value in `cells[colId]` is filled in by recomputeFormulas,
	 *  called at the end of this same reducer — never set directly here. */
	| { type: 'set-cell-formula'; rowId: string; colId: string; formula: string | null }
	| { type: 'set-col-name';    colId: string; name: string }
	| { type: 'set-col-type';    colId: string; colType: string | undefined }
	| { type: 'set-col-width';   colId: string; width: number }
	| { type: 'set-col-align';   colId: string; align: 'left' | 'center' | 'right' | null }
	/** null clears the column's own setting, so it follows the table's. */
	| { type: 'set-col-wrap';    colId: string; wrap: boolean | null }
	/** null clears the table's setting, so columns without their own wrap. */
	| { type: 'set-table-wrap';  wrap: boolean | null }
	| { type: 'set-row-height';  rowId: string; height: number }
	| { type: 'set-cell-style';  rowId: string; colId: string; bg: string | null; color: string | null; size: number | null; bold: boolean | null; italic: boolean | null }
	| { type: 'set-range-style'; target: string; bg: string | null; color: string | null; size: number | null; bold: boolean | null; italic: boolean | null }
	| { type: 'split-range-style'; rangeTarget: string; excludeRowId: string; excludeColId: string }
	/** Sets (or clears, align: null) JUST the align property of whatever
	 *  StyleRuleV2 already exists for `target` (any v2 target string — a
	 *  single cell, a header cell, or a range) — independent of set-cell-style/
	 *  set-range-style's bg/color/etc, which this never touches, since the
	 *  align submenu is its own immediate action, not part of the style
	 *  panel's Apply/Clear form. */
	| { type: 'set-align';       target: string; align: 'left' | 'center' | 'right' | null }
	| { type: 'set-title';       title: string | undefined }
	/** Replaces the task query of a tasks table; a no-op on a table without one. */
	| { type: 'set-tasks-query'; query: string }
	/** Whether a tasks table draws a heading row before each `group by` group. */
	| { type: 'set-tasks-groups'; groups: boolean }
	/** Which property of each task a tasks table's column shows; null clears it. */
	| { type: 'set-col-field'; colId: string; field: string | null }
	| { type: 'set-footer';      footer: string | string[] | undefined }
	| { type: 'set-filter';      colId: string; values: string[] | null }
	/** Adds `agg` to the table-wide active summary rows if absent, removes it if present. */
	| { type: 'toggle-aggregate'; agg: AggType }
	/** Removes `agg` from the active summary rows — the "delete this summary row" action. */
	| { type: 'clear-aggregate'; agg: AggType }
	/** Sets the explicit render order for summary rows (drag-reorder in the row selector). */
	| { type: 'reorder-aggregate'; order: AggType[] }
	| { type: 'set-theme';       theme: string | null }
	| { type: 'toggle-lock' }
	| { type: 'toggle-collapse' }
	| { type: 'set-header'; shown: boolean }
	/** null = unfreeze rows entirely. A count that would split a vertical
	 *  merge across the boundary is rejected (model left unchanged) — see
	 *  canFreezeRows; callers should check that first to show the user why. */
	| { type: 'set-freeze-rows'; count: number | null }
	/** Column-axis mirror of `set-freeze-rows` — see canFreezeCols. */
	| { type: 'set-freeze-cols'; count: number | null }
	/** Manual view width/height in px; null resets to auto (see model.ts). */
	| { type: 'set-view-width';  width: number | null }
	| { type: 'set-view-height'; height: number | null }
	/** null resets to the default ('pinned') — see model.ts's own doc comment
	 *  on why absent means pinned, not hover. */
	| { type: 'set-status-bar-mode'; mode: 'pinned' | 'hover' | null }
	/** Width in px of the status bar's scrollbar section; null resets to the
	 *  fixed initial width (see model.ts). */
	| { type: 'set-status-bar-scroll-width'; width: number | null }
	/** Whole-table visual zoom as a percentage; null resets to 100 (see
	 *  model.ts's own doc comment). Clamped to [ZOOM_MIN, ZOOM_MAX] by the
	 *  reducer (renderZoom.ts), same "clamp centrally, once" reasoning as
	 *  every other numeric field here. */
	| { type: 'set-zoom'; percent: number | null }
	/** merges, if present, are rectangles 0-indexed and relative to the pasted
	 *  block's own top-left (values[0][0]) — the read-back counterpart to a
	 *  copied range's own merges (renderClipboard.ts's buildRangeHtml /
	 *  parseHtmlTableWithMerges). Absent for a plain-text/TSV paste, which has
	 *  no concept of a merge. */
	| { type: 'paste-values';   anchorRowId: string; anchorColId: string; values: string[][]; merges?: { r1: number; c1: number; r2: number; c2: number }[] }
	/** Pasting onto a HEADER cell instead of a data cell — table-format
	 *  conversion (paste a whole copied/typed table, header included, and get
	 *  it as a real rich-table): values[0] becomes column names starting at
	 *  anchorColId (growing columns as needed), values[1..] become data rows
	 *  starting at the very first row (growing rows as needed) — the header-
	 *  anchored counterpart to paste-values, which only ever targets data
	 *  cells and never touches column names. merges are relative to values like
	 *  paste-values'; one that touches the row that becomes the header has no
	 *  shape once that row stops being a data row, so only those inside the
	 *  data rows are kept. */
	| { type: 'paste-values-with-header'; anchorColId: string; values: string[][]; merges?: { r1: number; c1: number; r2: number; c2: number }[] }
	| { type: 'set-sort';       sort: { colId: string; dir: 'asc' | 'desc' } | null }
	/** One-time sort: physically commits the given row order to storage — the
	 *  caller (renderer.ts) computes `rowIds` since it owns the type-aware
	 *  comparators; the reducer just applies the already-decided order. */
	| { type: 'reorder-rows';   rowIds: string[] }
	/** Creates a new view and switches to it immediately (matches how a new
	 *  row/column is both created and left as the natural next target). */
	/** name omitted = derive the display name from groupByColId/dateColId's
	 *  current column header (see ViewDefV2's doc comment in model.ts).
	 *  groupByColId applies to viewType 'kanban', dateColId to 'calendar'. */
	| { type: 'create-view';    name?: string; viewType: 'table' | 'kanban' | 'calendar'; groupByColId?: string; dateColId?: string }
	| { type: 'delete-view';    viewId: string }
	| { type: 'rename-view';    viewId: string; name: string }
	/** Changes a kanban view's group-by column — a no-op for a non-kanban view. */
	| { type: 'set-view-group'; viewId: string; groupByColId: string }
	/** Changes a calendar view's date column — a no-op for a non-calendar view. */
	| { type: 'set-view-date-col'; viewId: string; dateColId: string }
	/** null/absent-matching id = switch back to the default Table view. */
	| { type: 'set-active-view'; viewId: string | null }
	/** Swaps rows and columns wholesale — see transposeModel for the exact
	 *  mapping (old header row becomes a new label column; old columns
	 *  become new rows, named from what used to be their header text). */
	| { type: 'transpose' };

/** Zoom range for `set-zoom` — same bounds the left-toolbar zoom control
 *  (renderer.ts) and the status-bar zoom widget clamp their own step/drag/
 *  typed-input interactions to, so a value can never even be OFFERED that
 *  the reducer would then silently re-clamp to something else. 25% is a
 *  usable floor (much below that and even a large table's text becomes
 *  illegible); 400% covers "zoom in on one dense cell" without inviting a
 *  layout so oversized it stops being useful as a table view at all. */
export const ZOOM_MIN = 25;
export const ZOOM_MAX = 400;
export const ZOOM_DEFAULT = 100;

/** Every operation type, keyed so that adding a variant to StructuralOpV2 without listing it here is a compile error. */
const STRUCTURAL_OP_TYPE_MAP: { [K in StructuralOpV2['type']]: true } = {
	'insert-row': true,
	'delete-row': true,
	'move-row': true,
	'move-rows': true,
	'hide-row': true,
	'show-row-group': true,
	'insert-col': true,
	'delete-col': true,
	'move-col': true,
	'move-cols': true,
	'hide-col': true,
	'show-col-group': true,
	'merge-cells': true,
	'unmerge-cells': true,
	'split-cell-row': true,
	'split-cell-col': true,
	'set-cell-content': true,
	'fill-cells': true,
	'set-cell-formula': true,
	'set-col-name': true,
	'set-col-type': true,
	'set-col-width': true,
	'set-col-align': true,
	'set-col-wrap': true,
	'set-table-wrap': true,
	'set-row-height': true,
	'set-cell-style': true,
	'set-range-style': true,
	'split-range-style': true,
	'set-align': true,
	'set-title': true,
	'set-tasks-query': true,
	'set-tasks-groups': true,
	'set-col-field': true,
	'set-footer': true,
	'set-filter': true,
	'toggle-aggregate': true,
	'clear-aggregate': true,
	'reorder-aggregate': true,
	'set-theme': true,
	'toggle-lock': true,
	'toggle-collapse': true,
	'set-header': true,
	'set-freeze-rows': true,
	'set-freeze-cols': true,
	'set-view-width': true,
	'set-view-height': true,
	'set-status-bar-mode': true,
	'set-status-bar-scroll-width': true,
	'set-zoom': true,
	'paste-values': true,
	'paste-values-with-header': true,
	'set-sort': true,
	'reorder-rows': true,
	'create-view': true,
	'delete-view': true,
	'rename-view': true,
	'set-view-group': true,
	'set-view-date-col': true,
	'set-active-view': true,
	'transpose': true,
};
export const STRUCTURAL_OP_TYPES: ReadonlySet<string> = new Set(Object.keys(STRUCTURAL_OP_TYPE_MAP));


export function applyStructuralOpV2(model: TableModelV2, op: StructuralOpV2): void {
	switch (op.type) {

		// ── Row operations ────────────────────────────────────────────────────
		case 'insert-row': {
			const existing = new Set(model.rows.map(r => r.id));
			const added: RowDefV2[] = [];
			for (let i = insertCount(op.count); i > 0; i--) {
				const row: RowDefV2 = { id: genId('r', existing), cells: {} };
				added.push(row);
			}
			const idx = op.afterRowId === null
				? 0
				: model.rows.findIndex(r => r.id === op.afterRowId) + 1;
			const finalIdx = Math.max(0, idx);
			model.rows.splice(finalIdx, 0, ...added);
			// A new row picks up whatever explicit PER-CELL align override the
			// row directly above it has, column by column — not bg/color/etc
			// (only alignment was asked for), and not a column-wide default
			// (the new row already tracks that automatically via the normal
			// style cascade's fallback, with no bookkeeping needed here). Only
			// an outlier the row above set for itself, so a freshly inserted
			// row visually matches its nearest neighbor instead of reverting
			// to the column default.
			const prevRow = finalIdx > 0 ? model.rows[finalIdx - 1] : undefined;
			if (prevRow) {
				for (const col of model.columns) {
					const prevRule = model.styles.find(s => s.target === `${prevRow.id}.${col.id}`);
					if (!prevRule?.align) continue;
					for (const row of added) model.styles.push({ target: `${row.id}.${col.id}`, align: prevRule.align });
				}
			}
			break;
		}
		case 'delete-row': {
			const idx = model.rows.findIndex(r => r.id === op.rowId);
			if (idx < 0) break;
			// Shrink (not remove) a merge that spans MORE than this one row and
			// happens to have this row as its literal top/bottom boundary — see
			// reanchorMergesForRowDeletion's doc comment. Must run BEFORE the
			// splice below, and before the endsWith-based filter, which still
			// correctly drops any merge that's left with nothing to anchor to
			// (a single-row span whose only row is the one being deleted).
			reanchorMergesForRowDeletion(model, op.rowId);
			model.rows.splice(idx, 1);
			// Remove merges that reference this row
			model.merges = model.merges.filter(m =>
				!m.anchor.startsWith(`${op.rowId}.`) && !m.end.startsWith(`${op.rowId}.`));
			pruneDegenerateMerges(model);
			// Remove cell-level styles referencing this row
			model.styles = model.styles.filter(s =>
				!s.target.startsWith(`${op.rowId}.`) && s.target !== op.rowId);
			break;
		}
		case 'move-row': {
			const fromIdx = model.rows.findIndex(r => r.id === op.fromRowId);
			const toIdx   = model.rows.findIndex(r => r.id === op.toRowId);
			if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) break;
			const snapshots = snapshotRowMergesContaining(model, fromIdx);
			const [row] = model.rows.splice(fromIdx, 1);
			if (row) model.rows.splice(toIdx, 0, row);
			reanchorRowMerges(model, snapshots);
			break;
		}
		case 'move-rows': {
			const snapshots = moveBlock(model.rows, op.rowIds, op.beforeRowId, idx => snapshotRowMergesContaining(model, idx));
			if (snapshots) reanchorRowMerges(model, snapshots);
			break;
		}
		case 'hide-row': {
			const row = model.rows.find(r => r.id === op.rowId);
			if (row) row.hidden = true;
			break;
		}
		case 'show-row-group': {
			for (const id of op.rowIds) {
				const row = model.rows.find(r => r.id === id);
				if (row) delete row.hidden;
			}
			break;
		}

		// ── Column operations ─────────────────────────────────────────────────
		case 'insert-col': {
			const existing = new Set(model.columns.map(c => c.id));
			const added: ColumnDefV2[] = [];
			for (let i = insertCount(op.count); i > 0; i--) {
				const col: ColumnDefV2 = { id: genId('c', existing), name: '' };
				added.push(col);
			}
			const idx = op.afterColId === null
				? 0
				: model.columns.findIndex(c => c.id === op.afterColId) + 1;
			model.columns.splice(Math.max(0, idx), 0, ...added);
			break;
		}
		case 'delete-col': {
			const idx = model.columns.findIndex(c => c.id === op.colId);
			if (idx < 0) break;
			// Column-axis mirror of the delete-row fix above — see
			// reanchorMergesForColumnDeletion's doc comment.
			reanchorMergesForColumnDeletion(model, op.colId);
			model.columns.splice(idx, 1); // takes col.filter with it — no separate cleanup needed
			for (const row of model.rows) {
				delete row.cells[op.colId];
				if (row.formulas) {
					delete row.formulas[op.colId];
					if (Object.keys(row.formulas).length === 0) delete row.formulas;
				}
			}
			model.merges = model.merges.filter(m =>
				!m.anchor.endsWith(`.${op.colId}`) && !m.end.endsWith(`.${op.colId}`));
			pruneDegenerateMerges(model);
			model.styles = model.styles.filter(s =>
				!s.target.endsWith(`.${op.colId}`) && s.target !== op.colId);
			if (model.sort?.colId === op.colId) delete model.sort;
			removeViewsDependentOnColumn(model, op.colId);
			break;
		}
		case 'move-col': {
			const fromIdx = model.columns.findIndex(c => c.id === op.fromColId);
			const toIdx   = model.columns.findIndex(c => c.id === op.toColId);
			if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) break;
			const snapshots = snapshotColMergesContaining(model, fromIdx);
			const [col] = model.columns.splice(fromIdx, 1);
			if (col) model.columns.splice(toIdx, 0, col);
			reanchorColMerges(model, snapshots);
			break;
		}
		case 'move-cols': {
			const snapshots = moveBlock(model.columns, op.colIds, op.beforeColId, idx => snapshotColMergesContaining(model, idx));
			if (snapshots) reanchorColMerges(model, snapshots);
			break;
		}
		case 'hide-col': {
			const col = model.columns.find(c => c.id === op.colId);
			if (col) col.hidden = true;
			break;
		}
		case 'show-col-group': {
			for (const id of op.colIds) {
				const col = model.columns.find(c => c.id === id);
				if (col) delete col.hidden;
			}
			break;
		}

		// ── Cell content ──────────────────────────────────────────────────────
		case 'set-cell-content': {
			const row = model.rows.find(r => r.id === op.rowId);
			if (!row) break;
			if (op.value === '') delete row.cells[op.colId];
			else row.cells[op.colId] = op.value;
			break;
		}
		case 'fill-cells': {
			op.cells.forEach(({ rowId, colId }, i) => {
				const row = model.rows.find(r => r.id === rowId);
				const value = op.values[i];
				if (!row || value === undefined) return;
				const merge = findMergeCoveringCell(model, rowId, colId);
				if (merge && merge.anchor !== `${rowId}.${colId}`) return;
				if (row.formulas) {
					delete row.formulas[colId];
					if (Object.keys(row.formulas).length === 0) delete row.formulas;
				}
				if (value === '') delete row.cells[colId];
				else row.cells[colId] = value;
			});
			break;
		}
		case 'set-cell-formula': {
			const row = model.rows.find(r => r.id === op.rowId);
			if (!row) break;
			if (op.formula === null) {
				if (row.formulas) {
					delete row.formulas[op.colId];
					if (Object.keys(row.formulas).length === 0) delete row.formulas;
				}
			} else {
				row.formulas = { ...row.formulas, [op.colId]: op.formula };
			}
			break;
		}
		case 'set-col-name': {
			const col = model.columns.find(c => c.id === op.colId);
			if (col) col.name = op.name;
			break;
		}
		case 'set-col-type': {
			const col = model.columns.find(c => c.id === op.colId);
			if (!col) break;
			const oldType = col.type;
			if (op.colType) col.type = op.colType; else delete col.type;
			// A kanban view needs its group column to stay a choice type, a calendar
			// view needs its date column to stay 'date' — any change at all (not just
			// away from a choice/date type specifically) invalidates a view depending
			// on this column, since operations.ts has no access to the choice registry
			// to judge whether a new type is "still choice-like".
			if (col.type !== oldType) removeViewsDependentOnColumn(model, op.colId);
			break;
		}

		// ── Merges ────────────────────────────────────────────────────────────
		case 'merge-cells': {
			const anchor = `${op.anchorRowId}.${op.anchorColId}`;
			const end    = `${op.endRowId}.${op.endColId}`;
			const r1 = resolveMergeRowIndex(model, op.anchorRowId);
			const r2 = resolveMergeRowIndex(model, op.endRowId);
			const c1 = model.columns.findIndex(c => c.id === op.anchorColId);
			const c2 = model.columns.findIndex(c => c.id === op.endColId);
			// Absorb any existing merge this new one overlaps — not just one
			// sharing its exact anchor (see clearMergesOverlapping's own doc
			// comment for why a same-anchor-only check isn't enough).
			if (r1 !== undefined && r2 !== undefined && c1 >= 0 && c2 >= 0) clearMergesOverlapping(model, r1, r2, c1, c2);
			// Every reader resolves a merge's value from its literal anchor cell
			// alone (resolveCellValue / getMergeOrigin+renderRow) — merging used
			// to push whatever the anchor cell already held verbatim, silently
			// dropping content that lived on any OTHER cell in the rectangle if
			// the anchor itself happened to be empty (reported: merging A1+A2
			// when only A2 had a value left the merged cell blank). Fixed by
			// promoting the first non-empty cell in the rectangle (row-major,
			// anchor itself checked first) onto the anchor before the merge is
			// recorded, and clearing that source cell's own content — matching
			// the same "value lives only on the anchor" invariant every other
			// merge-aware reader already assumes.
			if (r1 !== undefined && r2 !== undefined && c1 >= 0 && c2 >= 0 && getMemberCellValue(model, op.anchorRowId, op.anchorColId) === '') {
				const rLo = Math.min(r1, r2), rHi = Math.max(r1, r2);
				const cLo = Math.min(c1, c2), cHi = Math.max(c1, c2);
				outer:
				for (let ri = rLo; ri <= rHi; ri++) {
					const rId = ri === -1 ? 'header' : model.rows[ri]?.id;
					if (!rId) continue;
					for (let ci = cLo; ci <= cHi; ci++) {
						if (ri === r1 && ci === c1) continue; // the anchor itself — already confirmed empty
						const cId = model.columns[ci]?.id;
						if (!cId) continue;
						if (getMemberCellValue(model, rId, cId) !== '') {
							carryMergeValue(model, rId, cId, op.anchorRowId, op.anchorColId);
							break outer;
						}
					}
				}
			}
			model.merges.push({ anchor, end });
			break;
		}
		case 'unmerge-cells': {
			const anchor = `${op.anchorRowId}.${op.anchorColId}`;
			model.merges = model.merges.filter(m => m.anchor !== anchor);
			break;
		}
		case 'split-cell-row': {
			const covering0 = findMergeCoveringCell(model, op.rowId, op.colId);
			if (covering0) { splitMergedCellIntoRows(model, covering0) || halveMerge(model, covering0, 'rows'); break; }
			// The header has no entry in model.rows at all (it's derived from
			// column.name, not a row) — splitting it inserts the new row at the
			// very top, same position as insert-row's afterRowId: null. Every
			// other line below already treats op.rowId as an opaque ID string
			// (used to build target strings / look up merges/styles), so
			// 'header' flows through those unchanged — this index lookup was
			// the only place assuming a real row.
			const rowIdx = op.rowId === 'header' ? -1 : model.rows.findIndex(r => r.id === op.rowId);
			if (op.rowId !== 'header' && rowIdx < 0) break;
			const existingIds = new Set(model.rows.map(r => r.id));
			const newRow: RowDefV2 = { id: genId('r', existingIds), cells: {} };
			model.rows.splice(rowIdx + 1, 0, newRow);
			const cover = mergeCoverIndex(model);
			for (const col of model.columns) {
				if (col.id === op.colId) continue;
				const covering = cover.find(op.rowId, col.id);
				if (!covering) {
					const added = { anchor: `${op.rowId}.${col.id}`, end: `${newRow.id}.${col.id}` };
					model.merges.push(added);
					cover.add(added);
				} else {
					const [endRowId, endColId] = splitAnchor(covering.end);
					if (endRowId === op.rowId) { covering.end = `${newRow.id}.${endColId}`; cover.refresh(covering); }
					// else: the merge already extends past this row — the new row is
					// physically inside its span, so it's absorbed automatically (merges
					// resolve by ID, not position) and needs no change here.
				}
			}
			// Every OTHER column's merged span already resolves its style from the
			// unchanged anchor row (op.rowId), so it keeps looking right for free. The
			// split TARGET column's cell in the new row is the one genuinely new,
			// unmerged cell — carry over op.rowId's own row-level style so it doesn't
			// default to unstyled and visually break the row.
			extendStylesPastSplitRow(model, op.rowId, newRow.id);
			// The split target cell's OWN cell-specific style (if the user set one
			// directly on this exact cell, not row-wide) is the most common thing a
			// user actually tests first — carry it to the new row's "twin" cell too.
			duplicateCellStyle(model, op.rowId, op.colId, newRow.id, op.colId);
			break;
		}
		case 'split-cell-col': {
			const covering0 = findMergeCoveringCell(model, op.rowId, op.colId);
			if (covering0) { splitMergedCellIntoCols(model, covering0) || halveMerge(model, covering0, 'cols'); break; }
			const colIdx = model.columns.findIndex(c => c.id === op.colId);
			if (colIdx < 0) break;
			const existingIds = new Set(model.columns.map(c => c.id));
			const newCol: ColumnDefV2 = { id: genId('c', existingIds), name: '' };
			model.columns.splice(colIdx + 1, 0, newCol);
			// The header row is never the split target — it's always "another row" whose
			// shape should be preserved, same as every data row below. 'header' is the
			// sentinel row ID resolveMergeRowIndex()/findMergeCoveringCell() treat as one
			// position before the first data row (see renderGridHelpers.ts).
			const cover = mergeCoverIndex(model);
			for (const rId of ['header', ...model.rows.map(r => r.id)]) {
				if (rId === op.rowId) continue;
				const covering = cover.find(rId, op.colId);
				if (!covering) {
					const added = { anchor: `${rId}.${op.colId}`, end: `${rId}.${newCol.id}` };
					model.merges.push(added);
					cover.add(added);
				} else {
					const [endRowId, endColId] = splitAnchor(covering.end);
					if (endColId === op.colId) { covering.end = `${endRowId}.${newCol.id}`; cover.refresh(covering); }
					// else: already extends past this column — absorbed automatically.
				}
			}
			// Column-axis mirror of the row-style carry-over above: every OTHER row's
			// merged span still resolves via the unchanged anchor column (op.colId);
			// only the split target row's new, unmerged cell in the new column needs
			// op.colId's own whole-column style copied over.
			extendStylesPastSplitCol(model, op.colId, newCol.id);
			// Column-axis mirror of the cell-specific carry-over above.
			duplicateCellStyle(model, op.rowId, op.colId, op.rowId, newCol.id);
			break;
		}

		// ── Styles ────────────────────────────────────────────────────────────
		case 'set-cell-style': {
			const target = `${op.rowId}.${op.colId}`;
			applyStylePropsV2(model, target, op.bg, op.color, op.size, op.bold, op.italic);
			break;
		}
		case 'set-range-style': {
			const { target, bg, color, size, bold, italic } = op;
			const isClearing = bg === null && color === null && size === null && bold === null && italic === null;
			if (isClearing) {
				// Remove all style rules that touch any cell in the cleared area.
				model.styles = model.styles.filter(rule => !styleRulesOverlapV2(rule.target, target, model));
				break;
			}
			applyStylePropsV2(model, target, bg, color, size, bold, italic);
			break;
		}
		case 'split-range-style': {
			splitRangeStyleV2(model, op.rangeTarget, op.excludeRowId, op.excludeColId);
			break;
		}
		case 'set-align': {
			let rule = model.styles.find(s => s.target === op.target);
			if (rule) forget(rule, 'align');
			if (op.align === null) {
				if (rule) { delete rule.align; pruneStyleRuleIfEmptyV2(model, rule); }
				break;
			}
			if (!rule) { rule = { target: op.target }; model.styles.push(rule); }
			rule.align = op.align;
			break;
		}

		// ── Dimensions ────────────────────────────────────────────────────────
		case 'set-col-width': {
			const col = model.columns.find(c => c.id === op.colId);
			if (!col) break;
			// Same "0 or below clears it" convention as set-row-height below — a
			// column with no width is auto: it tracks its own content width even
			// while a sibling column has an explicit one (see renderer.ts's
			// colgroup build + the post-render measurement pass in tableBlock.ts),
			// rather than the flat colMinWidth() floor it fell back to before.
			if (op.width > 0) col.width = op.width;
			else delete col.width;
			break;
		}
		case 'set-col-align': {
			const col = model.columns.find(c => c.id === op.colId);
			if (!col) break;
			forget(col, 'align');
			if (op.align) col.align = op.align;
			else delete col.align;
			break;
		}
		case 'set-col-wrap': {
			const col = model.columns.find(c => c.id === op.colId);
			if (!col) break;
			if (op.wrap === null) delete col.wrap;
			else col.wrap = op.wrap;
			break;
		}
		case 'set-table-wrap': {
			if (op.wrap === null) delete model.wrap;
			else model.wrap = op.wrap;
			break;
		}
		case 'set-row-height': {
			const row = model.rows.find(r => r.id === op.rowId);
			if (!row) break;
			if (op.height > 0) row.height = op.height;
			else delete row.height;
			break;
		}

		// ── Metadata ──────────────────────────────────────────────────────────
		case 'set-title': {
			if (op.title) model.title = op.title; else delete model.title;
			break;
		}
		case 'set-tasks-query': {
			if (model.tasks) model.tasks = { ...model.tasks, query: op.query };
			break;
		}
		case 'set-tasks-groups': {
			if (!model.tasks) break;
			if (op.groups) model.tasks.groups = true; else delete model.tasks.groups;
			break;
		}
		case 'set-col-field': {
			const col = model.columns.find(c => c.id === op.colId);
			if (!col) break;
			// A name or an alignment the user gave the column stays; one still as its old field had it follows the field.
			const from = col.field ? fieldById(col.field) : undefined;
			const to = op.field === null ? undefined : fieldById(op.field);
			const named = col.name !== '' && col.name !== from?.label;
			const aligned = col.align !== from?.align;
			if (op.field === null) delete col.field;
			else col.field = op.field;
			if (!named) col.name = to?.label ?? '';
			if (!aligned) {
				forget(col, 'align');
				if (to?.align) col.align = to.align;
				else delete col.align;
			}
			break;
		}
		case 'set-footer': {
			if (op.footer !== undefined) model.footer = op.footer; else delete model.footer;
			break;
		}
		case 'set-filter': {
			const { colId, values } = op;
			const col = model.columns.find(c => c.id === colId);
			if (!col) break;
			if (!values || values.length === 0) delete col.filter;
			else col.filter = values;
			break;
		}
		case 'toggle-aggregate': {
			const list = model.aggregate ?? [];
			const next = list.includes(op.agg) ? list.filter(a => a !== op.agg) : [...list, op.agg];
			if (next.length === 0) delete model.aggregate;
			else model.aggregate = next;
			break;
		}
		case 'clear-aggregate': {
			if (!model.aggregate) break;
			const next = model.aggregate.filter(a => a !== op.agg);
			if (next.length === 0) delete model.aggregate;
			else model.aggregate = next;
			break;
		}
		case 'reorder-aggregate': {
			if (op.order.length === 0) delete model.aggregate;
			else model.aggregate = op.order;
			break;
		}
		case 'set-theme':
			if (op.theme) model.theme = op.theme;
			else delete model.theme;
			break;
		case 'toggle-lock':
			model.locked = !model.locked || undefined;
			break;
		case 'toggle-collapse':
			model.collapsed = !model.collapsed || undefined;
			break;
		case 'set-header':
			if (op.shown) delete model.header; else model.header = false;
			break;
		case 'set-freeze-rows':
			if (op.count === null) { delete model.freezeRows; break; }
			if (!canFreezeRows(model, op.count)) break; // see canFreezeRows' doc comment
			model.freezeRows = op.count;
			break;
		case 'set-freeze-cols':
			if (op.count === null) { delete model.freezeCols; break; }
			if (!canFreezeCols(model, op.count)) break;
			model.freezeCols = op.count;
			break;
		case 'set-view-width':
			if (op.width === null || !(op.width > 0)) delete model.viewWidth;
			else model.viewWidth = Math.round(op.width);
			break;
		case 'set-view-height':
			if (op.height === null || !(op.height > 0)) delete model.viewHeight;
			else model.viewHeight = Math.round(op.height);
			break;
		case 'set-status-bar-mode':
			forget(model, 'statusBarMode');
			if (op.mode === 'pinned' || op.mode === 'hover') model.statusBarMode = op.mode;
			else delete model.statusBarMode;
			break;
		case 'set-status-bar-scroll-width':
			if (op.width === null || !(op.width > 0)) delete model.statusBarScrollWidth;
			else model.statusBarScrollWidth = Math.round(op.width);
			break;
		case 'set-zoom':
			if (op.percent === null || op.percent === ZOOM_DEFAULT) delete model.zoom;
			else model.zoom = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, op.percent)));
			break;
		case 'set-sort':
			// Changing the sort keeps what the block says of it that this build does not read; clearing it removes all.
			forget(model, 'sort');
			if (op.sort) model.sort = model.sort?.extra ? { ...op.sort, extra: model.sort.extra } : op.sort; else delete model.sort;
			break;
		case 'reorder-rows': {
			const byId = new Map(model.rows.map(r => [r.id, r]));
			const reordered = op.rowIds.map(id => byId.get(id)).filter((r): r is RowDefV2 => !!r);
			// Bail out rather than drop rows if the id set no longer matches exactly
			// (e.g. a row was deleted in the same batch before this op applied).
			if (reordered.length !== model.rows.length) break;
			model.rows = reordered;
			break;
		}

		// ── Views ────────────────────────────────────────────────────────────────
		case 'create-view': {
			// A second kanban/calendar view driven by the SAME column would look and
			// behave identically to the first one — views don't have their own
			// independent filter/sort yet (see ViewDefV2's doc comment in model.ts),
			// so there's nothing to actually differentiate them by. Switch to the
			// existing one instead of creating a confusing, functionally-duplicate view.
			if (op.viewType === 'kanban' && op.groupByColId) {
				const dupe = model.views?.find(v => v.type === 'kanban' && v.kanban?.groupByColId === op.groupByColId);
				if (dupe) { model.activeViewId = dupe.id; break; }
			}
			if (op.viewType === 'calendar' && op.dateColId) {
				const dupe = model.views?.find(v => v.type === 'calendar' && v.calendar?.dateColId === op.dateColId);
				if (dupe) { model.activeViewId = dupe.id; break; }
			}
			const existing = new Set((model.views ?? []).map(v => v.id));
			const id = genId('v', existing);
			const view: ViewDefV2 = { id, type: op.viewType };
			if (op.name) view.name = op.name;
			if (op.viewType === 'kanban' && op.groupByColId) view.kanban = { groupByColId: op.groupByColId };
			if (op.viewType === 'calendar' && op.dateColId) view.calendar = { dateColId: op.dateColId };
			model.views ??= [];
			model.views.push(view);
			model.activeViewId = id;
			break;
		}
		case 'delete-view': {
			if (!model.views) break;
			model.views = model.views.filter(v => v.id !== op.viewId);
			if (model.activeViewId === op.viewId) delete model.activeViewId;
			break;
		}
		case 'rename-view': {
			const view = model.views?.find(v => v.id === op.viewId);
			if (view) view.name = op.name;
			break;
		}
		case 'set-view-group': {
			const view = model.views?.find(v => v.id === op.viewId);
			if (view && view.type === 'kanban') view.kanban = { ...view.kanban, groupByColId: op.groupByColId };
			break;
		}
		case 'set-view-date-col': {
			const view = model.views?.find(v => v.id === op.viewId);
			if (view && view.type === 'calendar') view.calendar = { ...view.calendar, dateColId: op.dateColId };
			break;
		}
		case 'set-active-view': {
			const view = op.viewId ? model.views?.find(v => v.id === op.viewId) : undefined;
			if (view) model.activeViewId = view.id; else delete model.activeViewId;
			break;
		}

		case 'transpose': {
			transposeModel(model);
			break;
		}

		// ── Paste (from Excel/clipboard) ────────────────────────────────────────
		case 'paste-values': {
			const { anchorRowId, anchorColId, values, merges } = op;
			if (values.length === 0) break;
			const rowStart = model.rows.findIndex(r => r.id === anchorRowId);
			const colStart = model.columns.findIndex(c => c.id === anchorColId);
			if (rowStart < 0 || colStart < 0) break;
			const numRows = values.length;
			const numCols = values.reduce((max, r) => Math.max(max, r.length), 0);

			const existingRowIds = new Set(model.rows.map(r => r.id));
			while (model.rows.length < rowStart + numRows) {
				model.rows.push({ id: genId('r', existingRowIds), cells: {} });
			}
			const existingColIds = new Set(model.columns.map(c => c.id));
			while (model.columns.length < colStart + numCols) {
				model.columns.push({ id: genId('c', existingColIds), name: '' });
			}

			for (let r = 0; r < numRows; r++) {
				const row = model.rows[rowStart + r];
				const rowValues = values[r];
				if (!row || !rowValues) continue;
				for (let c = 0; c < rowValues.length; c++) {
					const col = model.columns[colStart + c];
					if (!col) continue;
					const value = rowValues[c] ?? '';
					if (value === '') delete row.cells[col.id];
					else row.cells[col.id] = value;
				}
			}

			// Reconstructs the copied range's own merges at the destination —
			// rows/columns are already grown above, so every absolute index below
			// is guaranteed to resolve to a real row/column. Only positions the
			// SOURCE range itself merged are touched; a destination merge that
			// doesn't overlap any of THESE rectangles is left exactly as it was —
			// pasting a plain (unmerged) source cell onto an unrelated existing
			// merge elsewhere in the destination isn't itself a conflict to
			// resolve. Matches Excel's own "just make it work" paste behaviour
			// rather than rejecting the paste outright over a merge mismatch.
			for (const rel of merges ?? []) {
				const r1 = rowStart + rel.r1, r2 = rowStart + rel.r2;
				const c1 = colStart + rel.c1, c2 = colStart + rel.c2;
				const anchorRow = model.rows[r1], endRow = model.rows[r2];
				const anchorCol = model.columns[c1], endCol = model.columns[c2];
				if (!anchorRow || !endRow || !anchorCol || !endCol) continue;
				clearMergesOverlapping(model, r1, r2, c1, c2);
				model.merges.push({ anchor: `${anchorRow.id}.${anchorCol.id}`, end: `${endRow.id}.${endCol.id}` });
			}
			break;
		}
		case 'paste-values-with-header': {
			const { anchorColId, values } = op;
			if (values.length === 0) break;
			const colStart = model.columns.findIndex(c => c.id === anchorColId);
			if (colStart < 0) break;
			const header = values[0] ?? [];
			const dataRows = values.slice(1);
			const numCols = Math.max(header.length, dataRows.reduce((max, r) => Math.max(max, r.length), 0));

			const existingColIds = new Set(model.columns.map(c => c.id));
			while (model.columns.length < colStart + numCols) {
				model.columns.push({ id: genId('c', existingColIds), name: '' });
			}
			for (let c = 0; c < header.length; c++) {
				const col = model.columns[colStart + c];
				if (col) col.name = header[c] ?? '';
			}

			const existingRowIds = new Set(model.rows.map(r => r.id));
			while (model.rows.length < dataRows.length) {
				model.rows.push({ id: genId('r', existingRowIds), cells: {} });
			}
			for (let r = 0; r < dataRows.length; r++) {
				const row = model.rows[r];
				const rowValues = dataRows[r];
				if (!row || !rowValues) continue;
				for (let c = 0; c < rowValues.length; c++) {
					const col = model.columns[colStart + c];
					if (!col) continue;
					const value = rowValues[c] ?? '';
					if (value === '') delete row.cells[col.id];
					else row.cells[col.id] = value;
				}
			}

			for (const rel of op.merges ?? []) {
				if (rel.r1 < 1) continue;
				const anchorRow = model.rows[rel.r1 - 1], endRow = model.rows[rel.r2 - 1];
				const anchorCol = model.columns[colStart + rel.c1], endCol = model.columns[colStart + rel.c2];
				if (!anchorRow || !endRow || !anchorCol || !endCol) continue;
				clearMergesOverlapping(model, rel.r1 - 1, rel.r2 - 1, colStart + rel.c1, colStart + rel.c2);
				model.merges.push({ anchor: `${anchorRow.id}.${anchorCol.id}`, end: `${endRow.id}.${endCol.id}` });
			}
			break;
		}
	}

	reconcileFreeze(model);
	recomputeFormulas(model);
}

/**
 * Keeps `freezeRows`/`freezeCols` valid after any operation.
 *
 * A freeze boundary may not cut through a merged cell — the frozen region would
 * have to render half of one — so the counts are validated when they're set. But
 * they can also be invalidated LATER, by an operation that has nothing to do with
 * freeze: merging cells across the boundary, or splitting a cell so that a merge
 * grows past it. Nothing reconciled that, so the count stayed in the model while
 * the renderer quietly refused to apply it: the frozen rows simply stopped being
 * frozen, with the saved table still claiming they were.
 *
 * Reconciled here, at the end of the one reducer every operation goes through,
 * rather than in each operation that could break it — that list is not closed, and
 * the ones missing from it would fail silently in exactly the same way.
 *
 * The newer intent wins: the operation the user just performed is kept and the
 * older freeze setting shrinks to the largest count that still works (possibly 0,
 * i.e. header only, or dropped entirely). Shrinking rather than growing because
 * growing would freeze rows the user never asked to freeze.
 */
function reconcileFreeze(model: TableModelV2): void {
	if (model.freezeRows !== undefined && !canFreezeRows(model, model.freezeRows)) {
		let count = model.freezeRows - 1;
		while (count >= 0 && !canFreezeRows(model, count)) count--;
		if (count >= 0) model.freezeRows = count;
		else delete model.freezeRows;
	}
	if (model.freezeCols !== undefined && !canFreezeCols(model, model.freezeCols)) {
		let count = model.freezeCols - 1;
		// 0 frozen columns is the same as none at all, unlike rows where 0 still
		// means "the header row" — so stop at 1 and drop the setting below that.
		while (count >= 1 && !canFreezeCols(model, count)) count--;
		if (count >= 1) model.freezeCols = count;
		else delete model.freezeCols;
	}
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Splits a merge anchor/end string ("rowId.colId") into its two ID parts. */
function splitAnchor(target: string): [string, string] {
	const dot = target.indexOf('.');
	return dot < 0 ? [target, ''] : [target.slice(0, dot), target.slice(dot + 1)];
}

/**
 * Resolves a merge anchor/end row-ID string to a 0-based row index, treating the
 * literal sentinel `'header'` (a header-only merge's row ID, see `renderer.ts`'s
 * header drag-to-select and `renderGridHelpers.ts`'s identical helper) as index
 * -1 — one position before the first data row. Real row IDs are never literally
 * `'header'` (they're generated as `r_xxxxxx`), so there's no collision.
 */
export function resolveMergeRowIndex(model: TableModelV2, id: string): number | undefined {
	if (id === 'header') return -1;
	const idx = model.rows.findIndex(r => r.id === id);
	return idx >= 0 ? idx : undefined;
}

/**
 * Raw content of a "rowId.colId" cell, for merge bookkeeping — the header
 * sentinel row has no `model.rows` entry of its own, so its "cell content"
 * is a column's `name` instead (matching what renderRow actually displays
 * for a header cell); every other row reads/writes its `cells` record.
 * Shared by merge-cells (find the first non-empty cell in a rectangle) and
 * the row/col-deletion reanchor helpers (carry a merge's value forward when
 * the row/column being deleted IS the merge's literal anchor).
 */
function getMemberCellValue(model: TableModelV2, rowId: string, colId: string): string {
	if (rowId === 'header') return model.columns.find(c => c.id === colId)?.name ?? '';
	return model.rows.find(r => r.id === rowId)?.cells[colId] ?? '';
}

function setMemberCellValue(model: TableModelV2, rowId: string, colId: string, value: string): void {
	if (rowId === 'header') {
		const col = model.columns.find(c => c.id === colId);
		if (col) col.name = value;
		return;
	}
	const row = model.rows.find(r => r.id === rowId);
	if (!row) return;
	if (value === '') delete row.cells[colId];
	else row.cells[colId] = value;
}

/** Moves a merge's content-holding value from one cell to another and clears
 *  the source — used wherever a merge's boundary is reanchored onto a
 *  DIFFERENT cell than the one that used to hold the value (see
 *  reanchorMergesForRowDeletion/ColumnDeletion's own comments): every reader
 *  (resolveCellValue, getMergeOrigin/renderRow) looks up a merge's content
 *  via its literal `anchor` field, so simply repointing that field onto a
 *  cell with no content of its own would silently drop the merge's value. */
function carryMergeValue(model: TableModelV2, fromRowId: string, fromColId: string, toRowId: string, toColId: string): void {
	const value = getMemberCellValue(model, fromRowId, fromColId);
	if (!value) return; // nothing to carry — the source cell was already empty
	setMemberCellValue(model, toRowId, toColId, value);
	setMemberCellValue(model, fromRowId, fromColId, '');
}

/**
 * Whether freezing the header plus the first `count` data rows is valid —
 * false if it would split a VERTICAL merge (one spanning more than one row)
 * across the boundary. A merge confined to a single row — even one spanning
 * many columns — never crosses a row boundary at all and is always fine,
 * regardless of `count`; only a merge's row-span (not its column-span)
 * matters here. Callers (the reducer, and the UI before it dispatches so it
 * can tell the user why) should both go through this rather than
 * duplicating the check.
 */
export function canFreezeRows(model: TableModelV2, count: number): boolean {
	if (count < 0 || count > model.rows.length) return false;
	for (const m of model.merges) {
		const [anchorRowId] = splitAnchor(m.anchor);
		const [endRowId]    = splitAnchor(m.end);
		const r1 = resolveMergeRowIndex(model, anchorRowId);
		const r2 = resolveMergeRowIndex(model, endRowId);
		if (r1 === undefined || r2 === undefined) continue;
		const lo = Math.min(r1, r2), hi = Math.max(r1, r2);
		if (lo === hi) continue; // single row — can't cross a row boundary
		if (lo < count && hi >= count) return false;
	}
	return true;
}

/** Column-axis mirror of {@link canFreezeRows} — invalid if a HORIZONTAL
 *  merge (spanning more than one column) crosses the `count` boundary. A
 *  merge confined to a single column, however many rows it spans, is always
 *  fine. */
export function canFreezeCols(model: TableModelV2, count: number): boolean {
	if (count < 0 || count > model.columns.length) return false;
	for (const m of model.merges) {
		const [, anchorColId] = splitAnchor(m.anchor);
		const [, endColId]    = splitAnchor(m.end);
		const c1 = model.columns.findIndex(c => c.id === anchorColId);
		const c2 = model.columns.findIndex(c => c.id === endColId);
		if (c1 < 0 || c2 < 0) continue;
		const lo = Math.min(c1, c2), hi = Math.max(c1, c2);
		if (lo === hi) continue; // single column — can't cross a column boundary
		if (lo < count && hi >= count) return false;
	}
	return true;
}

/**
 * Swaps rows and columns wholesale, mutating `model` in place — a literal
 * transpose of the WHOLE display grid, header included, then the result's
 * own first column is promoted to be the new header (there is nowhere else
 * for old header text to go; the new table needs a header of its own, and
 * the old first column's values are exactly what lines up with it):
 *
 *   - Old column 0 becomes the new table's header: new column m's name is
 *     old column 0's value at old row-axis position (m - 1) — m = 0 is the
 *     header itself, so new column 0 is named after old column 0's own name.
 *   - Every OTHER old column (1..C-1) becomes one new row, holding what used
 *     to be that column's own values (including its old name, which lands in
 *     the new row's column-0 cell).
 *
 * The two axes are exact duals of each other: the old header (old row-axis
 * position -1) becomes new column 0, and old column 0 (old column-axis
 * position 0) becomes the new header — same relationship, same direction,
 * just the other axis. `colForOldRowPos`/`rowForOldColPos` below apply that
 * symmetrically to every merge and style target, including ones with a
 * corner still inside old column 0 (which lands on the new header, via the
 * `'header'` sentinel, rather than having nowhere to go) — nothing is
 * dropped for touching that column specifically. Only things keyed to a
 * specific old COLUMN identity that genuinely has no row-or-header shape at
 * all — `type`/`filter`, row `formulas`, `sort`, `views`, `aggregate` — are
 * dropped, same as before.
 *
 * This is genuinely a transpose, not an approximation of one: apply it twice
 * and every value returns to its original cell, because both axes shrink
 * back exactly as far as they grew.
 */
function transposeModel(model: TableModelV2): void {
	const oldColumns = model.columns;
	const oldRows = model.rows;
	const R = oldRows.length;
	const C = oldColumns.length;
	const oldCol0 = oldColumns[0];

	const colIds = new Set<string>();
	const rowIds = new Set<string>();
	// newColIds[m]: m = 0 is the new header itself; m = i + 1 is old row i.
	const newColIds: string[] = [];
	for (let m = 0; m <= R; m++) newColIds.push(genId('c', colIds));
	// newRowIds[k]: old column (k + 1) — old column 0 became the header, so
	// it isn't one of these.
	const newRowIds: string[] = [];
	for (let k = 0; k < C - 1; k++) newRowIds.push(genId('r', rowIds));

	// Old row-axis position (-1 = header, 0..R-1 = a real row) → new column id.
	const colForOldRowPos = (pos: number): string => newColIds[pos + 1]!;
	// Old column position (0..C-1) → new row id, or the literal 'header'
	// sentinel for position 0 — the exact mirror of colForOldRowPos(-1).
	const rowForOldColPos = (pos: number): string => (pos === 0 ? 'header' : newRowIds[pos - 1]!);
	const oldColPos = (colId: string): number => oldColumns.findIndex(c => c.id === colId);
	// Old row-axis position -1..R-1 → old column 0's own value there (the
	// text that becomes a new column's name).
	const oldCol0ValueAt = (oldRowPos: number): string =>
		oldRowPos === -1 ? (oldCol0?.name ?? '') : (oldCol0 ? (oldRows[oldRowPos]?.cells[oldCol0.id] ?? '') : '');
	// A resolved row — real id or 'header' — as the correct StyleTargetV2 kind
	// for "this whole row" / "this one cell", since 'row'/'cell' can't hold
	// the literal 'header' id themselves (that's what 'header'/'header-cell' are for).
	const rowStyleTarget = (rowId: string): string =>
		serializeStyleTarget(rowId === 'header' ? { kind: 'header' } : { kind: 'row', rowId });
	const cellStyleTarget = (rowId: string, colId: string): string =>
		serializeStyleTarget(rowId === 'header' ? { kind: 'header-cell', colId } : { kind: 'cell', rowId, colId });

	const newColumns: ColumnDefV2[] = newColIds.map((id, m) => {
		const col: ColumnDefV2 = { id, name: oldCol0ValueAt(m - 1) };
		if (m > 0 && oldRows[m - 1]?.hidden) col.hidden = true;
		return col;
	});

	const newRows: RowDefV2[] = newRowIds.map((id, k) => {
		const oldCol = oldColumns[k + 1];
		const cells: Record<string, string> = {};
		if (oldCol) {
			const headerVal = oldCol.name ?? '';
			if (headerVal !== '') cells[newColIds[0]!] = headerVal;
			for (let i = 0; i < R; i++) {
				const v = oldRows[i]?.cells[oldCol.id] ?? '';
				if (v !== '') cells[newColIds[i + 1]!] = v;
			}
		}
		const row: RowDefV2 = { id, cells };
		if (oldCol?.hidden) row.hidden = true;
		return row;
	});

	const newMerges: MergeRangeV2[] = [];
	for (const m of model.merges) {
		const [aR, aC] = splitAnchor(m.anchor);
		const [eR, eC] = splitAnchor(m.end);
		const aRowPos = resolveMergeRowIndex(model, aR);
		const eRowPos = resolveMergeRowIndex(model, eR);
		const aColPos = oldColPos(aC);
		const eColPos = oldColPos(eC);
		if (aRowPos === undefined || eRowPos === undefined || aColPos < 0 || eColPos < 0) continue;
		const newAnchorRow = rowForOldColPos(aColPos);
		const newAnchorCol = colForOldRowPos(aRowPos);
		const newEndRow = rowForOldColPos(eColPos);
		const newEndCol = colForOldRowPos(eRowPos);
		newMerges.push({ anchor: `${newAnchorRow}.${newAnchorCol}`, end: `${newEndRow}.${newEndCol}` });
	}

	const newStyles: StyleRuleV2[] = [];
	for (const rule of model.styles) {
		const t = parseStyleTarget(rule.target);
		if (!t) continue;
		let newTarget: string | undefined;
		switch (t.kind) {
			// Whole header row (every column, including column 0) → new column 0,
			// every row including the new header (a 'col' rule covers both) —
			// no split needed since 'col' already spans the header uniformly.
			case 'header':
				newTarget = serializeStyleTarget({ kind: 'col', colId: colForOldRowPos(-1) });
				break;
			// Single header cell (col j) → (row for old column j, new column 0) — a cell.
			case 'header-cell': {
				const cp = oldColPos(t.colId);
				if (cp >= 0) newTarget = cellStyleTarget(rowForOldColPos(cp), colForOldRowPos(-1));
				break;
			}
			// Whole data row (every column, including column 0) → new column
			// (i+1), every row including the new header — same "no split needed"
			// reasoning as 'header' above.
			case 'row': {
				const rp = resolveMergeRowIndex(model, t.rowId);
				if (rp !== undefined) newTarget = serializeStyleTarget({ kind: 'col', colId: colForOldRowPos(rp) });
				break;
			}
			// Whole column j (every old row, including the header) → the row for
			// old column j, every new column — a whole new ROW style (or, if j
			// is old column 0 itself, the new HEADER row, via rowStyleTarget).
			case 'col': {
				const cp = oldColPos(t.colId);
				if (cp >= 0) newTarget = rowStyleTarget(rowForOldColPos(cp));
				break;
			}
			case 'row-range': {
				const sp = resolveMergeRowIndex(model, t.startRowId);
				const ep = resolveMergeRowIndex(model, t.endRowId);
				if (sp !== undefined && ep !== undefined) {
					newTarget = serializeStyleTarget({ kind: 'col-range', startColId: colForOldRowPos(sp), endColId: colForOldRowPos(ep) });
				}
				break;
			}
			// A col-range never covers the header (matchesHeaderCell doesn't
			// allow it), so it only ever spans real old rows — those become new
			// columns 1..R (never new column 0). If the range's low end is old
			// column 0, that end becomes the new HEADER instead of a new row —
			// split into a 'header' rule (for that one column) plus a
			// 'row-range' for the rest, rather than dropping either half.
			case 'col-range': {
				const sp = oldColPos(t.startColId);
				const ep = oldColPos(t.endColId);
				if (sp >= 0 && ep >= 0) {
					const lo = Math.min(sp, ep), hi = Math.max(sp, ep);
					if (lo === 0) newStyles.push({ ...rule, target: serializeStyleTarget({ kind: 'header' }) });
					const rowLo = lo === 0 ? lo + 1 : lo;
					if (rowLo <= hi) {
						newTarget = serializeStyleTarget({ kind: 'row-range', startRowId: rowForOldColPos(rowLo), endRowId: rowForOldColPos(hi) });
					}
				}
				break;
			}
			case 'cell': {
				const rp = resolveMergeRowIndex(model, t.rowId);
				const cp = oldColPos(t.colId);
				if (rp !== undefined && cp >= 0) newTarget = cellStyleTarget(rowForOldColPos(cp), colForOldRowPos(rp));
				break;
			}
			case 'rect': {
				const sRp = resolveMergeRowIndex(model, t.startRowId);
				const eRp = resolveMergeRowIndex(model, t.endRowId);
				const sCp = oldColPos(t.startColId);
				const eCp = oldColPos(t.endColId);
				if (sRp !== undefined && eRp !== undefined && sCp >= 0 && eCp >= 0) {
					newTarget = serializeStyleTarget({
						kind: 'rect',
						startRowId: rowForOldColPos(sCp), startColId: colForOldRowPos(sRp),
						endRowId: rowForOldColPos(eCp), endColId: colForOldRowPos(eRp),
					});
				}
				break;
			}
		}
		if (newTarget) newStyles.push({ ...rule, target: newTarget });
	}

	model.columns = newColumns;
	model.rows = newRows;
	model.merges = newMerges;
	model.styles = newStyles;

	// freezeRows = k means old row-axis positions -1..k-1 (header + k rows)
	// are frozen, i.e. new column-axis positions 0..k (via colForOldRowPos) —
	// freeze the first k+1 new columns. freezeCols = m means old columns
	// 0..m-1 are frozen; column 0 became the header (always "frozen" in the
	// sense that a header never scrolls out of view on its own axis) and
	// columns 1..m-1 became new rows 0..m-2 — freeze the first m-1 new rows.
	const oldFreezeRows = model.freezeRows;
	const oldFreezeCols = model.freezeCols;
	model.freezeCols = oldFreezeRows !== undefined ? oldFreezeRows + 1 : undefined;
	model.freezeRows = oldFreezeCols !== undefined ? Math.max(0, oldFreezeCols - 1) : undefined;

	// Table-wide sort and kanban/calendar views reference a specific old
	// column id that no longer exists after this — dropped rather than left
	// dangling. Aggregate is reset too: it was computed per (old) column, and
	// every column is a different axis entirely now.
	model.sort = undefined;
	model.views = undefined;
	model.activeViewId = undefined;
	model.aggregate = undefined;
}

/** Finds the merge (if any) whose rectangle currently contains (rowId, colId). */
export function findMergeCoveringCell(model: TableModelV2, rowId: string, colId: string): MergeRangeV2 | undefined {
	const rIdx = resolveMergeRowIndex(model, rowId);
	const cIdx = model.columns.findIndex(c => c.id === colId);
	if (rIdx === undefined || cIdx < 0) return undefined;
	for (const m of model.merges) {
		const [anchorRowId, anchorColId] = splitAnchor(m.anchor);
		const [endRowId, endColId]       = splitAnchor(m.end);
		const r1 = resolveMergeRowIndex(model, anchorRowId);
		const c1 = model.columns.findIndex(c => c.id === anchorColId);
		const r2 = resolveMergeRowIndex(model, endRowId);
		const c2 = model.columns.findIndex(c => c.id === endColId);
		if (r1 === undefined || c1 < 0 || r2 === undefined || c2 < 0) continue;
		if (rIdx >= Math.min(r1, r2) && rIdx <= Math.max(r1, r2)
			&& cIdx >= Math.min(c1, c2) && cIdx <= Math.max(c1, c2)) return m;
	}
	return undefined;
}

/**
 * `findMergeCoveringCell` asked many times over one table that is only changed by merges added or ended differently:
 * each merge is resolved to a rectangle once, so a question costs a pass over the merges rather than a search of the
 * rows and columns for each of them. Answers are those of `findMergeCoveringCell` (first merge in list order that
 * contains the cell, one that names a row or column not there skipped), provided the rows and columns are not moved
 * while it is used. A merge added to `model.merges` is told to `add`, one whose ends changed to `refresh`.
 */
function mergeCoverIndex(model: TableModelV2) {
	const rowAt = new Map<string, number>();
	model.rows.forEach((r, i) => { if (!rowAt.has(r.id)) rowAt.set(r.id, i); });
	const colAt = new Map<string, number>();
	model.columns.forEach((c, i) => { if (!colAt.has(c.id)) colAt.set(c.id, i); });
	const row = (id: string) => (id === 'header' ? -1 : rowAt.get(id));
	interface Rect { m: MergeRangeV2; r1: number; r2: number; c1: number; c2: number }
	const rects: Rect[] = [];
	const rectOf = new Map<MergeRangeV2, Rect>();
	const resolve = (m: MergeRangeV2): Omit<Rect, 'm'> | undefined => {
		const [anchorRowId, anchorColId] = splitAnchor(m.anchor);
		const [endRowId, endColId] = splitAnchor(m.end);
		const r1 = row(anchorRowId), r2 = row(endRowId), c1 = colAt.get(anchorColId), c2 = colAt.get(endColId);
		if (r1 === undefined || r2 === undefined || c1 === undefined || c2 === undefined) return undefined;
		return { r1: Math.min(r1, r2), r2: Math.max(r1, r2), c1: Math.min(c1, c2), c2: Math.max(c1, c2) };
	};
	const add = (m: MergeRangeV2) => {
		const r = resolve(m);
		if (!r) return;
		const rect = { m, ...r };
		rects.push(rect);
		rectOf.set(m, rect);
	};
	const refresh = (m: MergeRangeV2) => {
		const rect = rectOf.get(m);
		const r = resolve(m);
		if (rect && r) Object.assign(rect, r);
	};
	model.merges.forEach(add);
	const find = (rowId: string, colId: string): MergeRangeV2 | undefined => {
		const ri = row(rowId), ci = colAt.get(colId);
		if (ri === undefined || ci === undefined) return undefined;
		for (const q of rects) if (ri >= q.r1 && ri <= q.r2 && ci >= q.c1 && ci <= q.c2) return q.m;
		return undefined;
	};
	return { find, add, refresh };
}

/**
 * Removes every existing merge whose rectangle INTERSECTS the given one
 * (row indices in resolveMergeRowIndex's scale — -1 for the header, 0-based
 * into model.rows otherwise) — not just one sharing the new merge's exact
 * anchor. A merge anchored elsewhere that only partly reaches into the new
 * rectangle would otherwise survive alongside it, silently producing two
 * merges with overlapping cells — a state the renderer's own occupied-cell
 * resolution was never designed to represent (a covered cell is assumed to
 * belong to exactly one merge). Shared by merge-cells (which used to only
 * clear a same-anchor merge) and paste-values (stamping a whole copied
 * range's worth of merges into a destination that may already hold
 * unrelated ones).
 */
function clearMergesOverlapping(model: TableModelV2, r1: number, r2: number, c1: number, c2: number): void {
	const lo = Math.min(r1, r2), hi = Math.max(r1, r2);
	const cLo = Math.min(c1, c2), cHi = Math.max(c1, c2);
	model.merges = model.merges.filter(m => {
		const [anchorRowId, anchorColId] = splitAnchor(m.anchor);
		const [endRowId, endColId]       = splitAnchor(m.end);
		const mr1 = resolveMergeRowIndex(model, anchorRowId);
		const mr2 = resolveMergeRowIndex(model, endRowId);
		const mc1 = model.columns.findIndex(c => c.id === anchorColId);
		const mc2 = model.columns.findIndex(c => c.id === endColId);
		if (mr1 === undefined || mr2 === undefined || mc1 < 0 || mc2 < 0) return true; // unresolvable — leave it
		const mLoR = Math.min(mr1, mr2), mHiR = Math.max(mr1, mr2);
		const mLoC = Math.min(mc1, mc2), mHiC = Math.max(mc1, mc2);
		const overlaps = mHiR >= lo && mLoR <= hi && mHiC >= cLo && mLoC <= cHi;
		return !overlaps;
	});
}

/**
 * `split-cell-row`/`split-cell-col` on an ALREADY-merged cell — only two of
 * the three possible merge shapes make sense to split at all:
 *   - vertical-only  (rowSpan > 1, colSpan === 1): splitting into 2 COLUMNS
 *     is meaningful (each resulting column keeps its own copy of the same
 *     row-span merge) — splitting into 2 ROWS is not ("it's already a
 *     multi-row merge", nothing to gain).
 *   - horizontal-only (colSpan > 1, rowSpan === 1): the mirror image —
 *     splitting into 2 ROWS is meaningful, 2 COLUMNS is not.
 *   - both (rowSpan > 1 AND colSpan > 1): a true rectangular merge has no
 *     single axis left to split along without arbitrarily picking one, so
 *     neither operation is offered at all.
 * Deliberately produces TWO SEPARATE same-shaped merges (old column/row keeps
 * its original merge untouched, new column/row gets its own identical-shape
 * "twin") rather than growing the original into a rectangle — a rectangle
 * would immediately become the unsplittable "both" shape above, permanently
 * closing off further splits; two separate vertical/horizontal merges can
 * each still be split again later.
 */
function splitMergedCellIntoRows(model: TableModelV2, covering: MergeRangeV2): boolean {
	const [anchorRowId, anchorColId] = splitAnchor(covering.anchor);
	const [endRowId, endColId]       = splitAnchor(covering.end);
	const r1 = resolveMergeRowIndex(model, anchorRowId);
	const r2 = resolveMergeRowIndex(model, endRowId);
	const c1 = model.columns.findIndex(c => c.id === anchorColId);
	const c2 = model.columns.findIndex(c => c.id === endColId);
	if (r1 === undefined || r2 === undefined || c1 < 0 || c2 < 0) return false;
	if (Math.abs(r2 - r1) + 1 > 1) return false; // multi-row (± multi-col) — not eligible, see doc comment
	if (Math.abs(c2 - c1) + 1 <= 1) return false; // not actually a horizontal merge

	// The header has no entry in model.rows: the new row goes right below it.
	const rowIdx = anchorRowId === 'header' ? -1 : model.rows.findIndex(r => r.id === anchorRowId);
	if (anchorRowId !== 'header' && rowIdx < 0) return false;
	const existingRowIds = new Set(model.rows.map(r => r.id));
	const newRow: RowDefV2 = { id: genId('r', existingRowIds), cells: {} };
	model.rows.splice(rowIdx + 1, 0, newRow);
	// The new row's "twin" merge — same column span, its own copy.
	model.merges.push({ anchor: `${newRow.id}.${anchorColId}`, end: `${newRow.id}.${endColId}` });

	// Every OTHER column (outside this merge's own span) behaves exactly like
	// the plain single-cell split-cell-row below: create-or-extend-or-absorb.
	const lo = Math.min(c1, c2), hi = Math.max(c1, c2);
	const cover = mergeCoverIndex(model);
	for (let ci = 0; ci < model.columns.length; ci++) {
		if (ci >= lo && ci <= hi) continue; // part of the merge being split — handled above
		const col = model.columns[ci];
		if (!col) continue;
		const other = cover.find(anchorRowId, col.id);
		if (!other) {
			const added = { anchor: `${anchorRowId}.${col.id}`, end: `${newRow.id}.${col.id}` };
			model.merges.push(added);
			cover.add(added);
		} else {
			const [otherEndRowId, otherEndColId] = splitAnchor(other.end);
			if (otherEndRowId === anchorRowId) { other.end = `${newRow.id}.${otherEndColId}`; cover.refresh(other); }
			// else: already extends past this row — absorbed automatically.
		}
	}
	extendStylesPastSplitRow(model, anchorRowId, newRow.id);
	duplicateCellStyle(model, anchorRowId, anchorColId, newRow.id, anchorColId);
	return true;
}

/** Column-axis mirror of {@link splitMergedCellIntoRows} — see its doc comment. */
function splitMergedCellIntoCols(model: TableModelV2, covering: MergeRangeV2): boolean {
	const [anchorRowId, anchorColId] = splitAnchor(covering.anchor);
	const [endRowId, endColId]       = splitAnchor(covering.end);
	const r1 = resolveMergeRowIndex(model, anchorRowId);
	const r2 = resolveMergeRowIndex(model, endRowId);
	const c1 = model.columns.findIndex(c => c.id === anchorColId);
	const c2 = model.columns.findIndex(c => c.id === endColId);
	if (r1 === undefined || r2 === undefined || c1 < 0 || c2 < 0) return false;
	if (Math.abs(c2 - c1) + 1 > 1) return false; // multi-col (± multi-row) — not eligible, see doc comment
	if (Math.abs(r2 - r1) + 1 <= 1) return false; // not actually a vertical merge
	// (A vertical-only merge can never be header-anchored — a merge crossing
	// the header/data boundary is dropped elsewhere, not represented here.)

	const colIdx = model.columns.findIndex(c => c.id === anchorColId);
	if (colIdx < 0) return false;
	const existingColIds = new Set(model.columns.map(c => c.id));
	const newCol: ColumnDefV2 = { id: genId('c', existingColIds), name: '' };
	model.columns.splice(colIdx + 1, 0, newCol);
	// The new column's "twin" merge — same row span, its own copy.
	model.merges.push({ anchor: `${anchorRowId}.${newCol.id}`, end: `${endRowId}.${newCol.id}` });

	// Every OTHER row (outside this merge's own span, including the header
	// sentinel) behaves exactly like the plain single-cell split-cell-col below.
	const lo = Math.min(r1, r2), hi = Math.max(r1, r2);
	const cover = mergeCoverIndex(model);
	for (const rId of ['header', ...model.rows.map(r => r.id)]) {
		const ri = resolveMergeRowIndex(model, rId);
		if (ri === undefined || (ri >= lo && ri <= hi)) continue; // part of the merge being split
		const other = cover.find(rId, anchorColId);
		if (!other) {
			const added = { anchor: `${rId}.${anchorColId}`, end: `${rId}.${newCol.id}` };
			model.merges.push(added);
			cover.add(added);
		} else {
			const [otherEndRowId, otherEndColId] = splitAnchor(other.end);
			if (otherEndColId === anchorColId) { other.end = `${otherEndRowId}.${newCol.id}`; cover.refresh(other); }
			// else: already extends past this column — absorbed automatically.
		}
	}
	extendStylesPastSplitCol(model, anchorColId, newCol.id);
	duplicateCellStyle(model, anchorRowId, anchorColId, anchorRowId, newCol.id);
	return true;
}

/**
 * "Split into 2 rows" on a merge that already spans an even number of rows in one column (and "into 2 columns" on one
 * that spans an even number of columns in one row): the merge is cut in half, with no row or column added. Its text
 * stays on the anchor, in the first half. Halves of one row or column are plain cells again, so a two-row merge is
 * the same as unmerging it. An odd span, or a merge that spans both axes, has no middle to cut at and is left alone.
 */
function halveMerge(model: TableModelV2, merge: MergeRangeV2, axis: 'rows' | 'cols'): void {
	const [anchorRowId, anchorColId] = splitAnchor(merge.anchor);
	const [endRowId, endColId]       = splitAnchor(merge.end);
	const r1 = resolveMergeRowIndex(model, anchorRowId);
	const r2 = resolveMergeRowIndex(model, endRowId);
	const c1 = model.columns.findIndex(c => c.id === anchorColId);
	const c2 = model.columns.findIndex(c => c.id === endColId);
	if (r1 === undefined || r2 === undefined || c1 < 0 || c2 < 0) return;
	const rows = Math.abs(r2 - r1) + 1;
	const cols = Math.abs(c2 - c1) + 1;
	const along = axis === 'rows' ? rows : cols;
	const across = axis === 'rows' ? cols : rows;
	if (across !== 1 || along < 2 || along % 2 !== 0) return;

	const lo = axis === 'rows' ? Math.min(r1, r2) : Math.min(c1, c2);
	const half = Math.floor(along / 2);
	const idAt = (i: number): string | undefined => (axis === 'rows' ? (i === -1 ? 'header' : model.rows[i]?.id) : model.columns[i]?.id);
	const cell = (i: number): string | undefined => {
		const id = idAt(i);
		if (id === undefined) return undefined;
		return axis === 'rows' ? `${id}.${anchorColId}` : `${anchorRowId}.${id}`;
	};
	const firstEnd = cell(lo + half - 1), secondStart = cell(lo + half), secondEnd = cell(lo + along - 1), firstStart = cell(lo);
	if (!firstStart || !firstEnd || !secondStart || !secondEnd) return;

	const at = model.merges.indexOf(merge);
	// Two halves of one cell each are not merges.
	const halves = half === 1 ? [] : [{ anchor: firstStart, end: firstEnd }, { anchor: secondStart, end: secondEnd }];
	model.merges.splice(at, 1, ...halves);
}

/** Moves the items named by `ids` (keeping their relative order) to just
 *  before `beforeId` (null = the end), in place. Returns the merge snapshots
 *  taken beforehand, or null when nothing moved. */
function moveBlock<T extends { id: string }, S extends { merge: MergeRangeV2 }>(
	items: T[], ids: string[], beforeId: string | null, snapshotAt: (idx: number) => S[],
): S[] | null {
	const moving = new Set(ids);
	if (moving.size === 0 || (beforeId !== null && moving.has(beforeId))) return null;
	if (beforeId !== null && !items.some(i => i.id === beforeId)) return null;
	const block = items.filter(i => moving.has(i.id));
	if (block.length === 0) return null;
	const rest = items.filter(i => !moving.has(i.id));
	const at = beforeId === null ? rest.length : rest.findIndex(i => i.id === beforeId);
	const next = [...rest.slice(0, at), ...block, ...rest.slice(at)];
	if (next.every((item, i) => item === items[i])) return null;
	const snapshots = new Map<MergeRangeV2, S>();
	items.forEach((item, idx) => {
		if (moving.has(item.id)) for (const sn of snapshotAt(idx)) snapshots.set(sn.merge, sn);
	});
	items.splice(0, items.length, ...next);
	return [...snapshots.values()];
}

interface RowMergeSnapshot { merge: MergeRangeV2; memberIds: string[] }
interface ColMergeSnapshot { merge: MergeRangeV2; memberIds: string[] }

/** Row-spanning merges (anchor/end resolve to different row indices) whose
 *  CURRENT row range includes `rowIdx`, snapshotted by member row ID (stable
 *  identity) rather than position — see reanchorRowMerges for why. */
function snapshotRowMergesContaining(model: TableModelV2, rowIdx: number): RowMergeSnapshot[] {
	const snapshots: RowMergeSnapshot[] = [];
	for (const merge of model.merges) {
		const [anchorRowId] = splitAnchor(merge.anchor);
		const [endRowId]    = splitAnchor(merge.end);
		const r1 = resolveMergeRowIndex(model, anchorRowId);
		const r2 = resolveMergeRowIndex(model, endRowId);
		if (r1 === undefined || r2 === undefined || r1 === r2) continue;
		const lo = Math.min(r1, r2), hi = Math.max(r1, r2);
		if (rowIdx < lo || rowIdx > hi) continue;
		snapshots.push({ merge, memberIds: model.rows.slice(lo, hi + 1).map(r => r.id) });
	}
	return snapshots;
}

/**
 * Merges resolve by CURRENT INDEX RANGE between anchor/end (buildOccupied /
 * getMergeOrigin, renderGridHelpers.ts), not by an explicit member list — that
 * is what lets a plain insert-row landing mid-span get silently absorbed into
 * an existing merge for free. But it also means `move-row`, which just
 * relocates ONE row to a new index, can silently SHRINK a merge whenever the
 * moved row was a member (not the literal anchor/end row): its new position
 * can fall outside the anchor/end's now-current range even though the row
 * never left the group. Reported case: dragging one row past another inside
 * a 3-row merged block left the third, unmoved member behind.
 *
 * Fix: re-anchor each affected merge (snapshotted by snapshotRowMergesContaining
 * BEFORE the move) to its new topmost/bottommost member — but only if that
 * same set of member IDs is still exactly contiguous after the move, i.e. the
 * move stayed within the group rather than genuinely detaching from it. If
 * some other, non-member row now sits between two members (the moved row
 * landed far outside the old group), leave the merge as-is: blindly
 * re-anchoring then would swallow every row physically in between into the
 * merge, which would be a worse bug than the one being fixed here.
 */
function reanchorRowMerges(model: TableModelV2, snapshots: RowMergeSnapshot[]): void {
	for (const { merge, memberIds } of snapshots) {
		const indices = memberIds.map(id => model.rows.findIndex(r => r.id === id));
		if (indices.some(i => i < 0)) continue;
		const lo = Math.min(...indices), hi = Math.max(...indices);
		if (hi - lo + 1 !== memberIds.length) continue; // no longer contiguous — left the group
		const topId = model.rows[lo]?.id;
		const bottomId = model.rows[hi]?.id;
		if (!topId || !bottomId) continue;
		const [, anchorColId] = splitAnchor(merge.anchor);
		const [, endColId]    = splitAnchor(merge.end);
		merge.anchor = `${topId}.${anchorColId}`;
		merge.end    = `${bottomId}.${endColId}`;
	}
}

/** Column-axis mirror of snapshotRowMergesContaining. */
function snapshotColMergesContaining(model: TableModelV2, colIdx: number): ColMergeSnapshot[] {
	const snapshots: ColMergeSnapshot[] = [];
	for (const merge of model.merges) {
		const [, anchorColId] = splitAnchor(merge.anchor);
		const [, endColId]    = splitAnchor(merge.end);
		const c1 = model.columns.findIndex(c => c.id === anchorColId);
		const c2 = model.columns.findIndex(c => c.id === endColId);
		if (c1 < 0 || c2 < 0 || c1 === c2) continue;
		const lo = Math.min(c1, c2), hi = Math.max(c1, c2);
		if (colIdx < lo || colIdx > hi) continue;
		snapshots.push({ merge, memberIds: model.columns.slice(lo, hi + 1).map(c => c.id) });
	}
	return snapshots;
}

/** Column-axis mirror of reanchorRowMerges — see its doc comment. Works
 *  unchanged for a header column-range merge too (anchor/end row part is the
 *  literal `'header'` sentinel): this only ever rewrites the column-id half. */
function reanchorColMerges(model: TableModelV2, snapshots: ColMergeSnapshot[]): void {
	for (const { merge, memberIds } of snapshots) {
		const indices = memberIds.map(id => model.columns.findIndex(c => c.id === id));
		if (indices.some(i => i < 0)) continue;
		const lo = Math.min(...indices), hi = Math.max(...indices);
		if (hi - lo + 1 !== memberIds.length) continue; // no longer contiguous — left the group
		const leftId  = model.columns[lo]?.id;
		const rightId = model.columns[hi]?.id;
		if (!leftId || !rightId) continue;
		const [anchorRowId] = splitAnchor(merge.anchor);
		const [endRowId]    = splitAnchor(merge.end);
		merge.anchor = `${anchorRowId}.${leftId}`;
		merge.end    = `${endRowId}.${rightId}`;
	}
}

/** A merge whose anchor and end have settled on the exact same cell merges
 *  nothing (rowSpan/colSpan both resolve to 1 either way) and is dead data if
 *  left in place. This happens when `reanchorMergesForRowDeletion`/
 *  `ColumnDeletion` shrinks a wider merge inward across REPEATED deletions
 *  until only its last row/column is left — e.g. a merge spanning columns
 *  D-E-F shrinks to D-E after F is deleted, then to D-D after E is deleted
 *  too. The `endsWith`/`startsWith` filter that runs right after each
 *  deletion only drops a merge still referencing the row/col being deleted
 *  THIS time — a merge that was reanchored AWAY from it (onto the row/col
 *  that survives) never matches that filter, even once it degenerates to a
 *  single cell, so it silently accumulates as a no-op merge record instead
 *  of being removed (reported: an old-format table put through many manual
 *  row/column splits and deletions ended up with several of these). Called
 *  right after that filter in both `delete-row` and `delete-col`. */
function pruneDegenerateMerges(model: TableModelV2): void {
	model.merges = model.merges.filter(m => m.anchor !== m.end);
}

/**
 * `delete-row`'s own merge cleanup (the `endsWith`-based filter right after
 * this runs) unconditionally DROPS any merge whose anchor or end is the row
 * being deleted — correct for a merge that only spans that one row, but
 * wrong for one that spans MULTIPLE rows and merely happens to have this row
 * as its literal top or bottom boundary: reported case — a 3-column-wide,
 * 2-row-tall merge lost its entire merge (not just shrank by one row) when
 * the bottom row was deleted. The fix shrinks the boundary inward to the
 * next remaining row first, so the filter afterward no longer matches it at
 * all (its anchor/end no longer reference the deleted row).
 *
 * Deliberately NOT built on the same snapshot-and-recheck-contiguity mechanism
 * `reanchorRowMerges` (move-row) uses — that machinery exists to answer "did
 * this group scatter apart after a move", which doesn't apply here: a row
 * being permanently deleted can't scatter, it's simply gone, so only the two
 * boundary rows ever need adjusting, and a row in the MIDDLE of the span
 * needs no change at all (the merge already resolves by ID at render time —
 * removing a middle member just shrinks its rendered rowspan for free).
 */
function reanchorMergesForRowDeletion(model: TableModelV2, removedRowId: string): void {
	const removedIdx = resolveMergeRowIndex(model, removedRowId);
	if (removedIdx === undefined) return;
	for (const merge of model.merges) {
		const [anchorRowId, anchorColId] = splitAnchor(merge.anchor);
		const [endRowId, endColId]       = splitAnchor(merge.end);
		const r1 = resolveMergeRowIndex(model, anchorRowId);
		const r2 = resolveMergeRowIndex(model, endRowId);
		if (r1 === undefined || r2 === undefined) continue;
		const lo = Math.min(r1, r2), hi = Math.max(r1, r2);
		if (hi === lo) continue; // single-row span — the filter below already handles this correctly
		const anchorIsLeft = r1 <= r2; // which field (anchor vs end) holds the lo-side row
		if (removedIdx === lo) {
			const newTopId = model.rows[lo + 1]?.id;
			if (!newTopId) continue;
			// A merge's value lives ONLY on its literal anchor cell (every reader —
			// resolveCellValue, getMergeOrigin+renderRow — resolves through
			// `merge.anchor`, never `merge.end`). Deleting the row that happens to
			// BE the anchor silently took its content down with it — the boundary
			// pointer moved onto a fresh cell that never had the value in the first
			// place (reported: a merged cell's content vanished after deleting its
			// top row). Carry it forward before the pointer changes, same as
			// merge-cells' own carryMergeValue below — a no-op when the anchor was
			// already empty (nothing to lose either way).
			if (anchorIsLeft) carryMergeValue(model, removedRowId, anchorColId, newTopId, anchorColId);
			if (anchorIsLeft) merge.anchor = `${newTopId}.${anchorColId}`;
			else              merge.end    = `${newTopId}.${endColId}`;
		} else if (removedIdx === hi) {
			const newBottomId = model.rows[hi - 1]?.id;
			if (!newBottomId) continue;
			if (!anchorIsLeft) carryMergeValue(model, removedRowId, anchorColId, newBottomId, anchorColId);
			if (anchorIsLeft) merge.end    = `${newBottomId}.${endColId}`;
			else              merge.anchor = `${newBottomId}.${anchorColId}`;
		}
		// else: removedIdx is strictly inside (lo, hi) — no boundary change needed.
	}
}

/** A kanban view groups by a column, a calendar view places by one — if that
 *  column is gone or has changed into something else entirely (`delete-col`,
 *  `set-col-type`), the view has nothing left to actually show and is
 *  removed outright, same as an explicit `delete-view`. Also clears
 *  `activeViewId` if it pointed at a removed view, matching `delete-view`'s
 *  own fallback (no replacement view is picked — render falls back to the
 *  plain table). */
function removeViewsDependentOnColumn(model: TableModelV2, colId: string): void {
	if (!model.views) return;
	const removedIds = new Set(
		model.views
			.filter(v => v.kanban?.groupByColId === colId || v.calendar?.dateColId === colId)
			.map(v => v.id),
	);
	if (removedIds.size === 0) return;
	model.views = model.views.filter(v => !removedIds.has(v.id));
	if (model.activeViewId && removedIds.has(model.activeViewId)) delete model.activeViewId;
}

/** Column-axis mirror of {@link reanchorMergesForRowDeletion} — same reasoning,
 *  called from `delete-col` before its own endsWith-based merge filter. */
function reanchorMergesForColumnDeletion(model: TableModelV2, removedColId: string): void {
	const removedIdx = model.columns.findIndex(c => c.id === removedColId);
	if (removedIdx < 0) return;
	for (const merge of model.merges) {
		const [anchorRowId, anchorColId] = splitAnchor(merge.anchor);
		const [endRowId, endColId]       = splitAnchor(merge.end);
		const c1 = model.columns.findIndex(c => c.id === anchorColId);
		const c2 = model.columns.findIndex(c => c.id === endColId);
		if (c1 < 0 || c2 < 0) continue;
		const lo = Math.min(c1, c2), hi = Math.max(c1, c2);
		if (hi === lo) continue; // single-column span — the filter below already handles this correctly
		const anchorIsLeft = c1 <= c2; // which field (anchor vs end) holds the lo-side column
		if (removedIdx === lo) {
			const newLeftId = model.columns[lo + 1]?.id;
			if (!newLeftId) continue;
			// Column-axis mirror of reanchorMergesForRowDeletion's own value carry
			// — see its comment for why moving the anchor pointer alone silently
			// drops the merge's content when the deleted column IS the anchor.
			if (anchorIsLeft) carryMergeValue(model, anchorRowId, removedColId, anchorRowId, newLeftId);
			if (anchorIsLeft) merge.anchor = `${anchorRowId}.${newLeftId}`;
			else              merge.end    = `${endRowId}.${newLeftId}`;
		} else if (removedIdx === hi) {
			const newRightId = model.columns[hi - 1]?.id;
			if (!newRightId) continue;
			if (!anchorIsLeft) carryMergeValue(model, anchorRowId, removedColId, anchorRowId, newRightId);
			if (anchorIsLeft) merge.end    = `${endRowId}.${newRightId}`;
			else              merge.anchor = `${anchorRowId}.${newRightId}`;
		}
		// else: removedIdx is strictly inside (lo, hi) — no boundary change needed.
	}
}

/**
 * When a row is split (`split-cell-row`), carry over whatever whole-row style
 * `oldRowId` had so the new row doesn't default to unstyled and visually break
 * the row it was split from. Mirrors the exact three-way branch already used
 * for merges: duplicate a rule scoped exactly to `oldRowId` (row-range/rect
 * targets extend in place instead, since duplicating would incorrectly stop
 * covering the original row); a range/rect ending exactly at `oldRowId` gets
 * its end pushed to `newRowId`; a range/rect that already extends past
 * `oldRowId` needs no change — `newRowId` sits physically inside it and is
 * already covered once rendered (same ID-based resolution as merges).
 * Column-scoped/cell-scoped/header targets aren't row-axis-scoped and are left
 * alone — see the "other columns" merge loop above for why they don't need it.
 */
function extendStylesPastSplitRow(model: TableModelV2, oldRowId: string, newRowId: string): void {
	const additions: StyleRuleV2[] = [];
	for (const rule of model.styles) {
		const t = parseStyleTarget(rule.target);
		if (!t) continue;
		if (t.kind === 'row' && t.rowId === oldRowId) {
			additions.push({ ...rule, target: serializeStyleTarget({ kind: 'row', rowId: newRowId }) });
		} else if ((t.kind === 'row-range' || t.kind === 'rect') && t.endRowId === oldRowId) {
			rule.target = serializeStyleTarget({ ...t, endRowId: newRowId });
		}
	}
	model.styles.push(...additions);
}

/** Column-axis mirror of {@link extendStylesPastSplitRow}, for `split-cell-col`. */
function extendStylesPastSplitCol(model: TableModelV2, oldColId: string, newColId: string): void {
	const additions: StyleRuleV2[] = [];
	for (const rule of model.styles) {
		const t = parseStyleTarget(rule.target);
		if (!t) continue;
		if (t.kind === 'col' && t.colId === oldColId) {
			additions.push({ ...rule, target: serializeStyleTarget({ kind: 'col', colId: newColId }) });
		} else if ((t.kind === 'col-range' || t.kind === 'rect') && t.endColId === oldColId) {
			rule.target = serializeStyleTarget({ ...t, endColId: newColId });
		}
	}
	model.styles.push(...additions);
}

/**
 * Copies a single-cell style rule (`{ target: "rowId.colId" }`) from the split
 * target cell onto its new "twin" cell in the freshly-inserted row/column, if
 * one exists. The original cell keeps its own rule untouched — this only adds
 * a duplicate for the new cell, same duplicate-not-retarget reasoning as the
 * whole-row/whole-column case in {@link extendStylesPastSplitRow}.
 */
function duplicateCellStyle(
	model: TableModelV2,
	oldRowId: string, oldColId: string,
	newRowId: string, newColId: string,
): void {
	const rule = model.styles.find(s => s.target === `${oldRowId}.${oldColId}`);
	if (!rule) return;
	model.styles.push({ ...rule, target: `${newRowId}.${newColId}` });
}

function applyStylePropsV2(
	model: TableModelV2, target: string,
	bg: string | null, color: string | null, size: number | null,
	bold: boolean | null, italic: boolean | null,
): void {
	let rule = model.styles.find(s => s.target === target);
	if (!rule) {
		const r: StyleRuleV2 = { target };
		model.styles.push(r);
		rule = r;
	}
	if (bg !== null) rule.bg = bg; else delete rule.bg;
	if (color !== null) rule.color = color; else delete rule.color;
	if (size !== null) rule.size = size; else delete rule.size;
	if (bold !== null) rule.bold = bold; else delete rule.bold;
	if (italic !== null) rule.italic = italic; else delete rule.italic;
	pruneStyleRuleIfEmptyV2(model, rule);
}

/**
 * Drops `rule` from `model.styles` once every property on it is unset —
 * shared by applyStylePropsV2 and set-align's own clear path so the two
 * independent "editors" of the same rule object (the style panel's bg/color/
 * size/bold/italic form, and the separate align submenu) agree on what
 * "empty" means. Missing `align` here was a real bug: applyStylePropsV2's
 * emptiness check only looked at its own five properties, so clearing just
 * bg/color/etc on a cell that ALSO had an align set (from the unrelated align
 * submenu) silently deleted the align too, as a side effect of an action that
 * never touched it.
 */
function pruneStyleRuleIfEmptyV2(model: TableModelV2, rule: StyleRuleV2): void {
	if (!rule.bg && !rule.color && rule.bold === undefined && rule.italic === undefined && !rule.size && !rule.align)
		model.styles = model.styles.filter(s => s !== rule);
}

/**
 * True if style rules with targets `a` and `b` share at least one cell in the model.
 * Used by set-range-style clearing to remove all overlapping rules.
 */
function styleRulesOverlapV2(targetA: string, targetB: string, model: TableModelV2): boolean {
	// Fast path: exact match
	if (targetA === targetB) return true;
	// Check via column×row iteration
	for (const row of model.rows) {
		for (const col of model.columns) {
			if (cellMatchesTargetV2(row.id, col.id, targetA, model) &&
			    cellMatchesTargetV2(row.id, col.id, targetB, model)) return true;
		}
	}
	return false;
}

/** True if (rowId, colId) is covered by the given v2 target string. */
export function cellMatchesTargetV2(rowId: string, colId: string, target: string, model: TableModelV2): boolean {
	if (target === rowId)             return true; // whole row
	if (target === colId)             return true; // whole col
	if (target === `${rowId}.${colId}`) return true; // single cell
	if (target === 'header')          return false; // header rule doesn't apply to data cells

	if (target.includes(':')) {
		const [l, r] = target.split(':', 2) as [string, string];
		if (l.includes('.') || r.includes('.')) {
			// rectangle
			const [ar, ac] = l.split('.'); const [er, ec] = r.split('.');
			const ri = model.rows.findIndex(x => x.id === rowId);
			const ci = model.columns.findIndex(x => x.id === colId);
			const ar_i = model.rows.findIndex(x => x.id === ar);
			const er_i = model.rows.findIndex(x => x.id === er);
			const ac_i = model.columns.findIndex(x => x.id === ac);
			const ec_i = model.columns.findIndex(x => x.id === ec);
			return ri >= Math.min(ar_i, er_i) && ri <= Math.max(ar_i, er_i)
			    && ci >= Math.min(ac_i, ec_i) && ci <= Math.max(ac_i, ec_i);
		}
		if (l.startsWith('r_') && r.startsWith('r_')) {
			// row range
			const ri  = model.rows.findIndex(x => x.id === rowId);
			const ri1 = model.rows.findIndex(x => x.id === l);
			const ri2 = model.rows.findIndex(x => x.id === r);
			return ri >= Math.min(ri1, ri2) && ri <= Math.max(ri1, ri2);
		}
		if (l.startsWith('c_') && r.startsWith('c_')) {
			// col range
			const ci  = model.columns.findIndex(x => x.id === colId);
			const ci1 = model.columns.findIndex(x => x.id === l);
			const ci2 = model.columns.findIndex(x => x.id === r);
			return ci >= Math.min(ci1, ci2) && ci <= Math.max(ci1, ci2);
		}
	}
	return false;
}

function splitRangeStyleV2(model: TableModelV2, rangeTarget: string, excludeRowId: string, excludeColId: string): void {
	const ruleIdx = model.styles.findIndex(s => s.target === rangeTarget);
	if (ruleIdx < 0) return;
	const t = parseStyleTarget(rangeTarget);
	if (!t || t.kind === 'cell' || t.kind === 'header-cell') return;
	const rule = model.styles[ruleIdx]!;

	// Every cell the rule covers but the excluded one. The panel names a header cell by an empty row id.
	const cells: { rowId: string; colId: string }[] = [];
	for (const row of model.rows) for (const col of model.columns) {
		if (row.id === excludeRowId && col.id === excludeColId) continue;
		if (matchesCell(t, row.id, col.id, model)) cells.push({ rowId: row.id, colId: col.id });
	}
	const headers = model.columns.filter(c => !(excludeRowId === '' && c.id === excludeColId) && matchesHeaderCell(t, c.id, model));
	if (!cells.length && !headers.length) return;

	model.styles.splice(ruleIdx, 1);
	const copy = (target: string) => {
		const own: StyleRuleV2 = { ...rule, target };
		if (rule.extra) own.extra = { ...rule.extra };
		const at = model.styles.findIndex(s => s.target === target);
		if (at < 0) { model.styles.push(own); return; }
		// A narrower rule already there keeps what it set; the split only fills in what it left unset.
		const have = model.styles[at]!;
		for (const k of ['bg', 'color', 'bold', 'italic', 'size', 'align'] as const) {
			if (have[k] === undefined && own[k] !== undefined) (have as unknown as Record<string, unknown>)[k] = own[k];
		}
	};
	for (const c of cells) copy(`${c.rowId}.${c.colId}`);
	for (const h of headers) copy(`header.${h.id}`);
}
