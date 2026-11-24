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

export { createAnimation, addFrame, removeFrame, moveFrame, setFrameDuration, setLoopMode, totalDuration, sampleAnimation } from './animation';
export type { Animation, AnimationFrame, LoopMode, PlaybackSample } from './animation';

export { trimFrame } from './trim';
export type { TrimResult } from './trim';
export { shelfPack, skylinePack } from './pack';
export type { PackInput, PackedFrame, PackResult, PackOptions } from './pack';
