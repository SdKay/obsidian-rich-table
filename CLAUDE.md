# CLAUDE.md

Obsidian plugin: a `rich-table` fenced code block rendered as an interactive table. The block's YAML front-matter is the only data source; every edit is a pure reducer op written back to the note.

## Commands

```bash
npm run dev            # watch mode
npm run build          # generate meta → tsc → eslint → minified main.js
npm run lint           # ESLint (obsidianmd recommended rules)
npm test               # vitest (the plugin's own logic; the packages test theirs)
npm run test:e2e       # playwright, real renderer in a browser, at dpr 1 and 1.5
npm run verify:ci      # what CI does: clean install, build, changelog check, tests — run before releasing
```

After code changes run `npm run build`, then copy `main.js manifest.json styles.css` into `<vault>/.obsidian/plugins/rich-table/` and reload the plugin. Keep the vault path in your personal global config, not here.

## Packages

The renderer, the format and the editing layer are not in this repository. They are the packages in `../rich-table`
(`@sdkxyx/rich-table-core`, `-render`, `-editor`, `-xlsx`), and this plugin is one of their hosts. Change behaviour of a
table there; change only what is Obsidian's here.

- The build uses the published packages, pinned to an exact version (their `./internal` entries may change with it).
  The unit, e2e and perf tests read the sources instead, so `../rich-table` must be beside this repository, at the tag
  `v<that version>`, with `npm ci` run in it; `ci-full` clones it so.
- To try an unpublished package change here: `npm install --no-save ../rich-table/packages/<name>` after building it.
- Whatever the plugin needs of a package goes through its public entry or `./internal`; add the export there.
- The bundle sets `preserveSymlinks`, so a shared dependency is not carried twice. Unit, e2e and perf tests alias the
  packages to their sources (`test/packageSources.mjs`), so a test that reaches into a source file and the plugin code
  get the same module.
- `styles.css` is copied from the render package by the build: never edit it here.

## Architecture

```
code block → TableBlock (tableBlock.ts) → BlockController (editor package) → renderTable (render package)
UI interaction → StructuralOpV2 → BlockController → applyStructuralOpV2 (core) → serializeTable → vault.process()
```

- What is here: the Obsidian host (`obsidianHost.ts`, `obsidianBlockNote.ts`, menus, modals, the native cell editor),
  the settings, the `.xlsx` file view and Rich Search, the tasks engine (`src/tasks`, the only other kind of source),
  export and snapshot, and the agent skill's command-line tool (`src/cli.ts`).
- `renderer.ts` never touches the filesystem; it only emits ops. New behaviour belongs in a reducer op or a pure module
  first, DOM second.
- Tables are ID-based (`r_…`, `c_…`); styles and merges address IDs, never positions.
- A block whose rows come from elsewhere has a `BlockSource`; `TableBlock` never tests which kind it is. The `.xlsx`
  kind is the xlsx package over `xlsxVaultFiles.ts`; the tasks kind is `src/tasks/tasksBlockSource.ts`.
- Every write-back rebuilds the table in a fresh container. State that must survive a rebuild goes through a
  `cacheKey`-keyed handoff module (`render*Handoff.ts`); `injectSaved` keeps the old look in place while the new render
  completes. You cannot reach the previous instance's DOM from the new one.
- The committed `rich-table.cjs` is a build output that agents run directly; commit it with whatever changes it.

## Layout and interaction invariants

- **One width constant.** `SEL_UNIT` (`selectorLayout.ts`, mirrored as `--bt-sel-unit`) sizes the toolbar, row/col selectors, row/col adders and the vertical scrollbar. Left and right are designed as mirrors; change them together.
- **Reserve space permanently, never on hover.** Padding for hover-only strips is reserved from first paint and never collapsed; toggling it on hover shifts the table and can change the pane's scrollbar.
- **The view (outer frame) contains the status bar.** Frame bounds come from one place, `viewSpan` (`renderGeometry.ts`), shared by the runtime and first-paint code paths. The resize handles are positioned from the frame's `--of-*` box.
- **Top gap.** One value, `TOP_STRIP_PAD` → `--bt-sel-pad`, applies to every table (editable, locked, read-only), written once at creation; its CSS rule is deliberately doubled-class so host stylesheets cannot override it.
- **Prefer adjacency to absolute coordinates** when positioning one element relative to another, and keep conditionals to variable assignment with one shared rendering path.
- **Positions are logical px.** `zoom` is CSS `zoom` on the table subtree; divide measured visual rects by it. The status bar and frame live outside the zoomed subtree.
- **Column widths live on the cells.** The table is always laid out by the browser (`table-layout: auto`); a column with a `width` pins its cells through `applyColStyle`, never the `<col>`. Read a column's width from its `<col>` rect. Only a column drag switches to fixed layout, for its own length (`freezeColWidths`).
- **A floating panel never covers its anchor** (`placePanel`): a long press on a selected strip must land on the strip.
- Frozen rows/columns, block reorder and similar features read live geometry; unit-test their pure planning, e2e-test the DOM.

