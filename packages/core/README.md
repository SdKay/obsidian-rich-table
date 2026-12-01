# @rich-table/core

Read, edit and write [Rich Table](https://github.com/SdKay/obsidian-rich-table) blocks without Obsidian. It is the plugin's own parser, serializer and editing operations, built from the same source, with no dependencies.

> Not published yet. The name is a placeholder and `"private": true` keeps it from being published by mistake.

## Use

```ts
import '@rich-table/core/yaml'           // installs a YAML reader, see below
import { parse, applyOp, serialize } from '@rich-table/core'

const doc = parse(blockText)             // the text between the fences
applyOp(doc, { type: 'insert-row', afterRowId: null, count: 2 })
const next = serialize(doc)              // the text to put back between the fences
```

- `parse` throws, rather than guess, when the block is empty, is not a table this version reads, or was written by a newer version.
- `applyOp` changes `doc` in place. An unknown operation, or an id the table does not have, throws before anything is changed. A multi-sheet block takes `sheetId` to name a sheet other than the active one.
- `findBlocks(note)` finds the `rich-table` blocks of a note. `editBlock(note, ops, index = 0)` applies one operation, or a list of them, to a block of the note and returns the whole note with only that block rewritten, the fence's indent kept.
- `readBlock(text)` tells what a block is without throwing: a table, empty, too new, or unreadable.

## The YAML reader

The package carries no YAML library. Importing `@rich-table/core/yaml` installs [`yaml`](https://www.npmjs.com/package/yaml) (install it yourself; it is an optional peer dependency). To use another library, call `setYamlAdapter({ parse, stringify })` yourself.

Whatever reads the YAML must leave a date such as `2026-07-17` as text. A reader that turns it into a timestamp (YAML 1.1 mode of `yaml`, or `js-yaml`'s default) makes the first save rewrite every date cell.

Without an adapter installed, `parse` and `serialize` throw `No YAML adapter installed`.

## Formats

ESM and CommonJS, with types. Declarations resolve under `NodeNext`.

One process that loads the package both ways, with `import` and with `require`, gets two separate copies, and an adapter installed in one is not seen by the other.

## Build and test

```
node packages/core/build.mjs      # builds packages/core/dist
npm run test:package              # builds, packs, installs into an empty project and uses it
```
