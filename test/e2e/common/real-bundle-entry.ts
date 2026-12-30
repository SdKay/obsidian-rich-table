// Entry point for the browser bundle used by e2e fixtures — re-exports the
// REAL, unmodified source functions under test (not hand-ported copies).
// Bundled by build-bundle.mjs into real-bundle.generated.js (gitignored,
// rebuilt fresh before every e2e run — see playwright.config.ts's
// globalSetup) and exposed on window as `RichTableReal`.
import { getLanguage, parseYaml, stringifyYaml } from './obsidian-shim';
import { setLanguageSource } from '../../../../rich-table/packages/render/src/i18n';
import { setYamlAdapter } from '../../../../rich-table/packages/core/src/yamlAdapter';

setYamlAdapter({ parse: parseYaml, stringify: stringifyYaml });
setLanguageSource(getLanguage);

export { parseTable, parseWorkbook, parseSource } from '../../../../rich-table/packages/core/src/parser';
export { applyFreeze } from '../../../../rich-table/packages/render/src/renderFreeze';
export { scrollContentOffset } from '../../../../rich-table/packages/render/src/renderGeometry';
// The whole interactive renderer — hover strips, floating panels, cell editing —
// reachable now that obsidian-shim.ts provides a runtime for the `obsidian`
// module. Previously untestable in any form.
export { renderTable } from '../../../../rich-table/packages/render/src/renderer';
export { obsidianBlockNote } from '../../../src/obsidianBlockNote';
export { applyCodeLineHeightFix } from '../../../../rich-table/packages/render/src/renderAutofit';
export { reserveSelectorLeftPad } from '../../../../rich-table/packages/render/src/renderGeometry';
export { ChoiceRegistry } from '../../../../rich-table/packages/render/src/choiceRegistry';
// The shim's Component, so a test can hand renderTable a real lifecycle owner.
export { Component as ShimComponent } from './obsidian-shim';
// The hover-pin counter, so a test can assert the pin was released rather than
// inferring it from the strips (which would confuse "released" with "the pointer
// happens to be away").
export { isHoverPinned, getActiveCellMenu } from '../../../../rich-table/packages/render/src/renderHoverPin';
// The shim's Menu, so a test can see which value-picker menu is open and drive
// its entries. Note the shim renders no menu chrome and attaches no keyboard
// handling of its own — enough to assert this plugin's tracking and close-on-Tab
// wiring, but it cannot tell you whether the REAL Obsidian Menu consumes a
// keystroke before it reaches a document-level listener. That question is settled
// by hand in the app.
export { Menu as ShimMenu } from './obsidian-shim';
export { addCellHighlightItems } from '../../../src/obsidianCellMenu';
export { clearCellPickOutside } from '../../../../rich-table/packages/render/src/renderEditorMenu';
export { insertPlainText } from '../../../../rich-table/packages/render/src/editorPaste';
export { buildOccupied, getMergeOrigin } from '../../../../rich-table/packages/render/src/renderGridHelpers';
export { rowSpace } from '../../../../rich-table/packages/render/src/rowSpace';
export { canFreezeRows, canFreezeCols } from '../../../../rich-table/packages/core/src/operations';
export { cellEffectiveStyle, applyColStyle, applyStyleRulesV2, applyResolvedStyle } from '../../../../rich-table/packages/render/src/renderCellStyle';

// The write-back layer. Its Obsidian surface is small — a vault that can read and
// rewrite a file, and the line range of the code block within it — so an in-memory
// stand-in is enough to exercise the parts that historically caused trouble:
// rewriting the note, and staying visually continuous across the rebuild Obsidian
// performs afterwards.
export { savedFor } from '../../../../rich-table/packages/render/src/rebuildHandoff';
export { TableBlock, refreshAllTableBlocks, findBlockAt, waitForBlockAt, BLOCK_WAIT_FRAMES } from '../../../src/tableBlock';
export { BetterTableSettingTab, DEFAULT_SETTINGS } from '../../../src/settings';
export { FakeVault, FakeMetadataCache, FakeFileManager, Notice } from './obsidian-shim';
export { setNativeEditorEnabled } from '../../../src/nativeCellEditor';
export { setListStartAnyNumber } from '../../../../rich-table/packages/render/src/cellList';
export { watchNoteScroll, isNoteScrolling } from '../../../../rich-table/packages/render/src/noteScroll';
export { XlsxFileViewer } from '../../../src/xlsxFileViewer';
export { TFile as ShimTFile } from './obsidian-shim';
export { revealCell, findAnchorCell } from '../../../src/searchReveal';
export { markSpans, markableText, SEARCH_HIT_CLASS } from '../../../../rich-table/packages/render/src/searchHighlight';
export { linkAt } from '../../../src/cellLinks';
export { SearchPanelFollower } from '../../../src/searchPanel';
export { MarkdownRenderer as ShimMarkdownRenderer } from './obsidian-shim';
export { applyCellPadding } from '../../../src/cellPadding';
export { scanTasks } from '../../../src/tasks/taskScan';
export { exportSheetHtml, STATIC_EXPORT_CSS } from '../../../src/staticExport';
export { exportWorkbookHtml } from '../../../src/staticExport';
export { createBlockExportProvider } from '../../../src/blockExportProvider';
export { exportCss } from '../../../src/blockExportProvider';

// A Host built on the shim, and the checks every Host must pass: the contract is run in the page against it.
export { shimHost, shimMenu, shimScope } from './shim-host';
export { contract as hostContract } from '../../../../rich-table/packages/render/src/hostContract';
