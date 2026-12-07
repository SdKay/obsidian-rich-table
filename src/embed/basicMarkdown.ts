/**
 * The Markdown a page draws in a cell when its host brings no engine: a small subset, built with DOM calls and never
 * from an HTML string, so nothing in the text can become markup. The shapes match what the cell renderer expects of an
 * engine (hostContract.ts): links as `a.internal-link` / `a.external-link`, tasks as `input.task-list-item-checkbox`.
 *
 * Supported: paragraphs, line breaks, headings, quotes, lists (nested by indentation) and task lists, fenced code
 * (uncoloured), `**bold**`, `*italic*`, `` `code` ``, `==mark==`, `~~strike~~`, `[text](url)`, `[[note|alias]]`, `<br>`.
 * A link is made only for http, https and mailto; any other target leaves the link's text.
 */

const SAFE_URL = /^(https?:|mailto:)/i;
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/;
const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const QUOTE = /^ {0,3}>/;

type Doc = Document;

/** Index of the `)` that closes the `(` before `from`, counting nested parentheses; -1 when there is none. */
function closingParen(text: string, from: number): number {
	let depth = 1;
	for (let i = from; i < text.length; i++) {
		if (text[i] === '(') depth++;
		else if (text[i] === ')' && --depth === 0) return i;
	}
	return -1;
}

