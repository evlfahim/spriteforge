# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-11-25

Initial release.

### Added

- **sprite-forge-core** — framework-agnostic, DOM-free pure-TypeScript package:
  - Frame trimming (non-transparent bounding box crop)
  - Shelf and skyline sprite sheet packing
  - Animation sequencer model (frames, per-frame durations, loop / ping-pong / once modes)
  - Collision box model (rectangles and polygons, per-frame or per-animation scope, hit-testing, serialization)
  - PNG export (canvas render, optional palette quantization, 1x/2x/3x pixel ratios)
  - PixiJS/Phaser-style JSON config export
  - One-shot `buildExport` pipeline
- **sprite-forge-web** — Vite + TypeScript web UI:
  - Drag-and-drop frame import (PNG/WebP) with auto-trim
  - Animation timeline editor (reorder, durations, loop mode)
  - Visual collision box editor (draw/resize/rotate, per-frame editing)
  - Live preview canvas with playback, grid overlay, zoom, collision overlay
  - Undo/redo and project save/load (`.spriteforge.json`)
  - Keyboard shortcuts and dark-themed UI
- **sprite-forge-cli** — Node CLI (`sprite-forge build <project.json>`) producing PNG + JSON from a project file
