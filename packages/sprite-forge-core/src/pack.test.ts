import { describe, it, expect } from 'vitest';
import { shelfPack, skylinePack } from './pack.js';

const frames = [
  { id: 'a', width: 10, height: 10 },
  { id: 'b', width: 20, height: 10 },
  { id: 'c', width: 10, height: 20 },
];

function checkNoOverlap(packed: { x: number; y: number; width: number; height: number }[]) {
  for (let i = 0; i < packed.length; i++) {
    for (let j = i + 1; j < packed.length; j++) {
      const a = packed[i], b = packed[j];
      const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      expect(overlap).toBe(false);
    }
  }
}

describe('shelfPack', () => {
  it('packs all frames without overlap', () => {
    const r = shelfPack(frames, { maxWidth: 40 });
    expect(r.frames).toHaveLength(3);
    checkNoOverlap(r.frames);
    for (const f of r.frames) {
      expect(f.x + f.width).toBeLessThanOrEqual(r.width);
      expect(f.y + f.height).toBeLessThanOrEqual(r.height);
    }
  });
  it('handles empty input', () => {
    const r = shelfPack([]);
    expect(r.frames).toEqual([]);
    expect(r.width).toBe(0);
    expect(r.height).toBe(0);
  });
});

describe('skylinePack', () => {
  it('packs all frames without overlap', () => {
    const r = skylinePack(frames, { maxWidth: 40 });
    expect(r.frames).toHaveLength(3);
    checkNoOverlap(r.frames);
    for (const f of r.frames) {
      expect(f.x + f.width).toBeLessThanOrEqual(r.width);
      expect(f.y + f.height).toBeLessThanOrEqual(r.height);
    }
  });
  it('throws when a frame exceeds maxWidth', () => {
    expect(() => skylinePack([{ id: 'big', width: 100, height: 10 }], { maxWidth: 50 })).toThrow();
  });
  it('handles empty input', () => {
    const r = skylinePack([]);
    expect(r.frames).toEqual([]);
  });
});
