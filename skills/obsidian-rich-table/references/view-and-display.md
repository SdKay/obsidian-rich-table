# Table-level display fields

Optional top-level fields that change how a table looks or behaves: `theme`, `locked`, `collapsed`, `header`, `sort`, `aggregate`, `freezeRows`/`freezeCols`, `viewWidth`/`viewHeight`, `wrap`, `zoom`, `statusBarMode`, `statusBarScrollWidth`, `views`/`activeViewId`. The theme choices themselves are listed in [themes.md](themes.md).

### `theme` (string, optional)
Built-in visual theme applied to the table. Themes control appearance only
(colors, borders, fonts) and never affect data.

| Value | Appearance |
|-------|-----------|
| *(omit)* | Default — no special styling |
| `academic` | Booktabs style: three horizontal rules only (toprule / midrule / bottomrule), no vertical lines, no backgrounds |
| `grid` | Excel "All Borders" style: every cell boundary visible, a bolder outer frame, and a bolder rule between the header and the data |

```yaml
theme: academic
```

### `locked` (boolean, optional)
When `true`, all graphical editing is disabled for this table.

### `collapsed` (boolean, optional)
When `true`, only the title (if any) and header row render — the table body
and footer are hidden (with `header: false`, only the title). Toggle via the fold-icon button in the top-left corner.

### `header` (boolean, optional)
`false` hides the header row, for a table whose rows are records of their own. Absent = shown; write the field only as `false`. The columns keep their `name` (views, kanban and calendar labels and the `.xlsx` export use it) and the column selector strip still opens the column menu; only the row is not drawn. A style target or merge that names `header` stays in the block untouched and is drawn nowhere, so turning the header back on brings it back. Without a header, `freezeRows: N` freezes the first `N` rows of the body (see below), and an exported `.xlsx` has no header row: its first row is the first data row. Toggle via **View settings → Show header row**.

### `sort` (object, optional)
Live/persistent row sort — the popup menu opened by selecting a single column
in the column selector strip has two sort modes:
- **"Sort ascending" / "Sort descending"** — one-time: reorders `rows[]` in the
  YAML immediately, then forgets about it. No `sort` field is written; manual
  drag-reorder keeps working normally afterward.
- **"Keep sorted ascending" / "Keep sorted descending" / "Clear live sort"** —
  live: writes this `sort` field instead of touching `rows[]`. Re-applied on
  every render (so newly-inserted rows also land in the right place), and
  disables the row drag-grip while active since the display order is derived,
  not stored. A live sort in effect also shows a small always-visible
  indicator directly in that column's header cell (same corner as the filter
  button, stacked above it if both are active on that column), independent of
  the popup menu, specifically so it's never silently forgotten — click it to
  clear.

The order is the same on every platform. A column of a choice type goes by the
order its options are defined in. A `date` column goes by date, and a value that
is no date comes last. Any other column puts numbers first (by value; `1e3`,
`0x10` and `Infinity` are text), then text, then blanks; text ignores case and
reads a run of digits as a number (`Task 2` before `Task 10`), otherwise by code
point, not by any language's alphabet. Descending reverses the order inside each
of those groups, not the groups, so blanks stay last.

Both modes are omitted/disabled while any `merges` entry spans more than one
row (filter stays on its own funnel icon in the header — unaffected by any of
this).

```yaml
sort:
  colId: c_000001
  dir: desc  # or asc
```

### `aggregate` (array of `sum`|`avg`|`min`|`max`|`count`, optional)
Active summary/statistic rows — **table-wide, not per-column**: turning on
`sum` shows one summary row computing a sum for every column where that's
meaningful (numeric cells), leaving columns with no numeric data blank in that
row. Array order is render order (top to bottom).

Toggle via the Σ icon in the left control column (next to lock/auto-fit/theme),
or via the "Sum"/"Average"/"More" group in the column selector's popup menu
(same table-wide toggle, just reachable from a column-selection context too —
it does **not** scope the statistic to that column). Each rendered summary row
also gets its own row-selector cell — click it for a "Remove this summary row"
menu, or drag its grip to reorder that row among the other summary rows.

```yaml
aggregate:
  - sum
  - avg
```

### `freezeRows` / `freezeCols` (non-negative integer, optional)
Keeps the header row plus the first `freezeRows` data rows (`freezeRows: 0` = header only; with `header: false`, the first `freezeRows` rows and `0` = none), and/or the first `freezeCols` columns, visible while the table scrolls. A position, not a set of IDs: reordering rows changes which rows are in the frozen region. Omit the field for no freeze. A count that would cut a merged cell in half is invalid; the plugin shrinks it to the largest count that does not, so do not write one.

```yaml
freezeRows: 1
freezeCols: 1
```

### `viewWidth` / `viewHeight` (number in px, optional)
Fixed size of the table's viewport, set by dragging the view's edges. Omit for automatic size: width hugs the table (capped at the page, wider tables scroll horizontally) and height grows with the content up to about the screen height, then scrolls inside the view. The view never gets narrower than its status bar needs, so a smaller `viewWidth` is shown at that width and kept as written. Only write these when the user asked for a fixed size.

```yaml
viewWidth: 640
viewHeight: 360
```

### `wrap` (boolean, optional)
The default for every column's `wrap`; omit for `true`. With wrapping on, a column without a `width` shares out the room the view leaves (the page, or `viewWidth`) and its text folds onto several lines, down to its longest word; only content that cannot wrap (a long link, a wide image) makes the view scroll sideways. `false` keeps every column's text on one line, so a wide table scrolls sideways instead. A column's own `wrap` overrides it. The plugin writes `wrap: true` on every table it creates; do the same when creating a table, and write `false` only when the user asked for one-line columns.

```yaml
wrap: false
columns:
  - { id: c_1, name: Notes, wrap: true }
```

### `zoom` (number, optional)
Display scale in percent, 25 to 400; omit for 100. Out-of-range values are clamped. It scales the table only, not the status bar.

```yaml
zoom: 125
```

### `statusBarMode` (`pinned` | `hover`, optional)
Whether the bottom status bar (selection stats, zoom, horizontal scrollbar) is shown. Omit or `pinned` = shown. `hover` is the stored value for **hidden**; the name is historical and kept so existing notes keep working. A workbook with two or more sheets always shows the bar, because the sheet tabs live in it.

### `statusBarScrollWidth` (number in px, optional)
Width of the status bar's right-hand section (stats and scrollbar), set by dragging the divider. Omit for the default width.

### `views` and `activeViewId` (optional)
Extra ways to display the same rows besides the default table. Omit both for just the table.

| Field | Type | Description |
| ----- | ---- | ----------- |
| `id` | string | Stable view ID |
| `type` | `table` \| `kanban` \| `calendar` | View kind |
| `name` | string | Optional. Omitted: derived from the grouping column, and follows its renames |
| `kanban.groupByColId` | string | Required for `kanban`: a column with a choice type; its options become lanes |
| `calendar.dateColId` | string | Required for `calendar`: a `type: date` column; rows with an empty or invalid date go to an "Unscheduled" tray |

`activeViewId` selects which entry is shown; absent or unmatched means the default table. Deleting or retyping the column a view depends on removes that view.

```yaml
views:
  - id: v_000000
    type: kanban
    kanban:
      groupByColId: c_000001
activeViewId: v_000000
```
