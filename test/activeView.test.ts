import { describe, it, expect } from 'vitest';
import { parseTable } from '../src/parser';
import { serializeTable } from '../src/serializer';

const block = (views: string, active: string) =>
	`---\nversion: 2\ncolumns:\n  - { id: c_a, name: A }\nrows: []\n${views}${active}---\n`;
const KANBAN = '  - { id: v_k, type: kanban, kanban: { groupByColId: c_a } }\n';
const GANTT = '  - { id: v_g, type: gantt }\n';

describe('which activeViewId a block keeps', () => {
	it('keeps one that names a view this build draws', () => {
		expect(parseTable(block(`views:\n${KANBAN}`, 'activeViewId: v_k\n')).activeViewId).toBe('v_k');
	});

	it('keeps one that names a view of a kind this build does not draw, and writes it back', () => {
		const model = parseTable(block(`views:\n${GANTT}${KANBAN}`, 'activeViewId: v_g\n'));
		expect(model.activeViewId).toBe('v_g');
		expect(serializeTable(model)).toContain('activeViewId: v_g');
	});

	it('drops one that names no view at all, as if it were absent', () => {
		expect(parseTable(block(`views:\n${GANTT}${KANBAN}`, 'activeViewId: v_nowhere\n')).activeViewId).toBeUndefined();
		expect(parseTable(block('', 'activeViewId: v_nowhere\n')).activeViewId).toBeUndefined();
	});
});
