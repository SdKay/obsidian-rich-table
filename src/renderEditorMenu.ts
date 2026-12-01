import { insertPlainText } from './editorPaste';
import type { TextEdit } from './highlightText';

/** Selection as character offsets into the editor's textContent. */
function readSelection(editor: HTMLElement): { from: number; to: number } | null {
	const sel = activeWindow.getSelection();
	if (!sel || sel.rangeCount === 0) return null;
	const range = sel.getRangeAt(0);
	if (!editor.contains(range.startContainer) || !editor.contains(range.endContainer)) return null;
	const offsetOf = (node: Node, offset: number) => {
		const before = activeDocument.createRange();
		before.selectNodeContents(editor);
		before.setEnd(node, offset);
		return before.toString().length;
	};
	return { from: offsetOf(range.startContainer, range.startOffset), to: offsetOf(range.endContainer, range.endOffset) };
}

function writeSelection(editor: HTMLElement, from: number, to: number): void {
	const walker = activeDocument.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
	const locate = (target: number): [Node, number] => {
		let seen = 0;
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const len = n.textContent?.length ?? 0;
			if (target <= seen + len) return [n, target - seen];
			seen += len;
		}
		return [editor, editor.childNodes.length];
	};
	walker.currentNode = editor;
	const [startNode, startOffset] = locate(from);
	walker.currentNode = editor;
	const [endNode, endOffset] = locate(to);
	const range = activeDocument.createRange();
	range.setStart(startNode, startOffset);
	range.setEnd(endNode, endOffset);
	const sel = activeWindow.getSelection();
	sel?.removeAllRanges();
	sel?.addRange(range);
}

export function applyEdit(editor: HTMLElement, edit: TextEdit | null): void {
	if (!edit) return;
	editor.focus();
	writeSelection(editor, edit.from, edit.to);
	insertPlainText(editor, edit.replacement);
	writeSelection(editor, edit.selFrom, edit.selTo);
}

export interface CellPick { editor: HTMLElement; from: number; to: number }
let picked: CellPick | null = null;

/** The cell text the last right-click was opened on, if it is still there. */
export const pickedCell = (): CellPick | null => picked;

/**
 * Leaves the right-click to the host's own menu and only records which cell text it was
 * opened on. The host's items act on the note's editor, so highlighting needs its own items
 * (see obsidianCellMenu.ts).
 * `onOpenChange(true)` holds the cell's blur-to-save until the click that dismisses the menu.
 */
export function trackCellContextMenu(editor: HTMLElement, onOpenChange: (open: boolean) => void): void {
	editor.addEventListener('contextmenu', () => {
		const sel = readSelection(editor);
		picked = sel ? { editor, ...sel } : null;
		onOpenChange(true);
		const end = (evt: Event) => {
			if (evt.target instanceof Element && evt.target.closest('.menu')) return;
			activeDocument.removeEventListener('mousedown', end, true);
			activeDocument.removeEventListener('keydown', end, true);
			onOpenChange(false);
		};
		activeDocument.addEventListener('mousedown', end, true);
		activeDocument.addEventListener('keydown', end, true);
	}, true);
}

/** Forgets the recorded cell when the right-click was anywhere else. */
export function clearCellPickOutside(evt: MouseEvent): void {
	if (picked && !(evt.target instanceof Node && picked.editor.contains(evt.target))) picked = null;
}