## `.xlsx` file view and Rich Search

- **The `.xlsx` tab is read-only, by decision.** Its value is browsing and search; write-back is out of scope until it is wanted. It does not go through `TableBlock`; the two share only the xlsx package's `watchXlsxFile` and `settleRenderedTables`, so a new post-attach fix goes into the latter, not into one caller.
- **Extension ownership uses Obsidian internals** (`viewRegistry.unregisterExtensions`/`unregisterView`), read from the source and not measured. If they are missing the setting falls back to "reload to finish".
- **`richSearchApi.ts` is a verbatim copy of the Rich Search contract.** Change the contract first, then every copy. Changing what `xlsxExtract.ts` or `blockExtract.ts` returns means bumping the matching version constant. Both readers stay free of `obsidian` imports (a test enforces it).
- **Search marks are transient and never written** to the file or the note. Their lifetime, colour and which one is "opened" (brighter) are decided by the Rich Search panel; every view that marks follows it through the one `SearchPanelFollower`. Mark text as it is shown, not from the raw value.
- **Opening a hit never moves the cursor into a block** (Live Preview would show it as source). Revealing a hit in a block may switch sheets in memory only, never in the note.
- **A note can hold several live copies of one block** (Reading view rebuilds sections). Look a block up through `findBlockAt`, which takes the one that is on screen.
- Scrolling to a cell must clear the frozen rows and columns, so it does not use `scrollIntoView`.
- The e2e shim stands in for Obsidian: keep `Setting.descEl`, `HTMLElement.toggle` and `isShown` faithful, and run all of `test/e2e` before committing shared-code changes (settings tab, `render()`). Its `MarkdownRenderer` emits plain text only.

## Backward compatibility of the code block

A block is user content in people's notes; breaking it is data loss.

- Extend with new optional YAML fields; never rename or remove existing ones. Parsers ignore unknown fields and trailing content, but a write keeps the unknown keys of the table, a column, a row, a merge, a style, a view and a workbook, and a cell or formula under a column the table lacks (`extra.ts`). That includes the keys inside `sort`, `tasks`, `xlsxSource`, `kanban` and `calendar`, and an unknown value of an enumerated key: a column's or style's `align`, `statusBarMode`, `sort.dir`, a summary row, a kind of view. The user setting or clearing that key drops the old value (`forget`, called where a reducer changes it). A value of the wrong kind (`width: wide`) or a legal one that equals the default (`locked: false`) is not kept, so a block does not grow keys nobody meant.
- A change that alters how existing fields are interpreted, or that an old parser would misread, needs a `CURRENT_TABLE_VERSION` bump.
- A table written with a newer version is refused with a banner rather than half-parsed; so is a block that is not a table this build reads. Neither is ever written back.
- Prefer a discriminated-union extension (scalar vs object) over pre-generalizing a field.
- **Any change to the code block's fields (add, remove, rename, or change what a field means) must update the skill in `skills/obsidian-rich-table/` in the same commit.** It is the agent-facing format reference; a stale one makes agents write blocks the plugin misreads. Core fields live in `SKILL.md`; the rest are in `references/` (formulas, display fields, workbook/xlsx, style targets, cell content, examples, themes). Update the field's section, the examples that use it, and the style-target reference if targets changed, and keep the index table in `SKILL.md` in step when a field moves or is added. Pure UI changes that leave the block untouched do not need it.

## Themes, styles and languages

Themes (`src/themes/*.css`), `styles.css`, the UI dictionaries (`src/i18n/<lang>.ts`, typed against `en.ts`) and the
starter templates live in the packages (render; templates in editor). Their rules there:

