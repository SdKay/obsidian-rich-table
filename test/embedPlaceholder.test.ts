import { describe, it, expect } from 'vitest';
import { decodeSource, encodeSource, placeholderHtml, EMBED_CLASS } from '../src/embed/placeholder';

// The part of the placeholder that needs no DOM. Finding placeholders in a page and drawing them is covered in
// test/e2e/issues/embed-mount, in a real browser.
describe('the text a host puts in a placeholder', () => {
	it('comes back unchanged, whatever it holds', () => {
		for (const text of ['', 'plain', '---\ncolumns: []\n---\n', '中文 "引号" <b>&amp;</b>', 'a\r\nb', '```python\nx = 1\n```', '😀 emoji', 'x'.repeat(100_000)]) {
			expect(decodeSource(encodeSource(text))).toBe(text);
		}
	});
	it('is not readable back from something that was not written by encodeSource', () => {
		expect(decodeSource('***not base64***')).toBeNull();
		expect(decodeSource(btoa(String.fromCharCode(0xff, 0xfe)))).toBeNull();
	});
	it('is safe in an attribute: no quote, angle bracket or ampersand reaches the markup', () => {
		const html = placeholderHtml('name: "a" & <b>\n', 2);
		expect(html.startsWith(`<div class="${EMBED_CLASS}" `)).toBe(true);
		const attr = /data-rich-table-source="([^"]*)"/.exec(html)?.[1] ?? '';
		expect(attr).toMatch(/^[A-Za-z0-9+/=]*$/);
		expect(html).toContain('data-rich-table-index="2"');
	});
	it('leaves the position out when the host has none', () => {
		expect(placeholderHtml('x')).not.toContain('data-rich-table-index');
	});
});
