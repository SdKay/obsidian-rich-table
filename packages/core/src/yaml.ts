import { parse, stringify } from 'yaml';
// Read from the built main entry, not bundled in again: the adapter slot must be the one `parse` and `serialize` read.
import { setYamlAdapter } from '@rich-table/core';

// JSON-compatible core schema: a date such as 2026-07-17 stays text instead of becoming a timestamp, which would
// rewrite every date cell on the first save.
setYamlAdapter({
	parse: (source): unknown => parse(source, { schema: 'core' }),
	stringify: (value) => stringify(value, { lineWidth: 0 }),
});
