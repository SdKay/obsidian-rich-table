/**
 * The text each column of a tasks table puts in a cell. The columns themselves are the format's, so they come from the
 * core package. Pure: no Obsidian, no DOM.
 */
import type { ParsedTask } from './taskParse';
import type { LocatedTask } from './taskRun';

export { TASK_FIELDS, DEFAULT_TASK_FIELDS, fieldById } from '@sdkxyx/rich-table-core/internal';
export type { TaskField } from '@sdkxyx/rich-table-core/internal';

const STATUS_MARK: Record<string, string> = {
	TODO: '☐', IN_PROGRESS: '◐', ON_HOLD: '⏸', DONE: '☑', CANCELLED: '☒', NON_TASK: '·',
};

const PRIORITY_MARK = ['\u{1F53A}', '⏫', '\u{1F53C}', '', '\u{1F53D}', '⏬'];

/**
 * A tag that is really an HTML colour, left behind by `<mark style="background: #00FFFF;">`. The semicolon is what
 * tells it from a tag a person typed: `#2026` and `#beef` are tags, `#00FFFF;` is not.
 */
const COLOUR_TAG = /^#[0-9a-fA-F]{3,8};$/;

/** The tags worth showing. Filtering by tag still sees all of them, as in Tasks. */
export const shownTags = (tags: readonly string[]): string[] => tags.filter(t => !COLOUR_TAG.test(t));

/** The description without its tags, which is what a person reads as the task. */
export function bodyOf(t: ParsedTask): string {
	let text = t.description;
	// A colour is part of the text it sits in (`<mark style="background: #00FFFF;">`), not a tag to take out of it.
	for (const tag of shownTags(t.tags)) text = text.replace(tag, '');
	return text.replace(/\s+/g, ' ').trim();
}

const base = (path: string): string => path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/i, '');

/** The text of one cell. An unknown field gives an empty cell rather than an error. */
export function fieldText(t: LocatedTask, field: string): string {
	switch (field) {
		case 'status': return STATUS_MARK[t.statusType] ?? '☐';
		case 'body': return bodyOf(t);
		case 'description': return t.description;
		case 'due': return t.due ?? '';
		case 'scheduled': return t.scheduled ?? '';
		case 'start': return t.start ?? '';
		case 'created': return t.created ?? '';
		case 'done': return t.done ?? '';
		case 'priority': return PRIORITY_MARK[t.priority] ?? '';
		case 'tags': return shownTags(t.tags).join(' ');
		case 'recurrence': return t.recurrence ?? '';
		case 'file': return base(t.path);
		case 'path': return t.path;
		case 'heading': return t.heading ?? '';
		default: return '';
	}
}
