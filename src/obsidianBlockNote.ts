import { TFile, type App, type MarkdownPostProcessorContext } from 'obsidian';
import { spliceBlock } from '@sdkxyx/rich-table-core/internal';
import type { BlockLines, BlockNote, ReplaceResult } from '@sdkxyx/rich-table-core/internal';

/** A block of a note in an Obsidian vault: found through the post-processor's context, written through `vault.process`. */
export function obsidianBlockNote(app: App, path: string, ctx: MarkdownPostProcessorContext, el: HTMLElement): BlockNote {
	return {
		path,
		where(): BlockLines | null {
			const info = ctx.getSectionInfo(el);
			return info ? { lineStart: info.lineStart, lineEnd: info.lineEnd } : null;
		},
		async replace(lines: BlockLines, text: string): Promise<ReplaceResult> {
			const file = app.vault.getAbstractFileByPath(path);
			if (!(file instanceof TFile)) return 'gone';
			await app.vault.process(file, content => spliceBlock(content, lines.lineStart, lines.lineEnd, text));
			return 'written';
		},
	};
}
