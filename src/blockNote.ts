/**
 * The note one block is written in, as the program the block runs in lets it be read and changed. The block layer asks
 * for nothing else of a note: where its block is, and to have its text replaced. What a note is (a file in a vault, a page
 * in a web editor) is the host's.
 */

/** The lines of a code block in its note: the opening fence and the closing one, both counted from 0. */
export interface BlockLines {
	lineStart: number;
	lineEnd: number;
}

/** What became of a `replace`: it is in the note, or the note (or the block's place in it) is no longer there. */
export type ReplaceResult = 'written' | 'gone';

export interface BlockNote {
	/** The path of the note, as the host names it. */
	readonly path: string;
	/**
	 * Where the block is now, or null when it cannot be found (the block has left the note or the page). It answers at
	 * once and reflects the note as it is at that moment, so a caller that writes later asks first, while the block is
	 * still where it was. A host whose note lives elsewhere keeps its own view of the block's place to answer from.
	 */
	where(): BlockLines | null;
	/**
	 * Replaces the text between the fences of the block that `lines` locates with `text`, together with the rest of the
	 * note and with any other change to it. The note keeps every other line as it is, and a block under a list item keeps
	 * its indent. Resolves once the change is in the note, or with `'gone'` when there was no note to change; it rejects
	 * only when the host failed to write.
	 */
	replace(lines: BlockLines, text: string): Promise<ReplaceResult>;
}
