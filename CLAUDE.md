# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this project is

Jopdoc is a Joplin plugin that adds DocX export via Pandoc. It uses the Joplin plugin interop API to register an export module, then invokes `pandoc` as a subprocess to convert each note's Markdown to `.docx`.

Two external tools must be on `PATH`:

- **Pandoc** — required for all exports
- **mmdc** (`npm install -g @mermaid-js/mermaid-cli`) — required to render Mermaid diagrams; if absent, diagrams fall back to plain code blocks silently

## Commands

```bash
npm ci                  # install exact locked dependencies
npm run dist            # compile TypeScript, copy assets, package as .jpl
npm run updateVersion   # bump version in both package.json and manifest.json
```

No linter or test runner is configured. `npm run dist` must pass before any change is considered complete. Manual testing requires loading the `.jpl` in Joplin and triggering a DocX export.

## Architecture

All plugin logic lives in [src/index.ts](src/index.ts). The export lifecycle is driven by four Joplin callbacks:

1. **`onInit`** — creates the destination directory and a temporary working directory under `os.tmpdir()`.
2. **`onProcessItem`** — item type `1` = note (queued as `PendingNote`); item type `2` = notebook (currently a no-op beyond logging).
3. **`onProcessResource`** — copies each attached resource (images, etc.) into `tempDir` and records `resourceId → filename` in a `Map`.
4. **`onClose`** — calls `convertNote()` for every queued note, then removes `tempDir`.

**Image resolution** happens in `resolveImages()` before Pandoc runs. Joplin stores image references as `:/resourceId` in Markdown; these are rewritten to plain filenames (already copied to `tempDir`) so Pandoc can locate them via `--resource-path`.

**Pandoc invocation** uses `child_process.spawn` with `-f gfm -t docx --lua-filter <installDir>/mermaid-filter.lua --resource-path <tempDir>`. The filter path comes from `joplin.plugins.installationDir()` (not `__dirname`, which resolves inside Joplin's asar bundle). Output file names come from `safeTitle()`, which strips characters illegal on Windows/macOS file systems.

**Mermaid rendering** is handled by [src/mermaid-filter.lua](src/mermaid-filter.lua), a Pandoc Lua filter. It finds `mermaid` code blocks, writes each to a `.mmd` temp file in `tempDir`, calls `mmdc` via `cmd /c` on Windows (npm installs `mmdc` as a `.cmd` script, not a native binary), and replaces the block with a PNG image reference. Leading/trailing whitespace is stripped from the diagram source so that Mermaid front-matter (`---`) always starts on line 1. On any failure the block is left as-is.

## Key files

- [src/index.ts](src/index.ts) — entire plugin implementation
- [src/mermaid-filter.lua](src/mermaid-filter.lua) — Pandoc Lua filter that renders Mermaid diagrams to PNG via mmdc
- [src/manifest.json](src/manifest.json) — plugin metadata; version must stay in sync with `package.json` (use `npm run updateVersion`)
- [api/](api/) — Joplin API type declarations, auto-generated; do not hand-edit
- [webpack.config.js](webpack.config.js) — three-phase build: `buildMain` → `buildExtraScripts` → `createArchive`
- [plugin.config.json](plugin.config.json) — optional extra scripts list; currently empty

## Coding conventions

- TypeScript targeting ES2015/CommonJS (see [tsconfig.json](tsconfig.json))
- Tabs for indentation, semicolons, single quotes
- `camelCase` for functions/variables, `PascalCase` for types
- Use `path.join` / `path.resolve` — never manual string concatenation for paths
- All Joplin lifecycle callbacks are `async`; await all file-system operations

## Known limitations

These are accepted tradeoffs, not open bugs to fix opportunistically:

- **Duplicate title collision** — `safeTitle()` does not dedup. Two notes that normalize to the same title (e.g. across different notebooks) produce the same output path and the later export silently overwrites the earlier one.
- **Flat output, no notebook folders** — `onProcessItem` for `itemType === 2` (notebooks) only logs; it does not create a subdirectory. All notes land in one flat destination directory regardless of notebook structure.
- **No custom reference doc** — Pandoc's `--reference-doc` (for custom Word styles/template) is not exposed as an option.

## Build artifacts (never commit)

`dist/`, `publish/`, and the root-level `.jpl` file are generated outputs.
