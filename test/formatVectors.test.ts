import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYamlText } from 'yaml';
import { readBlock, parse, applyOp, serialize, type RichTableOp } from '../src/core';

/**
 * The conformance vectors of the format (packages/core/vectors): what any implementation must make of a block. A case's
 * `reparsed` is compared with the YAML the writer produced, read back as plain data, and as a subset, so that the
 * key order, quoting and indentation the specification lets a writer choose are not held against it.
 */
interface Vector {
	name: string;
	spec: string;
	input: string;
	read?: Record<string, unknown>;
	ops?: RichTableOp[];
	reparsed?: Record<string, unknown>;
	absent?: string[];
}

const DIR = 'packages/core/vectors';
const files = readdirSync(DIR).filter(f => f.endsWith('.json'));

/** Every key of `expected` is in `actual` with a matching value; arrays match item by item, with the same length. */
function subset(expected: unknown, actual: unknown, path = ''): string[] {
	if (expected === null || typeof expected !== 'object') return Object.is(expected, actual) ? [] : [`${path || '.'}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`];
	if (Array.isArray(expected)) {
		if (!Array.isArray(actual)) return [`${path || '.'}: expected a list, got ${JSON.stringify(actual)}`];
		const out = actual.length === expected.length ? [] : [`${path || '.'}: expected ${expected.length} items, got ${actual.length}`];
		expected.forEach((e, i) => out.push(...subset(e, actual[i], `${path}[${i}]`)));
		return out;
	}
	if (actual === null || typeof actual !== 'object') return [`${path || '.'}: expected an object, got ${JSON.stringify(actual)}`];
	return Object.entries(expected).flatMap(([k, v]) => subset(v, (actual as Record<string, unknown>)[k], `${path}.${k}`));
}

/** The value at a path such as `sheets[0].version`, and whether the path leads anywhere. */
function lookup(data: unknown, path: string): { found: boolean; value?: unknown } {
	let cur = data;
	for (const part of path.match(/[^.[\]]+/g) ?? []) {
		if (cur === null || typeof cur !== 'object' || !(part in (cur as object))) return { found: false };
		cur = (cur as Record<string, unknown>)[part];
	}
	return { found: true, value: cur };
}

describe.each(files)('vectors: %s', file => {
	const cases = JSON.parse(readFileSync(join(DIR, file), 'utf8')) as Vector[];

	it('has cases, each naming the rule it rests on', () => {
		expect(cases.length).toBeGreaterThan(0);
		for (const c of cases) {
			expect(c.name, 'name').toBeTruthy();
			expect(c.spec, `${c.name}: spec`).toBeTruthy();
			expect(c.read ?? c.reparsed ?? c.absent, `${c.name}: expects nothing`).toBeDefined();
		}
	});

	for (const c of cases) {
		it(c.name, () => {
			if (c.read) expect(subset(c.read, readBlock(c.input))).toEqual([]);
			if (c.reparsed || c.absent) {
				const doc = parse(c.input);
				for (const op of c.ops ?? []) applyOp(doc, op);
				const text = serialize(doc).replace(/^---\n/, '').replace(/\n---\n?$/, '');
				const written: unknown = parseYamlText(text, { schema: 'core' });
				if (c.reparsed) expect(subset(c.reparsed, written)).toEqual([]);
				expect((c.absent ?? []).filter(path => lookup(written, path).found), 'keys that must not be written').toEqual([]);
			}
		});
	}
});
