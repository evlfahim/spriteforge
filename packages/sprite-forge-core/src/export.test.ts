import { describe, it, expect } from 'vitest';
import { renderSheet, quantizePalette, encodePng, buildExportConfig } from './export.js';
import { shelfPack } from './pack.js';
import { createAnimation, addFrame } from './animation.js';
import { createRectBox, createPolygonBox } from './collision.js';

function makePixels(w: number, h: number, fill: [number, number, number, number]) {
  const pixels = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) pixels.set(fill, i * 4);
  return pixels;
}

describe('renderSheet', () => {
  it('places frames at packed positions', () => {
    const frames = [
      { id: 'a', width: 2, height: 1, pixels: makePixels(2, 1, [255, 0, 0, 255]) },
      { id: 'b', width: 1, height: 1, pixels: makePixels(1, 1, [0, 0, 255, 255]) },
    ];
    const packed = shelfPack([{ id: 'a', width: 2, height: 1 }, { id: 'b', width: 1, height: 1 }]);
    const out = renderSheet(frames, packed);
    expect(out.length).toBe(packed.width * packed.height * 4);
    const a = packed.frames.find((f) => f.id === 'a')!;
    const b = packed.frames.find((f) => f.id === 'b')!;
    const aIdx = (a.y * packed.width + a.x) * 4;
    const bIdx = (b.y * packed.width + b.x) * 4;
    expect([out[aIdx], out[aIdx + 1], out[aIdx + 2]]).toEqual([255, 0, 0]);
    expect([out[bIdx], out[bIdx + 1], out[bIdx + 2]]).toEqual([0, 0, 255]);
  });

  it('throws on missing pixel data', () => {
    const packed = shelfPack([{ id: 'a', width: 1, height: 1 }]);
    expect(() => renderSheet([], packed)).toThrow();
  });
});

describe('quantizePalette', () => {
  it('reduces colors and returns indices', () => {
    const pixels = new Uint8Array([255, 0, 0, 255, 254, 1, 1, 255, 0, 0, 255, 255]);
    const { palette, indices } = quantizePalette(pixels, 4);
    expect(palette.length).toBeGreaterThan(0);
    expect(palette.length).toBeLessThanOrEqual(4);
    expect(indices.length).toBe(3);
    // red-ish pixels should map to same palette entry
    expect(indices[0]).toBe(indices[1]);
    expect(indices[2]).not.toBe(indices[0]);
  });

  it('rejects invalid maxColors', () => {
    expect(() => quantizePalette(new Uint8Array(4), 1)).toThrow();
  });
});

describe('encodePng', () => {
  it('produces a valid PNG signature and chunks', () => {
    const rgba = makePixels(2, 2, [10, 20, 30, 255]);
    const png = encodePng(2, 2, rgba);
    expect([...png.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    // IHDR chunk present
    const text = new TextDecoder().decode(png);
    expect(text).toContain('IHDR');
    expect(text).toContain('IDAT');
    expect(text).toContain('IEND');
  });

  it('encodes palette PNG with PLTE chunk', () => {
    const rgba = makePixels(2, 2, [255, 0, 0, 255]);
    const { palette, indices } = quantizePalette(rgba, 4);
    const png = encodePng(2, 2, rgba, { palette, indices });
    const text = new TextDecoder().decode(png);
    expect(text).toContain('PLTE');
  });

  it('rejects mismatched buffer size', () => {
    expect(() => encodePng(2, 2, new Uint8Array(4))).toThrow();
  });
});

describe('buildExportConfig', () => {
  it('builds PixiJS/Phaser-style config with snapshot', () => {
    const packed = shelfPack([
      { id: 'f1', width: 4, height: 4 },
      { id: 'f2', width: 4, height: 4 },
    ]);
    let anim = createAnimation('walk', 'walk', 'loop');
    anim = addFrame(anim, 'f1', 120);
    anim = addFrame(anim, 'f2', 80);
    const boxes = [
      createRectBox('b1', 0, 0, 4, 4, 'frame', 'f1'),
      createPolygonBox('b2', [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }], 'animation'),
    ];
    const config = buildExportConfig({ name: 'hero', image: 'hero.png', packed, animations: [anim], boxes });
    expect(config).toMatchSnapshot();
  });

  it('includes per-frame boxes and animation-scoped boxes', () => {
    const packed = shelfPack([{ id: 'f1', width: 2, height: 2 }]);
    let anim = createAnimation('a', 'a');
    anim = addFrame(anim, 'f1', 100);
    const boxes = [
      createRectBox('b1', 0, 0, 2, 2, 'frame', 'f1'),
      createRectBox('b2', 0, 0, 1, 1, 'animation'),
    ];
    const config = buildExportConfig({ name: 'x', image: 'x.png', packed, animations: [anim], boxes });
    expect(config.frames.f1!.boxes).toHaveLength(1);
    expect(config.animations[0]!.boxes).toHaveLength(1);
    expect(config.animations[0]!.duration).toBe(100);
  });
});

describe('pixel-ratio export', () => {
  it('upscales pixels nearest-neighbor', async () => {
    const { upscalePixels } = await import('./export.js');
    const pixels = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 0, 255]);
    const out = upscalePixels(pixels, 2, 2, 2);
    expect(out.width).toBe(4); expect(out.height).toBe(4);
    expect(out.pixels[0]).toBe(255); // top-left red
    expect(out.pixels[(1 * 4 + 1) * 4]).toBe(255); // second pixel of row 0 is red too (nearest)
    expect(out.pixels[(3 * 4 + 3) * 4 + 2]).toBe(0); // bottom-right yellow
  });

  it('buildExport produces scaled PNG and config', async () => {
    const { buildExport } = await import('./export.js');
    const frames = [{ id: 'a', width: 2, height: 2, pixels: makePixels(2, 2, [10, 20, 30, 255]) }];
    const packed = shelfPack([{ id: 'a', width: 2, height: 2 }]);
    const anim = addFrame(createAnimation('a', 'a'), 'a', 100);
    const boxes = [createRectBox('b1', 0, 0, 2, 2, 'frame', 'a')];
    const res = buildExport({ name: 'x', image: 'x.png', frames, packed, animations: [anim], boxes, pixelRatio: 2 });
    expect(res.width).toBe(4); expect(res.height).toBe(4);
    expect(res.config.sheet.pixelRatio).toBe(2);
    expect(res.config.frames.a!.width).toBe(4);
    expect(res.config.frames.a!.boxes[0]).toMatchObject({ width: 4, height: 4 });
    expect(res.png.length).toBeGreaterThan(8);
  });

  it('buildExport with palette produces PLTE PNG', async () => {
    const { buildExport } = await import('./export.js');
    const frames = [{ id: 'a', width: 2, height: 2, pixels: makePixels(2, 2, [200, 100, 50, 255]) }];
    const packed = shelfPack([{ id: 'a', width: 2, height: 2 }]);
    const res = buildExport({ name: 'x', image: 'x.png', frames, packed, animations: [], boxes: [], palette: true });
    const text = new TextDecoder().decode(res.png);
    expect(text).toContain('PLTE');
    expect(res.palette).toBe(true);
  });

  it('rejects invalid pixel ratio', async () => {
    const { buildExport } = await import('./export.js');
    const frames = [{ id: 'a', width: 1, height: 1, pixels: makePixels(1, 1, [0, 0, 0, 255]) }];
    const packed = shelfPack([{ id: 'a', width: 1, height: 1 }]);
    expect(() => buildExport({ name: 'x', image: 'x.png', frames, packed, animations: [], boxes: [], pixelRatio: 4 as never })).toThrow();
  });
});