const isWordChar = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/** Draws `text` as inline content of `parent`. */
function inline(doc: Doc, text: string, parent: Node): void {
	let plain = '';
	const flush = () => { if (plain) { parent.appendChild(doc.createTextNode(plain)); plain = ''; } };
	const wrap = (tag: string, inner: string) => {
		flush();
		const el = doc.createElement(tag);
		inline(doc, inner, el);
		parent.appendChild(el);
	};
	let i = 0;
	while (i < text.length) {
		const c = text[i]!;
		const two = text.slice(i, i + 2);
		if (c === '\\' && i + 1 < text.length && /[\\`*_{}[\]()#+\-.!~=<>|]/.test(text[i + 1]!)) { plain += text[i + 1]; i += 2; continue; }
		if (c === '`') {
			let n = 1;
			while (text[i + n] === '`') n++;
			const ticks = '`'.repeat(n);
			const end = text.indexOf(ticks, i + n);
			if (end > i + n) {
				flush();
				const code = doc.createElement('code');
				code.textContent = text.slice(i + n, end).replace(/^ (.*) $/, '$1');
				parent.appendChild(code);
				i = end + n;
				continue;
			}
			plain += ticks;
			i += n;
			continue;
		}
		const br = /^<br\s*\/?>/i.exec(text.slice(i, i + 6));
		if (br) { flush(); parent.appendChild(doc.createElement('br')); i += br[0].length; continue; }
		if (two === '[[') {
			const end = text.indexOf(']]', i + 2);
			if (end > i + 2) {
				const [target = '', ...alias] = text.slice(i + 2, end).split('|');
				flush();
				const a = doc.createElement('a');
				a.className = 'internal-link';
				a.setAttribute('data-href', target.trim());
				a.textContent = (alias.length ? alias.join('|') : target).trim();
				parent.appendChild(a);
				i = end + 2;
				continue;
			}
		}
		if (c === '[') {
			const mid = text.indexOf('](', i + 1);
			const close = mid > i ? closingParen(text, mid + 2) : -1;
			if (mid > i + 1 && close > 0 && !text.slice(i + 1, mid).includes('[')) {
				const url = text.slice(mid + 2, close).trim();
				const label = text.slice(i + 1, mid);
				if (SAFE_URL.test(url)) {
					flush();
					const a = doc.createElement('a');
					a.className = 'external-link';
					a.setAttribute('href', url);
					a.setAttribute('rel', 'noopener');
					inline(doc, label, a);
					parent.appendChild(a);
				} else {
					flush();
					inline(doc, label, parent);
				}
				i = close + 1;
				continue;
			}
		}
		const pair = two === '**' || two === '__' ? 'strong' : two === '==' ? 'mark' : two === '~~' ? 'del' : null;
		if (pair) {
			const end = text.indexOf(two, i + 2);
			if (end > i + 2 && !(two === '__' && isWordChar(text[i - 1]))) { wrap(pair, text.slice(i + 2, end)); i = end + 2; continue; }
		}
		if ((c === '*' || c === '_') && text[i + 1] !== c && !(c === '_' && isWordChar(text[i - 1]))) {
			let end = i + 1;
			do end = text.indexOf(c, end); while (end > 0 && text[end + 1] === c && (end += 2));
			const inner = end > i + 1 ? text.slice(i + 1, end) : '';
			if (inner && !/^\s|\s$/.test(inner) && !(c === '_' && isWordChar(text[end + 1]))) { wrap('em', inner); i = end + 1; continue; }
		}
		plain += c;
		i++;
	}
	flush();
}

/** A paragraph's lines, each drawn inline, with a break between them. */
function lines(doc: Doc, rows: string[], parent: Node): void {
	rows.forEach((row, n) => {
		if (n > 0) parent.appendChild(doc.createElement('br'));
		inline(doc, row.trim(), parent);
	});
}

interface Item { indent: number; ordered: boolean; text: string }

/** One list starting at `pos`, at the indentation of its first item; deeper items nest in the item above them. */
function list(doc: Doc, items: Item[], pos: { i: number }, base: number): HTMLElement {
	const ordered = items[pos.i]!.ordered;
	const root = doc.createElement(ordered ? 'ol' : 'ul');
	let last: HTMLElement | null = null;
	let tasks = false;
	while (pos.i < items.length) {
		const item = items[pos.i]!;
		if (item.indent < base) break;
		if (item.indent > base && last) { last.appendChild(list(doc, items, pos, item.indent)); continue; }
		if (item.ordered !== ordered) break;
		pos.i++;
		const li = doc.createElement('li');
		const task = /^\[( |x|X)\]\s+(.*)$/.exec(item.text);
		if (task) {
			tasks = true;
			const done = task[1] !== ' ';
			li.className = done ? 'task-list-item is-checked' : 'task-list-item';
			const box = doc.createElement('input');
			box.className = 'task-list-item-checkbox';
			box.setAttribute('type', 'checkbox');
			box.setAttribute('data-task', task[1]!);
			if (done) box.setAttribute('checked', '');
			li.append(box, doc.createTextNode(' '));
			inline(doc, task[2]!, li);
		} else {
			inline(doc, item.text, li);
		}
		root.appendChild(li);
		last = li;
	}
	if (tasks) root.className = 'contains-task-list';
	return root;
}

/** Draws blocks from `rows` into `parent`. */
function blocks(doc: Doc, rows: string[], parent: Node): void {
	let i = 0;
	while (i < rows.length) {
		const row = rows[i]!;
		if (row.trim() === '') { i++; continue; }
		const fence = FENCE_OPEN.exec(row);
		if (fence) {
			const mark = fence[1]!;
			const closer = new RegExp(`^ {0,3}${mark[0] === '`' ? '`' : '~'}{${mark.length},}\\s*$`);
			const body: string[] = [];
			i++;
			while (i < rows.length && !closer.test(rows[i]!)) body.push(rows[i++]!);
			i++;
			const pre = doc.createElement('pre');
			const code = doc.createElement('code');
			if (fence[2]) code.className = `language-${fence[2]}`;
			code.textContent = body.length ? `${body.join('\n')}\n` : '';
			pre.appendChild(code);
			parent.appendChild(pre);
			continue;
		}
		const heading = HEADING.exec(row);
		if (heading) {
			const h = doc.createElement(`h${heading[1]!.length}`);
			inline(doc, heading[2]!, h);
			parent.appendChild(h);
			i++;
			continue;
		}
		if (QUOTE.test(row)) {
			const inner: string[] = [];
			while (i < rows.length && QUOTE.test(rows[i]!)) inner.push(rows[i++]!.replace(/^ {0,3}> ?/, ''));
			const quote = doc.createElement('blockquote');
			blocks(doc, inner, quote);
			parent.appendChild(quote);
			continue;
		}
		if (ITEM.test(row)) {
			const items: Item[] = [];
			while (i < rows.length) {
				const m = ITEM.exec(rows[i]!);
				if (!m) break;
				items.push({ indent: m[1]!.length, ordered: /\d/.test(m[2]!), text: m[3]! });
				i++;
			}
			const pos = { i: 0 };
			while (pos.i < items.length) parent.appendChild(list(doc, items, pos, items[pos.i]!.indent));
			continue;
		}
		const para: string[] = [];
		while (i < rows.length && rows[i]!.trim() !== '' && !FENCE_OPEN.test(rows[i]!) && !HEADING.test(rows[i]!) && !QUOTE.test(rows[i]!) && !ITEM.test(rows[i]!)) para.push(rows[i++]!);
		const p = doc.createElement('p');
		lines(doc, para, p);
		parent.appendChild(p);
	}
}

/** Draws `markdown` into `el`, replacing what is there. */
export function renderBasicMarkdown(markdown: string, el: HTMLElement): void {
	el.replaceChildren();
	blocks(el.ownerDocument, markdown.replace(/\r\n?/g, '\n').split('\n'), el);
}