- Theme CSS may set custom properties and non-layout visuals only; layout properties live in `styles.css`.
- A user's explicit per-cell style always wins over a theme, enforced once in `applyResolvedStyle`.
- Obsidian styles markdown tables with specificity our single-class rules can lose to; when a rule must hold, double
  the class and cover it with a test here that injects a hostile host rule.
- Read UI strings with `t()`/`fmt()`, never branch on the language; a new `en.ts` key needs a value in every language.

## Testing

- `test/*.test.ts` (vitest) for the plugin's pure logic (package logic is tested in `../rich-table`); `test/e2e` (Playwright) for behaviour. Run e2e serially (`--workers=1`) and in batches; the full suite can exhaust memory otherwise.
- Every e2e test runs at dpr 1; one tagged `{ tag: '@geometry' }` also runs at dpr 1.5. Tag any test that asserts a size, position, scroll offset, inline width or pixels, whether it reads it directly or through a helper; an untagged one loses the fractional-scaling check without a warning.
- Three fixtures, smallest that works: `renderReal` (real merge/style resolution), `renderFull` (real `renderTable`, ops land in `window.__btOps`), `renderBlock` (real `tableBlock`, writes a note; call `reprocess()` to simulate Obsidian's rebuild).
- `common/obsidian-shim.ts` stands in for Obsidian; keep it faithful where layout, event timing or `Component` lifecycle matter. `common/obsidian-vars.css` carries Obsidian's competing table declarations so a rule that cannot win the cascade fails here, not in a vault.
- Frozen-block rendering is verified with pixel oracles (`common/pixel-invariance.ts`, `common/appearance-probe.ts`), not computed styles: the defect is where pixels are painted, and computed styles read back correct.
- **Every new test is verified in both directions**: reintroduce the bug and confirm it fails, restore and confirm it passes. Check the build actually succeeded after a mutation, and that the mutation hits the path under test.
- Do not weaken a test or add waits to hide a real bug; fix the product code. A test must encode the requirement, not the current implementation.
- A test run is only a pass once the summary shows `PASS (n) FAIL (0)`. An exit code of 0 is not enough (a bundle failure can produce one with zero tests run).

## Performance measurement

- Keep Playwright input out of the loop: dispatch events from the page and time there. Its mouse/keyboard calls cost tens to hundreds of ms.
- Time `renderTable` from the page, not `renderFull`/`renderBlock` wall time (bundle load and round trips dominate).
- Check a CPU profile's source: functions without the bundle's URL (`visitNode`) are Playwright's.
- Prove the path ran before trusting a number: assert the selection moved, the handle moved, the note changed. Near zero means suspect.
- Synthetic events must be real ones: `pointerId` 1, key events on the body.
- Each repetition must change the note (flips such as toggles may repeat); show a feature took effect before measuring it.
- One feature at a time on a large table (hundreds of rows), then combined. Small tables hide it.
- Run the old build in a worktree, interleaved, three or more rounds; report median and range. Inside the range, say "cannot tell".
- Never report from a partial run. Convert `Performance.getMetrics` (seconds) once; an all-zero column is a bug.
- Regression tests compare (feature vs plain), they do not time. Verify both directions.
- `test/perf/` is committed; one-off probes go in `tmp/perf/`. `test/` is outside `tsc`: coverage guarantees need `tsconfig.perf.json`, checked by deleting an entry.
- `npm run perf` is a ~7 min screen (one round); confirm a flagged line with `perf:standard`, and run `perf:full` (~1 h) before a release. One round cannot tell slow from busy.
- Deploy only after a successful build (`&&`). Never `pkill -f` a pattern in your own command; kill by PID.

## Refactoring a hot path

- Prove the faster version against the original, cell by cell, on thousands of random tables, asserting the comparison met merges/styles.
- Make the generator sharp (repeated ids, dangling ids, a row called `header`, reversed ranges, equal priorities) and check it by mutation; a surviving mutant is a generator gap or dead code.
- Keep odd old behaviour; changing what a note shows is not a performance fix.
- Build the index once at the start of `renderTable` and pass it down. Never cache on `model`: reducers edit it in place.

## Conventions

- `noUncheckedIndexedAccess` is on: guard indexed access.
- Use `setCssProps({ '--bt-…': value })` for dynamic styling; `style.setProperty/removeProperty` only where no CSS variable fits.
- Cell content is rendered with `MarkdownRenderer.render`; CSS zeroes paragraph margins inside cells.
- Use bare `window.setTimeout` / `requestAnimationFrame`.
- Do not disable `obsidianmd/*` lint rules inline; fix the code. Desktop-only Node/Electron access goes through `src/nodeBridge.ts`, behind `Platform.isDesktop`.
- `minAppVersion` is 1.8.7 (write-back needs `Vault.process`).
- Comments: short, only for a non-obvious why (hidden constraint, subtle invariant). No narration of how a fix was reached, no references to who reported what.

## Working principles

- **Evaluate requests before building them.** Is the need met more simply? Does it fit the ID model, the reducer pattern and the write-back cycle? Is it breaking for existing notes (version bump)? Does it match how Excel/Notion users expect it to behave? Raise concerns before implementing.
- **Fix the pattern, not the instance.** When a bug shows a cross-cutting invariant enforced by convention, enforce it in the shared code path rather than patching each variant.
- **Solve for the package, not the host in front of you.** The goal is a standalone package that any platform can adopt. A problem met while integrating a host (Obsidian, VS Code, a Hexo site, a plain page) is first a question about the package's contract: does the package lack an entry point, a default, a documented variable list or a guard that every host would need? If so, put it in the package once. Only what truly differs per platform stays in the host adapter. A per-host patch (a copied stylesheet, a private regex for finding blocks, a hand-written mount function) is a sign that the package is missing something; say so and name where it belongs, rather than shipping the patch.
- **Refactor when the architecture is in the way.** While fixing a bug or adding a feature, if the structure is unsound and there is a clearer alternative that lowers complexity, improves performance or makes it more robust, do it, unless it has a serious side effect (much more code, clearly slower, or less robust).
- **Derive edge cases fully.** When a feature has a symmetry or invertibility property, derive every case from it instead of defaulting to "drop it", and check against a concrete example from the user.
- **Diagnose with evidence.** After two failed fixes for timing or event-order bugs, stop theorising and add temporary logging; do not stack unverified fixes on unverified fixes.
- **Verify before claiming.** For anything that cannot be exercised in the test harness (real Obsidian behaviour), say so and ask for confirmation. Do not record a fix's outcome in docs until it is confirmed.
- **Docs follow code.** User-visible changes update `README.md` and `README_CN.md` in the same commit, and code block changes also update the skill (see above); new interactions may need the insertable template (`src/templates`) updated; remind about re-recording demo GIFs when an interaction changes substantially.

## Commits

- Messages are high level: what changed and why, not mechanisms or the debugging path. Subject uses `type: summary` (`feat`, `fix`, `refactor`, `build`, `chore`, `docs`, `test`).
- A commit that is of no interest to a user (a comment, a test, tooling) starts its title with `internal:` and is left out of the changelog; the type follows it, as in `internal: test: …`.
- Reference issues in the body: `Fixes #n` only when the commit fully resolves it, otherwise `Refs #n`.
- A feature developed in steps is squashed into one complete, working commit before it is considered done; later fixes are separate commits.
- No `Co-Authored-By` trailer.

## Releasing

Tag-driven; the `Release` workflow builds and publishes on any pushed tag.

The packages are published first (core → render → editor → xlsx), tagged `v<version>` in their repository, and the
plugin moved to that exact version, before a plugin release.

1. Clean tree on `master`, then `npm run verify:ci`.
2. `npm version <x.y.z>`. One command bumps `manifest.json`, `package.json`, `package-lock.json` and `versions.json`, regenerates `src/changelog/generated.ts`, commits `chore: release x.y.z` and creates the tag (no `v` prefix).
3. Check `git log --stat -1`, `git tag --points-at HEAD` and `npm run changelog:check`.
4. Push `master` and the tag together. Do not push without being asked.

The changelog is generated from git tags plus the version in `package.json`, so the committed file equals a rebuild; CI fails if they differ. Never hand-edit it. After rewriting a release commit, re-point its tag (`git tag -f`).

Dependency hygiene: CI uses `npm ci`, which fails if `package.json` and the lockfile disagree. Keep root `esbuild` inside the range vitest's bundled `vite` requires, run `npm run lockfile:normalize` after regenerating the lockfile (it rewrites mirror URLs), and check `grep -c '"extraneous": true' package-lock.json` is 0 after adding dependencies.
