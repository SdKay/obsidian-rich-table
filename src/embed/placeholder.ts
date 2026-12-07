/**
 * How a host hands a block to the page. The host's Markdown pipeline cannot draw a table, so where it meets a
 * ` ```rich-table ` fence it writes a placeholder element carrying the block's text; the page finds the placeholders and
 * draws into them (mount.ts). Every host writes the same placeholder, so the page side is one piece of code.
 *
 * The text travels as base64 of its UTF-8 bytes: an attribute value needs no escaping, and no Markdown or HTML
 * processor between the pipeline and the page can alter it.
 */

export const EMBED_CLASS = 'rich-table-embed';
export const EMBED_SOURCE_ATTR = 'data-rich-table-source';
/** Where the block sits in its note, 0-based, among the note's rich-table blocks; the host sets it when it can write back. */
export const EMBED_INDEX_ATTR = 'data-rich-table-index';

function toBase64(bytes: Uint8Array): string {
	let binary = '';
	for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
	const binary = atob(text);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return bytes;
}

/** The block's text as an attribute value. */
export function encodeSource(source: string): string {
	return toBase64(new TextEncoder().encode(source));
}

/** The block's text from an attribute value; null when it is not one `encodeSource` wrote. */
export function decodeSource(value: string): string | null {
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(fromBase64(value));
	} catch {
		return null;
	}
}

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The placeholder's markup, for a host that writes HTML. `index` is the block's position among its note's blocks. */
export function placeholderHtml(source: string, index?: number): string {
	const at = index === undefined ? '' : ` ${EMBED_INDEX_ATTR}="${index}"`;
	return `<div class="${EMBED_CLASS}" ${EMBED_SOURCE_ATTR}="${escapeAttr(encodeSource(source))}"${at}></div>`;
}

/**
 * What `richTableFence` needs of a markdown-it engine, as shapes: the package takes no dependency on markdown-it, and the
 * engine a host hands over is the one it already has.
 */
interface FenceToken { info: string; content: string }
/**
 * A markdown-it engine, as far as the rule needs one. The token, options and renderer types are the engine's own (a
 * parameter of a function is checked the other way round, so naming them here would refuse the engine's real types).
 */
interface MarkdownItLike<Token extends FenceToken, Options, Renderer> {
	renderer: {
		rules: { fence?: (tokens: Token[], idx: number, options: Options, env: unknown, self: Renderer) => string };
		renderToken(tokens: Token[], idx: number, options: Options): string;
	};
	core: { ruler: { push(name: string, fn: () => boolean): void } };
}

export interface FenceOptions {
	/** Wraps the placeholder in whatever the host's pipeline needs around it (Joplin's rich-text editor needs the block kept beside it). */
	wrap?: (placeholder: string, source: string, index: number) => string;
}

/**
 * The markdown-it rule for hosts whose Markdown pipeline is markdown-it (VS Code's preview, Joplin's viewer): a
 * ` ```rich-table ` fence becomes a placeholder, numbered in the order the document has them, and every other fence is
 * drawn by the rule the engine had. Markdown-it reads the fence, so a code fence inside the block, a `~~~` fence and a
 * fence in a list are handled as the engine handles them.
 */
export function richTableFence<Token extends FenceToken, Options, Renderer>(md: MarkdownItLike<Token, Options, Renderer>, options: FenceOptions = {}): void {
	const before = md.renderer.rules.fence;
	let index = 0;
	// Numbering is per document: the engine renders the next one with the same rule.
	md.core.ruler.push('rich-table-reset', () => { index = 0; return true; });
	md.renderer.rules.fence = (tokens, i, opts, env, self) => {
		const token = tokens[i];
		if (!token || token.info.trim().split(/\s+/)[0] !== 'rich-table') return before ? before(tokens, i, opts, env, self) : md.renderer.renderToken(tokens, i, opts);
		const at = index++;
		const placeholder = placeholderHtml(token.content, at);
		return options.wrap ? options.wrap(placeholder, token.content, at) : placeholder;
	};
}

export interface FoundEmbed {
	element: HTMLElement;
	source: string;
	/** Position among the note's blocks when the host wrote one. */
	index: number | undefined;
}

/** The placeholders under `root`, in page order, with their text. A placeholder whose text cannot be read is left out. */
export function findEmbeds(root: ParentNode): FoundEmbed[] {
	const found: FoundEmbed[] = [];
	for (const element of Array.from(root.querySelectorAll<HTMLElement>(`.${EMBED_CLASS}`))) {
		const source = decodeSource(element.getAttribute(EMBED_SOURCE_ATTR) ?? '');
		if (source === null) continue;
		const index = element.getAttribute(EMBED_INDEX_ATTR);
		found.push({ element, source, index: index === null || !/^\d+$/.test(index) ? undefined : Number(index) });
	}
	return found;
}
