import type { ColumnDefV2, RowDefV2, TableModelV2 } from './model';
import type { ChoiceRegistry } from './choiceRegistry';
import { compareSortNumbers, compareText, dateKey, parseCellDate, parseSortNumber, trimBlank } from './cellValue';

/** True if any merge spans more than one row — sorting would scatter its rows apart. */
export function hasRowSpanningMerge(model: TableModelV2): boolean {
	return model.merges.some(m => m.anchor.split('.')[0] !== m.end.split('.')[0]);
}

/**
 * What a sort compares: a group each value belongs to, and the order inside the group. The groups always come in
 * their own order; only the order inside a group follows the direction, so blanks stay last when sorting downwards.
 */
type Comparator = (av: string, bv: string, dir: 1 | -1, registry: ChoiceRegistry, typeId: string) => number;

/**
 * A column with no type of its own: numbers by value, then other text, then blanks. The order does not depend on the
 * host's locale, so every platform gives the same one.
 */
const compareGenericCellValue: Comparator = (av, bv, dir) => {
	const an = parseSortNumber(av), bn = parseSortNumber(bv);
	if (an && bn) return dir * compareSortNumbers(an, bn);
	if (an || bn) return an ? -1 : 1;
	const aBlank = trimBlank(av) === '', bBlank = trimBlank(bv) === '';
	if (aBlank || bBlank) return aBlank === bBlank ? 0 : aBlank ? 1 : -1;
	return dir * compareText(av, bv);
};

/**
 * Per-column-type comparators for sort. `date` compares as actual dates (a plain string/numeric compare breaks the
 * moment a value isn't zero-padded, e.g. "2026-7-5"); a value that is no date counts as none and stays last. Every
 * other registered choice type (task-status, priority, ..., and any custom type) compares by the type's own defined
 * option ORDER, not alphabetically — e.g. task-status naturally orders todo → pending → in-progress → done → cancel,
 * which alphabetical order would scramble. Falls through to compareGenericCellValue() for untyped/unknown-type columns.
 */
const TYPE_COMPARATORS: Record<string, Comparator> = {
	date: (av, bv, dir) => {
		const a = parseCellDate(av), b = parseCellDate(bv);
		return a && b ? dir * (dateKey(a) - dateKey(b)) : a ? -1 : b ? 1 : 0;
	},
};

const compareChoiceCellValue: Comparator = (av, bv, dir, registry, typeId) => {
	const options = registry.get(typeId)?.options;
	if (!options) return compareGenericCellValue(av, bv, dir, registry, typeId);
	const ai = options.findIndex(o => o.value === av.trim());
	const bi = options.findIndex(o => o.value === bv.trim());
	if (ai < 0 && bi < 0) return 0;
	if (ai < 0) return 1;  // value not in the option list sorts last
	if (bi < 0) return -1;
	return dir * (ai - bi);
};

/**
 * Sorts a COPY of `rows` by the given column, picking a type-aware comparator
 * the same way for both the live display sort and a one-time commit — the two
 * modes must agree on ordering, or "sort once" would visibly differ from what
 * "keep sorted" would have shown for the same column/direction.
 */
export function sortRowsByColumn(
	rows: RowDefV2[], columns: ColumnDefV2[], sortColId: string, dir: 'asc' | 'desc', registry: ChoiceRegistry,
): RowDefV2[] {
	const typeId = columns.find(c => c.id === sortColId)?.type;
	// A type name is text a person wrote: only the comparators this table defines count, not what every object has (`constructor`).
	const own = typeId !== undefined && Object.prototype.hasOwnProperty.call(TYPE_COMPARATORS, typeId) ? TYPE_COMPARATORS[typeId] : undefined;
	const compare: Comparator = typeId ? (own ?? compareChoiceCellValue) : compareGenericCellValue;
	const sign = dir === 'asc' ? 1 : -1;
	const sorted = [...rows];
	sorted.sort((a, b) => compare(a.cells[sortColId] ?? '', b.cells[sortColId] ?? '', sign, registry, typeId ?? ''));
	return sorted;
}

/**
 * Reorders a LOCAL copy of `rows` to match `model.sort`, for rendering only — the
 * object returned here is never the one the caller writes back, so this can never
 * persist a reorder. No-ops (returns `model` unchanged) while any merge spans
 * multiple rows, since a rowspan requires its rows to stay physically adjacent.
 */
export function applySortForDisplay(model: TableModelV2, registry: ChoiceRegistry): TableModelV2 {
	// A tasks table arrives in its final order, the query's, with group headings between the rows; `sort` is only
	// there so the header can show it.
	if (!model.sort || model.tasks || hasRowSpanningMerge(model)) return model;
	const { colId: sortColId, dir } = model.sort;
	return { ...model, rows: sortRowsByColumn(model.rows, model.columns, sortColId, dir, registry) };
}
