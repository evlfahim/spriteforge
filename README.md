# SpriteForge

Browser-based sprite sheet generator and animation sequencer.

## Workspace

- `packages/sprite-forge-core` — framework-agnostic pure-TS core (packing, animation, collision, export)
- `packages/sprite-forge-web` — Vite + TypeScript web UI
- `packages/sprite-forge-cli` — Node CLI (`sprite-forge`)

## Commands

- `pnpm install` — install dependencies
- `pnpm build` — build all packages
- `pnpm test` — run vitest suites
- `pnpm lint` / `pnpm format:check` — lint and format checks
- `pnpm --filter sprite-forge-web dev` — run the web app
- `pnpm --filter sprite-forge-cli build && node packages/sprite-forge-cli/dist/cli.js --version` — run the CLI

## CLI

`sprite-forge build <project.json> [--out <dir>] [--name <name>]` reads a project file and writes a PNG sprite sheet plus a PixiJS/Phaser-style JSON config.

Project file format:

```json
{
  "name": "my-sheet",
  "frames": [{ "id": "idle", "file": "frames/idle.png" }],
  "animation": {
    "name": "Main",
    "loop": "loop",
    "frames": [{ "frameId": "idle", "duration": 100 }]
  },
  "boxes": [
    { "id": "box-1", "shape": "rect", "scope": "frame", "frameId": "idle", "x": 1, "y": 1, "width": 4, "height": 4 }
  ],
  "options": {
    "pixelRatio": 2,
    "palette": false,
    "maxColors": 256,
    "maxWidth": 1024,
    "padding": 2,
    "pack": "shelf",
    "trim": false,
    "outDir": "dist",
    "image": "my-sheet.png"
  }
}
```

- `frames[].file` is resolved relative to the project file.
- `animation.frames` is optional; when omitted, all frames are sequenced in order at 100ms each.
- `options.pack` is `shelf` (default) or `skyline`.
- `options.trim` crops each frame to its non-transparent bounding box before packing.
- `options.pixelRatio` is 1, 2 or 3 (default 1). `options.palette` encodes a palette PNG.
- Outputs are `<outDir>/<image>` (default `<name>.png`) and `<outDir>/<name>.json`.

Example:

```sh
pnpm --filter sprite-forge-cli build
node packages/sprite-forge-cli/dist/cli.js build examples/project.json
```
