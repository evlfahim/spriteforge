import { describe, it, expect } from 'vitest';
import { trimFrame } from './trim.js';

function makePixels(w: number, h: number, rects: { x: number; y: number; w: number; h: number }[]) {
  const px = new Uint8Array(w * h * 4);
  for (const r of rects) {
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++)
        px[(y * w + x) * 4 + 3] = 255;
  }
  return px;
}

describe('trimFrame', () => {
  it('finds bounding box of opaque pixels', () => {
    const px = makePixels(10, 10, [{ x: 2, y: 3, w: 4, h: 2 }]);
    expect(trimFrame(px, 10, 10)).toEqual({ x: 2, y: 3, width: 4, height: 2 });
  });
  it('returns null for fully transparent image', () => {
    expect(trimFrame(new Uint8Array(4 * 4 * 4), 4, 4)).toBeNull();
  });
  it('respects alpha threshold', () => {
    const px = new Uint8Array(2 * 2 * 4);
    px[3] = 5; // alpha 5
    expect(trimFrame(px, 2, 2, 10)).toBeNull();
    expect(trimFrame(px, 2, 2, 1)).toEqual({ x: 0, y: 0, width: 1, height: 1 });
  });
  it('throws on undersized buffer', () => {
    expect(() => trimFrame(new Uint8Array(4), 2, 2)).toThrow();
  });
});
