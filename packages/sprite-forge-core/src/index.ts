export const CORE_VERSION = '0.1.0';

export interface SpriteFrame {
  id: string;
  name: string;
  width: number;
  height: number;
}

export function createFrame(id: string, name: string, width: number, height: number): SpriteFrame {
  if (width <= 0 || height <= 0) throw new Error('Frame dimensions must be positive');
  return { id, name, width, height };
}

export { createAnimation, addFrame, removeFrame, moveFrame, setFrameDuration, setLoopMode, totalDuration, sampleAnimation } from './animation.js';
export type { Animation, AnimationFrame, LoopMode, PlaybackSample } from './animation.js';

export { createRectBox, createPolygonBox, boxVertices, hitTest, serializeBoxes, deserializeBoxes, boxesForFrame } from './collision.js';
export type { CollisionBox, CollisionShape, CollisionScope, Point } from './collision.js';

export { trimFrame } from './trim.js';
export type { TrimResult } from './trim.js';
export { shelfPack, skylinePack } from './pack.js';
export type { PackInput, PackedFrame, PackResult, PackOptions } from './pack.js';

export { renderSheet, quantizePalette, encodePng, buildExportConfig, upscalePixels, renderSheetScaled, buildExport } from './export.js';
export type { FramePixels, PngEncodeOptions, ExportConfig, PixelRatio, ExportOptions, BuiltExport } from './export.js';
