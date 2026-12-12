import type { TableModelV2 } from './model';
import { matchesCell, matchesHeaderCell, parseStyleTarget } from './styleTarget';

/** What the panel hands over for one cell; null means the cell's own rule says nothing about it. */
export interface PanelStyle {
	bg: string | null; color: string | null; size: number | null;
	bold: boolean | null; italic: boolean | null;
}

/** The rules, other than the cell's own, that cover the cell. */
export function wideRulesOf(model: TableModelV2, rowId: string, colId: string): typeof model.styles {
	const own = rowId ? `${rowId}.${colId}` : `header.${colId}`;
	return model.styles.filter(s => {
		if (s.target === own) return false;
		const t = parseStyleTarget(s.target);
		return !!t && (rowId ? matchesCell(t, rowId, colId, model) : matchesHeaderCell(t, colId, model));
	});
}

/**
 * Whether the cell has to be taken out of the rules around it for this panel result to show.
 * Only a background, text colour or size a wider rule gives and the panel now leaves empty needs it:
 * a narrower rule cannot switch those off, whereas bold and italic can be set to false.
 */
export function mustSplitForClearing(model: TableModelV2, rowId: string, colId: string, panel: PanelStyle): boolean {
	return wideRulesOf(model, rowId, colId).some(r =>
		(r.bg && panel.bg === null) || (r.color && panel.color === null) || (r.size && panel.size === null));
}
