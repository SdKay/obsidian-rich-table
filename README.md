<div align="center">

<img src="./docs/banner.png" alt="Rich Table" />

<p>
  <b>🔀 Merge &nbsp;·&nbsp; 🏷️ Type &nbsp;·&nbsp; 🎨 Style &nbsp;·&nbsp; 🧊 Freeze &nbsp;·&nbsp; 🔽 Sort &amp; Filter &nbsp;·&nbsp; Σ Summary &nbsp;·&nbsp; 📑 Sheets &nbsp;·&nbsp; 🗂️ Kanban &nbsp;·&nbsp; 📅 Calendar &nbsp;·&nbsp; 🔗 Wikilink &nbsp;·&nbsp; 📐 Math</b>
</p>

<p>
  <a href="https://github.com/SdKay/obsidian-rich-table/releases/latest">
    <img src="https://img.shields.io/github/v/release/SdKay/obsidian-rich-table?style=flat-square&color=7c3aed" alt="Latest release" />
  </a>
  <a href="https://github.com/SdKay/obsidian-rich-table/releases">
    <img src="https://img.shields.io/github/downloads/SdKay/obsidian-rich-table/total?style=flat-square&color=brightgreen" alt="Total downloads" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/github/license/SdKay/obsidian-rich-table?style=flat-square" alt="License" />
  </a>
  <a href="https://obsidian.md/plugins?id=rich-table">
    <img src="https://img.shields.io/badge/Obsidian-Community_Plugin-7c3aed?style=flat-square&logo=obsidian&logoColor=white" alt="Obsidian community plugin" />
  </a>
  <a href="https://obsidian.md/plugins?id=rich-table">
    <img src="https://img.shields.io/badge/dynamic/json?logo=obsidian&style=flat-square&color=%237c3aed&label=obsidian%20downloads&query=%24%5B%22rich-table%22%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json" alt="Obsidian community downloads" />
  </a>
  <a href="https://paypal.me/ssdking">
    <img src="https://img.shields.io/badge/Donate-PayPal-003087?style=flat-square&logo=paypal&logoColor=white" alt="Donate via PayPal" />
  </a>
</p>

<p>
  <a href="https://www.sdking.fun/en/wiki/rich-table/"><b>📖 Documentation</b></a> ·
  <a href="#installation">Install</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#demo">Demo</a> ·
  <a href="#more-features">More features</a> ·
  <a href="README_CN.md">中文</a>
</p>

<table>
  <tr>
    <td align="center" width="260">
      <img src="docs/wechat-qrcode.jpg" alt="WeChat public account" width="120" />
      <br/><sub>Follow on WeChat for more<br/>Obsidian plugins &amp; tools</sub>
    </td>
    <td align="center" width="260">
      <a href="https://discord.gg/ATCuQFeG">
        <img src="https://img.shields.io/badge/Discord-Join%20the%20community-5865F2?style=for-the-badge&logo=discord&logoColor=white" alt="Join the Discord community" />
      </a>
      <br/><sub>Questions, ideas and tips<br/><a href="https://discord.gg/ATCuQFeG">discord.gg/ATCuQFeG</a></sub>
    </td>
  </tr>
</table>

<table>
  <thead>
    <tr><th colspan="3">Other plugins I build</th></tr>
    <tr><th>Plugin</th><th>Description</th><th>Install page</th></tr>
  </thead>
  <tbody>
    <tr>
      <td><a href="https://github.com/SdKay/obsidian-rich-view"><b>Rich View</b></a></td>
      <td>Show draw.io, Visio and PowerPoint right in your notes</td>
      <td><a href="obsidian://show-plugin?id=rich-view">Open in Obsidian</a></td>
    </tr>
    <tr>
      <td><a href="https://github.com/SdKay/obsidian-rich-search"><b>Rich Search</b></a></td>
      <td>
        <b>Search:</b> scope, regex, whole word, case sensitivity, history<br/>
        <b>Across files:</b> PowerPoint, Excel, Draw.io, Visio, Excalidraw, PDF
      </td>
      <td><a href="obsidian://show-plugin?id=rich-search">Open in Obsidian</a></td>
    </tr>
  </tbody>
