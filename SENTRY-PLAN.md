# SpriteForge

> A browser-based sprite sheet generator and animation sequencer that turns raw frames into optimized PNGs plus JSON configs with visual collision box editing, bridging heavy game engines and manual asset prep.

Task: SpriteForge: Browser-based sprite sheet generator and animation sequencer for web games that exports optimized PNGs and JSON configs with visual collision box editing, filling the gap between heavy engines and manual asset prep. #web #game _(idea from Jarvis)_

## Why it is better than what exists

- Stitches: modern, no jQuery/Bootstrap legacy stack, adds animation sequencing and collision editing instead of static sheets
- node-spritesheet: runs fully in the browser with no ImageMagick dependency, exports game-ready JSON configs
- Photoshop-frame-based generators: no Photoshop required, works with drag-and-drop frame import
- Unity runtime sprite sheet tools: engine-agnostic export for any web game

## Features

- Drag-and-drop frame import (PNG/WebP) with auto-slicing and trimming
- Animation timeline sequencer: add frames, set per-frame durations, loop/ping-pong modes
- Visual collision box editor: draw/resize/rotate rectangles and polygons per frame or per animation
- Packed sprite sheet export (shelf/skyline packing) with JSON frame metadata (x,y,w,h,duration,collision boxes)
- PNG optimization (palette/quantization toggle) and pixel-ratio (1x/2x/3x) export
- Live preview canvas with playback, grid overlay, and zoom
- JSON config export compatible with PixiJS/Phaser-style loaders
- Undo/redo and project save/load (JSON)
- CLI mode for batch builds from a project file

## Stack

TypeScript + Vite + vanilla TypeScript frontend (Canvas 2D), with a framework-agnostic core package (sprite-forge-core) and Node CLI; no paid services, no ImageMagick

## Becoming a plugin

Keep all logic (packing, animation sequencing, collision editing math, PNG/JSON export) in the framework-agnostic sprite-forge-core package with pure functions and no DOM dependencies; the web UI and CLI are thin shells over it. To ship as a plugin, wrap core in a small adapter (e.g., a VS Code/Figma-style extension or a game-engine asset plugin) that calls core's pack/export API and renders via the host's canvas or DOM.

## Steps

- [x] 1. Scaffold pnpm workspace with sprite-forge-core (pure TS), sprite-forge-web (Vite+TS), sprite-forge-cli (Node), and vitest; add lint/format config
- [x] 2. Write core tests for frame trimming and shelf/skyline packing; implement packer with unit tests
- [x] 3. Implement animation sequencer model (frames, durations, loop modes) in core with tests
- [x] 4. Implement collision box model (rect/polygon, per-frame or per-animation) with hit-test/serialization tests
- [x] 5. Build web UI: frame import (drag-drop), frame list, and live preview canvas with playback
- [x] 6. Build animation timeline UI: reorder, set durations, loop mode, preview
- [x] 7. Build visual collision box editor on canvas: draw/resize/rotate, per-frame editing, JSON serialization
- [x] 8. Implement PNG export (canvas render + optional palette quantization) and JSON config export in core with snapshot tests
- [x] 9. Add pixel-ratio export (1x/2x/3x) and sheet optimization toggles with tests
- [x] 10. Add undo/redo and project save/load (JSON) in web UI
- [x] 11. Add CLI: sprite-forge build <project.json> producing PNG + JSON, with integration test
- [x] 12. Add live preview grid/zoom and collision overlay rendering
- [x] 13. Polish UI (dark theme, toolbar, status bar) and add keyboard shortcuts
- [x] 14. Write README: how to run web app and CLI, how to use core as a plugin, and how to package the plugin adapter
