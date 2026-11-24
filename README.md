# SpriteForge

Browser-based sprite sheet generator and animation sequencer that turns raw frames into optimized PNGs plus JSON configs — with visual collision box editing — for web games.

![SpriteForge desktop](docs/screenshots/desktop.png)

![SpriteForge mobile](docs/screenshots/mobile.png)

## Why SpriteForge

| Tool                             | Limitation                                                                    | SpriteForge                                                             |
| -------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Stitches                         | Modern, but static sheets only — no animation sequencing or collision editing | Timeline sequencer + collision box editor built in                      |
| node-spritesheet                 | Requires ImageMagick / native deps                                            | Runs fully in the browser (and in Node via CLI), no native dependencies |
| Photoshop frame-based generators | Requires Photoshop                                                            | Drag-and-drop import, auto-trim, no Photoshop needed                    |
| Unity runtime sprite sheet tools | Engine-specific                                                               | Engine-agnostic export (PixiJS/Phaser-style JSON) for any web game      |

## Features

- Drag-and-drop frame import (PNG/WebP) with auto-slicing and trimming
- Animation timeline sequencer: reorder frames, per-frame durations, loop/ping-pong/once modes
- Visual collision box editor: rectangles and polygons, per-frame or per-animation, with resize/rotate handles
- Packed sprite sheet export (shelf/skyline packing) with JSON frame metadata (x, y, w, h, duration, collision boxes)
- PNG optimization (palette quantization toggle) and pixel-ratio export (1x/2x/3x)
- Live preview canvas with playback, grid overlay, zoom, and collision overlay
- PixiJS/Phaser-style JSON config export
- Undo/redo and project save/load (`.spriteforge.json`)
- CLI mode for batch builds from a project file

## Install and run

Requires Node.js >= 20 and pnpm 9.

```sh
pnpm install
pnpm build
```

**Web app:**

```sh
pnpm --filter sprite-forge-web dev
```

Open the printed local URL. Features: drag-and-drop import, animation timeline, collision editor, live preview with grid/zoom, PNG + JSON export, undo/redo, project save/load.

Keyboard shortcuts: `Space` play/pause, `1`/`2`/`3` select/rect/polygon tools, `G` grid, `C` collisions, `F` fit zoom, `←`/`→` step frame, `Delete` remove selected box, `Escape` cancel/deselect, `Ctrl+Z`/`Ctrl+Shift+Z`/`Ctrl+Y` undo/redo, `Ctrl+S` save.

**CLI:**

```sh
pnpm --filter sprite-forge-cli build
node packages/sprite-forge-cli/dist/cli.js build examples/project.json
```

`sprite-forge build <project.json> [--out <dir>] [--name <name>]` reads a project file and writes a PNG sprite sheet plus a JSON config. See the [CLI section](#cli) below for the project format.

## Tests

```sh
pnpm test        # vitest suites (core + CLI)
pnpm lint        # eslint
pnpm typecheck   # tsc across packages
```

## CLI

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
    {
      "id": "box-1",
      "shape": "rect",
      "scope": "frame",
      "frameId": "idle",
      "x": 1,
      "y": 1,
      "width": 4,
      "height": 4
    }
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

## Using sprite-forge-core as a plugin

`sprite-forge-core` is a framework-agnostic, DOM-free pure-TypeScript package with no runtime dependencies. It works in the browser, Node, or any host that can run ESM.

```sh
npm install sprite-forge-core   # or: pnpm add sprite-forge-core
```

Typical pipeline (all pure functions):

```ts
import {
  createFrame,
  trimFrame,
  shelfPack,
  skylinePack,
  createAnimation,
  addFrame,
  setFrameDuration,
  setLoopMode,
  createRectBox,
  serializeBoxes,
  renderSheet,
  quantizePalette,
  encodePng,
  buildExportConfig,
  buildExport,
} from 'sprite-forge-core';
```

1. **Trim** raw frame pixels with `trimFrame(pixels, width, height)` → cropped pixels + offset.
2. **Pack** with `shelfPack(frames, options)` or `skylinePack(frames, options)` → `{ width, height, frames: [{ id, x, y, width, height }] }`.
3. **Sequence** with `createAnimation` / `addFrame` / `setFrameDuration` / `setLoopMode` (`loop` | `pingpong` | `once`).
4. **Define collision boxes** with `createRectBox` / `createPolygonBox` (scope `frame` or `animation`); `hitTest` for runtime queries; `serializeBoxes` for JSON.
5. **Export**: `renderSheet(frames, packed)` → `encodePng(rgba, w, h, { palette, maxColors })` → PNG bytes; `buildExportConfig(...)` → PixiJS/Phaser-style JSON; or one-shot `buildExport({ name, image, frames, packed, animations, boxes, pixelRatio, palette, maxColors })` → `{ png, config, width, height, pixelRatio, palette }`.

The core never touches the DOM, so the same code runs in a web app, a Node CLI, or a plugin host.

### Packaging the plugin adapter

To ship SpriteForge as a plugin (e.g. a VS Code / Figma-style extension or a game-engine asset plugin), wrap the core in a thin adapter:

1. Create a new package (e.g. `sprite-forge-plugin`) with `sprite-forge-core` as a dependency (`workspace:*` in this repo, or the published version).
2. Implement the host-specific shell:
   - **Host API**: register commands ("Build sheet", "Export JSON") and a panel/view.
   - **Canvas bridge**: the host renders pixels (e.g. via a `<canvas>` in VS Code webviews or a Figma plugin canvas); pass raw RGBA buffers to core and draw the returned sheet back.
   - **Project I/O**: reuse the `.spriteforge.json` project format (frames as data URLs + animation + boxes + options).
3. Keep all logic in core — the adapter only does host I/O (file dialogs, canvas blitting, UI). Never reimplement packing/animation/collision math in the adapter.
4. Build and package:
   - `pnpm --filter sprite-forge-plugin build` (tsc)
   - `npm pack` (or the host's packaging tool, e.g. `vsce package` for VS Code) to produce the installable artifact.
5. Validate by installing the packaged artifact into a fresh host and running a build end-to-end.

Example adapter skeleton:

```ts
import { buildExport, shelfPack } from 'sprite-forge-core';

export function buildSheet(frames, animations, boxes, options) {
  const packed = shelfPack(
    frames.map((f) => ({ id: f.id, width: f.width, height: f.height })),
    { padding: options.padding },
  );
  const result = buildExport({
    name: options.name,
    image: options.image,
    frames,
    packed,
    animations,
    boxes,
    pixelRatio: options.pixelRatio,
    palette: options.palette,
    maxColors: options.maxColors,
  });
  // host: write result.png to disk / show result.config in the panel
  return result;
}
```

## Project layout

- `packages/sprite-forge-core` — pure TS core (packing, animation, collision, export)
- `packages/sprite-forge-web` — Vite + TypeScript web UI
- `packages/sprite-forge-cli` — Node CLI (`sprite-forge`)
- `examples/` — sample project + frames for the CLI