</table>

</div>

---

> A `rich-table` block is not standard Markdown: an editor or a site shows it as a table only with one of the hosts below. GitHub previews show it as code.

**Beyond Obsidian.** The format, the renderer and the editing layer are standalone npm packages, [rich-table](https://github.com/SdKay/rich-table), and this plugin is one of their hosts:

| Where | Repository | What it does |
|-------|------------|--------------|
| Obsidian | this repository | View and edit |
| VS Code | [rich-table-vscode](https://github.com/SdKay/rich-table-vscode) | Draws tables in the Markdown preview, read-only (prototype) |
| Joplin | [rich-table-joplin](https://github.com/SdKay/rich-table-joplin) | Draws tables in the note viewer, read-only (prototype) |
| Hexo | [rich-table-hexo](https://github.com/SdKay/rich-table-hexo) | Draws tables on a static site, read-only (prototype) |
| Your own app or page | [rich-table](https://github.com/SdKay/rich-table) | `@sdkxyx/rich-table-core`, `-render`, `-editor`, `-xlsx` |

Rich, interactive tables for Obsidian — with cell merges, inline editing, wikilink autocomplete, typed columns, drag-to-reorder, math formulas, lists, images, and more.

<div align="center">
<p>
  <img src="docs/en/index-overview.png" alt="Rich Table" width="700" />
</p>
</div>

---

## Installation

**Community plugin browser (recommended):**

1. Open **Settings → Community plugins → Browse**
2. Search for **Rich Table** and install
3. Enable the plugin

Or: [Open in Obsidian](https://obsidian.md/plugins?id=rich-table)

**Manual:** copy `main.js`, `manifest.json`, `styles.css` to `<vault>/.obsidian/plugins/rich-table/`

Minimum Obsidian version: **1.8.7**

> 📖 After installing, start with [Getting Started](https://www.sdking.fun/en/wiki/rich-table/getting-started/) in the documentation; if something looks wrong, see [Troubleshooting](https://www.sdking.fun/en/wiki/rich-table/troubleshooting/).

---

## Quick start

1. **Insert a table:** run **Insert rich-table block** from the command palette (or click the ribbon icon, or use the editor context menu). Pick a template, or **Insert blank table** and choose the rows and columns.
2. **Convert an existing table:** put the cursor in a Markdown table (or a `+---+` / `┌─┬─┐` text table) and run **Convert to rich-table**; it is replaced in place.
3. **Start editing:** click a cell to type, double-click it for the style panel, and click a row or column selector strip for the row or column menu.

<img src="docs/en/template-picker.gif" alt="Quick start demo" width="700" />

> 📖 Step-by-step guides in the documentation: [Getting Started](https://www.sdking.fun/en/wiki/rich-table/getting-started/) · [Your First Table](https://www.sdking.fun/en/wiki/rich-table/first-table/) · [Interface and Keyboard](https://www.sdking.fun/en/wiki/rich-table/interface/)

---

## Demo

Each feature is described in detail in the matching documentation chapter.

**Merge and split** — drag to select, then merge; double-click a cell to split it into two rows or columns. → [Merge and Split](https://www.sdking.fun/en/wiki/rich-table/merge-split/)

<img src="docs/en/merge.gif" alt="Merge cells demo" width="713" />

<img src="docs/en/split.gif" alt="Split cells demo" width="713" />

**Typed columns and styles** — click to switch a value, double-click to style. → [Column Types](https://www.sdking.fun/en/wiki/rich-table/column-types/) · [Appearance](https://www.sdking.fun/en/wiki/rich-table/appearance/)

<img src="docs/en/set.gif" alt="Typed columns and styles demo" width="713" />
<img src="docs/en/style-panel.gif" alt="Typed columns and styles demo" width="713" />

**Rows and columns** — long-press a selected strip and drag to move a block of rows or columns; drag an edge to resize, double-click to return to auto. → [Rows and Columns](https://www.sdking.fun/en/wiki/rich-table/rows-columns/)

<img src="docs/en/reorder.gif" alt="Reorder demo" width="700" />

<img src="docs/en/resize.gif" alt="Resize demo" width="700" />

**Title, footer and zoom** — click to edit inline, rendered as Markdown; the status bar zooms 25%–400%. → [Appearance](https://www.sdking.fun/en/wiki/rich-table/appearance/)

<img src="docs/en/title-footer.gif" alt="Title and footer demo" width="708" />

<img src="docs/demo-zoom.gif" alt="Zoom" width="751" />

**Sort, filter, summary rows** — one-time or live sort; filter by value; sum / average / min / max / count. → [Sort, Filter and Summary](https://www.sdking.fun/en/wiki/rich-table/sort-filter-summary/)

<img src="docs/en/sort.gif" alt="Sort" width="713" />

<img src="docs/en/filter.gif" alt="Filter" width="713" />

<img src="docs/en/aggregate.gif" alt="Summary rows" width="713" />

**Collapse, lock, auto-fit, themes** — collapse a table to its header; lock to disable graphical editing; auto-fit every column and row; switch built-in themes. → [Collapse, Lock and Export Image](https://www.sdking.fun/en/wiki/rich-table/collapse-lock-export/) · [Appearance](https://www.sdking.fun/en/wiki/rich-table/appearance/)

<img src="docs/en/collapse.gif" alt="Collapse" width="708" />

<img src="docs/en/lock.gif" alt="Lock" width="713" />

<img src="docs/demo-14-autofit.gif" alt="Auto-fit" width="473" />

<img src="docs/en/themes.gif" alt="Theme switch" width="708" />

**Status bar, transpose, nested tables** — selection statistics; swap rows and columns; a complete table inside a cell. → [Interface and Keyboard](https://www.sdking.fun/en/wiki/rich-table/interface/) · [Nested Tables](https://www.sdking.fun/en/wiki/rich-table/nested-tables/)

<img src="docs/en/status-bar.png" alt="Status bar" width="700" />

<img src="docs/demo-transpose.gif" alt="Transpose" width="489" />

<img src="docs/en/nested-tables-overview.png" alt="Nested tables" width="610" />

**Copy and paste with Excel and Markdown** — paste tables from Excel, Sheets or Markdown, copy a selection as Excel or Markdown, export `.xlsx`. → [Excel Interoperability](https://www.sdking.fun/en/wiki/rich-table/excel-interop/)

<img src="docs/demo-copy-from-excel.gif" alt="Copy from Excel" width="696" />

**Reference an external Excel file** — show and edit a vault `.xlsx` directly (multi-sheet and merges included); it refreshes when the file changes. → [External xlsx Files](https://www.sdking.fun/en/wiki/rich-table/external-xlsx/)

<img src="docs/demo-external-xlsx.gif" alt="External xlsx" width="800" />

**Auto fill** — select a whole row or column and fill it with numbers, circled numbers, Roman numerals or dates. → [Formulas and Auto Fill](https://www.sdking.fun/en/wiki/rich-table/formulas/)

---

## More features

| Feature | In one line | Documentation |
|---------|-------------|---------------|
| Keyboard | Arrow keys, `Tab`, `Enter` and `Esc` move and edit between cells | [Interface and Keyboard](https://www.sdking.fun/en/wiki/rich-table/interface/) |
| Formulas | Type `=` in a cell; arithmetic plus `SUM`/`AVG`/`MIN`/`MAX`/`COUNT`; references follow rows and columns | [Formulas and Auto Fill](https://www.sdking.fun/en/wiki/rich-table/formulas/) |
| Multi-sheet workbooks | Several tables in one block, switched by tabs | [Multi-sheet Workbooks](https://www.sdking.fun/en/wiki/rich-table/workbook/) |
| Kanban and calendar | Group the same data into a kanban by a column, or lay it out on a calendar by date | [Kanban and Calendar](https://www.sdking.fun/en/wiki/rich-table/views/) |
| Tasks tables | List the tasks in your vault with a Tasks-style query | [Tasks Tables](https://www.sdking.fun/en/wiki/rich-table/tasks-table/) |
| Built-in themes | `academic` (three-line) and `grid` (all borders), plus CSS variables for small tweaks | [Appearance](https://www.sdking.fun/en/wiki/rich-table/appearance/) |
| Settings | Editing in reading view, single-click editing, default theme, note editor, toolbar buttons, custom types and more | [Settings](https://www.sdking.fun/en/wiki/rich-table/settings/) |
| Scenarios | Project tracking, budget sheet, external Excel, complex report, with blocks you can paste | [Scenarios](https://www.sdking.fun/en/wiki/rich-table/scenarios/) |
| Format | The YAML fields of a `rich-table` block, style targets, backward compatibility | [Block Fields](https://www.sdking.fun/en/wiki/rich-table/block-fields/) · [Compatibility and Format](https://www.sdking.fun/en/wiki/rich-table/compatibility/) |
| Troubleshooting | Context menu, reading view, version notices and more | [Troubleshooting](https://www.sdking.fun/en/wiki/rich-table/troubleshooting/) |

The interface follows Obsidian's language setting: English, Simplified Chinese, Deutsch, Français, 日本語 and 한국어 (German, French, Japanese and Korean are machine translations; fixes are welcome as PRs to the files under `src/i18n/`). Other languages show English.

### Claude Code Skill and command line

The repository ships a [skill](skills/obsidian-rich-table/SKILL.md) that lets AI assistants such as Claude Code create and modify `rich-table` blocks in your vault, and a command-line tool, `rich-table.cjs`, that does not depend on Obsidian.

```bash
npx skills add SdKay/obsidian-rich-table -g -a claude-code
```

See [Agent Skill and Command Line](https://www.sdking.fun/en/wiki/rich-table/agent-skill/).

---

## Why Rich Table?

A detailed comparison against Obsidian's native Markdown tables and several community table plugins (maintenance status varies). Based on each project's public README/docs as of 2026-09 — feature sets may change with newer releases.

Legend: 🟢 fully supported　🔴 not supported　🟡 partial support / limited

<table>
<thead>
<tr>
<th colspan="2">Dimension</th>
<th><a href="https://github.com/SdKay/obsidian-rich-table">Rich Table</a></th>
<th><a href="https://www.markdownguide.org/extended-syntax/#tables">Native MD table</a></th>
<th><a href="https://github.com/tgrosinger/advanced-tables-obsidian">Advanced Tables</a></th>
<th><a href="https://github.com/aidenlx/table-extended">Table Extended</a></th>
<th><a href="https://github.com/niconekoru/obsidan-advanced-table-xt">Advanced Table XT</a></th>
<th><a href="https://github.com/pistacchio/obsidian-enhanced-tables">Enhanced Tables</a></th>
<th><a href="https://github.com/moranrs/table-master">Table Master</a></th>
<th><a href="https://github.com/yaye-work/obsidian-better-tables">Better Tables</a></th>
<th><a href="https://github.com/maniarasan-zuper/smart-table">Smart Table</a></th>
</tr>
</thead>
<tbody>

<tr><td rowspan="2"><b>Data Format &amp; Storage</b></td><td>Data carrier</td><td>YAML code block</td><td>Native MD</td><td>Native MD</td><td>MD (MMD6)</td><td>Native MD</td><td>MD + YAML config</td><td>Native MD</td><td>MD + hidden comment</td><td>JSON code block</td></tr>
<tr><td>Obsidian-only?</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟡</td><td>🔴</td></tr>

<tr><td rowspan="7"><b>Cell Content</b></td><td>Click-to-edit cells inline</td><td>🟢</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟡</td><td>🟢</td><td>🟢</td><td>🟢</td></tr>
<tr><td>Rich text (bold/links/images…)</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟡</td><td>🟢</td><td>🟡</td><td>🔴</td></tr>
<tr><td>Lists inside a cell</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🟡</td><td>🟢</td><td>🔴</td><td>🔴</td></tr>
<tr><td>Wikilink autocomplete</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟡</td><td>🔴</td></tr>
<tr><td>LaTeX math formulas</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>Multi-line content</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🔴</td></tr>
<tr><td><b>Typed columns (status/priority/date…)</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟢</td></tr>

<tr><td rowspan="6"><b>Structural Editing</b></td><td><b>Cell merge / split</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td></tr>
<tr><td><b>Drag-resize column width/row height</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🟢</td></tr>
<tr><td><b>Auto-fit row height/column width</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td><b>Drag-reorder rows/columns</b></td><td>🟢</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🟢</td></tr>
<tr><td>Insert/delete/hide rows &amp; columns</td><td>🟢</td><td>🟡</td><td>🟢</td><td>🟡</td><td>🟡</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🟢</td></tr>
<tr><td>Transpose whole table</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>

<tr><td rowspan="8"><b>Data Operations</b></td><td>Sorting</td><td>🟢</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🔴</td><td>🟢</td></tr>
<tr><td><b>Row filtering by value</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟢</td></tr>
<tr><td><b>Cell formulas</b></td><td>🟢</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟡</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>Summary / aggregate rows</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>Paste table from Excel/web</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td></tr>
<tr><td>Export CSV</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟢</td></tr>
<tr><td><b>Export / link .xlsx</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>Nested tables</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>

<tr><td rowspan="5"><b>Style &amp; Appearance</b></td><td>Per-cell/row/column custom style</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟡</td><td>🟢</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>Built-in themes</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td><b>Column alignment</b></td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🟢</td></tr>
<tr><td><b>Table title / footer note</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟡</td><td>🔴</td><td>🔴</td></tr>
<tr><td><b>Whole-table zoom</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>

<tr><td rowspan="3"><b>Interaction &amp; Usability</b></td><td>Keyboard arrow/Tab/Enter navigation</td><td>🟢</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🔴</td></tr>
<tr><td><b>Freeze rows/columns</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>Table lock</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>

<tr><td rowspan="3"><b>Other Features</b></td><td><b>Multi-sheet workbook</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>Kanban / calendar view</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>Table snapshot export (PNG/SVG)</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>

</tbody>
</table>

---

## License

[AGPL-3.0](LICENSE) — derivatives must be open-sourced under the same license.

For **commercial licensing**: sdkxyx@gmail.com

---

## Acknowledgements

.xlsx parsing/writing is powered by [@office-kit/xlsx](https://github.com/office-kit/xlsx).

---

## Support the Project
Rich Table is free and open-source under the AGPL-3.0 license. If this plugin has improved your workflow, you can support its ongoing development with a voluntary donation. Every contribution helps fix bugs, add new features, and maintain compatibility with future Obsidian updates.

### 💳 PayPal
[![Donate via PayPal](https://img.shields.io/badge/Donate-PayPal-003087?style=flat-square&logo=paypal&logoColor=white)](https://paypal.me/ssdking)

### 🧧 WeChat Pay / Alipay

| WeChat Pay | Alipay |
|:---:|:---:|
| <img src="docs/wechat-donate.jpg" width="120" alt="WeChat Pay donation QR code" /> | <img src="docs/alipay-donate.jpg" width="120" alt="Alipay donation QR code" /> |

Thank you for your support! 🙏

---

## Feedback

Issues and feature requests: [GitHub Issues](https://github.com/SdKay/obsidian-rich-table/issues)

---

[![Star History Chart](https://api.star-history.com/svg?repos=SdKay/obsidian-rich-table&type=Date)](https://star-history.com/#SdKay/obsidian-rich-table&Date)


<p>
  <a href="https://obsidian.md/plugins?id=rich-table">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SdKay/obsidian-rich-table/stats/downloads-dark.svg" />
      <img src="https://raw.githubusercontent.com/SdKay/obsidian-rich-table/stats/downloads-light.svg" alt="Obsidian community downloads over time" width="720" />
    </picture>
  </a>
</p>
