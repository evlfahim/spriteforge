import type { Animation } from './animation.js';
import { totalDuration } from './animation.js';
import type { CollisionBox } from './collision.js';
import { serializeBoxes } from './collision.js';
import type { PackedFrame, PackResult } from './pack.js';

/** A frame's raw RGBA pixel data (width*height*4 bytes) */
export interface FramePixels {
  id: string;
  width: number;
  height: number;
  pixels: Uint8Array;
}

/**
 * Render a packed sprite sheet from raw frame pixels.
 * Returns RGBA buffer of size packed.width * packed.height * 4.
 */
export function renderSheet(frames: FramePixels[], packed: PackResult): Uint8Array {
  const out = new Uint8Array(packed.width * packed.height * 4);
  const byId = new Map(frames.map((f) => [f.id, f]));
  for (const p of packed.frames) {
    const f = byId.get(p.id);
    if (!f) throw new Error(`No pixel data for frame ${p.id}`);
    if (f.width !== p.width || f.height !== p.height)
      throw new Error(`Frame ${p.id} dimensions mismatch (${f.width}x${f.height} vs ${p.width}x${p.height})`);
    if (f.pixels.length !== f.width * f.height * 4)
      throw new Error(`Frame ${p.id} pixel buffer size mismatch`);
    for (let y = 0; y < f.height; y++) {
      const src = y * f.width * 4;
      const dst = ((p.y + y) * packed.width + p.x) * 4;
      out.set(f.pixels.subarray(src, src + f.width * 4), dst);
    }
  }
  return out;
}

/** Quantize RGBA pixels to a palette (max 256 colors). Deterministic. */
export function quantizePalette(
  pixels: Uint8Array,
  maxColors = 256,
): { palette: [number, number, number][]; indices: Uint8Array } {
  if (maxColors < 2 || maxColors > 256) throw new Error('maxColors must be between 2 and 256');
  const count = pixels.length / 4;
  const freq = new Map<number, number>();
  for (let i = 0; i < count; i++) {
    const r = pixels[i * 4]!, g = pixels[i * 4 + 1]!, b = pixels[i * 4 + 2]!;
    // 5-6-5 quantization to bucket similar colors
    const key = ((r >> 3) << 10) | ((g >> 2) << 5) | (b >> 3);
    freq.set(key, (freq.get(key) ?? 0) + 1);
  }
  const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1]);
  const chosen = sorted.slice(0, maxColors);
  // Build palette from the most frequent representative pixel of each bucket
  const palette: [number, number, number][] = [];
  const bucketRep = new Map<number, [number, number, number]>();
  for (let i = 0; i < count; i++) {
    const r = pixels[i * 4]!, g = pixels[i * 4 + 1]!, b = pixels[i * 4 + 2]!;
    const key = ((r >> 3) << 10) | ((g >> 2) << 5) | (b >> 3);
    if (!bucketRep.has(key)) bucketRep.set(key, [r, g, b]);
  }
  for (const [key] of chosen) {
    palette.push(bucketRep.get(key)!);
  }
  const paletteIndex = new Map<number, number>();
  palette.forEach(([r, g, b], idx) => {
    paletteIndex.set(((r >> 3) << 10) | ((g >> 2) << 5) | (b >> 3), idx);
  });
  const indices = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const r = pixels[i * 4]!, g = pixels[i * 4 + 1]!, b = pixels[i * 4 + 2]!;
    const key = ((r >> 3) << 10) | ((g >> 2) << 5) | (b >> 3);
    indices[i] = paletteIndex.get(key) ?? 0;
  }
  return { palette, indices };
}

// ---------- minimal pure-TS PNG encoder (no deps, works in browser + Node) ----------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(buf: Uint8Array): number {
  let a = 1, b = 0;
  for (let i = 0; i < buf.length; i++) {
    a = (a + buf[i]!) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function crcChunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new Uint8Array(type.length); for (let i = 0; i < type.length; i++) typeBytes[i] = type.charCodeAt(i);
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, data.length);
  const crcInput = new Uint8Array(typeBytes.length + data.length);
  crcInput.set(typeBytes, 0);
  crcInput.set(data, typeBytes.length);
  const crc = new Uint8Array(4);
  new DataView(crc.buffer).setUint32(0, crc32(crcInput));
  const out = new Uint8Array(4 + typeBytes.length + data.length + 4);
  out.set(len, 0);
  out.set(typeBytes, 4);
  out.set(data, 4 + typeBytes.length);
  out.set(crc, 4 + typeBytes.length + data.length);
  return out;
}

/** zlib stream using stored (uncompressed) deflate blocks — valid PNG, no deps */
function zlibEncode(data: Uint8Array): Uint8Array {
  const blocks: Uint8Array[] = [];
  let offset = 0;
  do {
    const end = Math.min(offset + 65535, data.length);
    const chunk = data.subarray(offset, end);
    const isFinal = end >= data.length;
    const header = new Uint8Array(5);
    header[0] = isFinal ? 0x01 : 0x00;
    new DataView(header.buffer).setUint16(1, chunk.length, true);
    new DataView(header.buffer).setUint16(3, ~chunk.length & 0xffff, true);
    blocks.push(header, chunk);
    offset = end;
  } while (offset < data.length);
  const raw = new Uint8Array(blocks.reduce((s, b) => s + b.length, 0));
  let pos = 0;
  for (const b of blocks) { raw.set(b, pos); pos += b.length; }
  const out = new Uint8Array(2 + raw.length + 4);
  out[0] = 0x78; out[1] = 0x01;
  out.set(raw, 2);
  new DataView(out.buffer).setUint32(2 + raw.length, adler32(data));
  return out;
}

export interface PngEncodeOptions {
  /** If provided, encode as palette (color type 3) with this palette */
  palette?: [number, number, number][];
  /** Indices into palette (required when palette is provided) */
  indices?: Uint8Array;
}

/** Encode RGBA pixels as a PNG file (pure TS) */
export function encodePng(width: number, height: number, rgba: Uint8Array, opts: PngEncodeOptions = {}): Uint8Array {
  if (width <= 0 || height <= 0) throw new Error('PNG dimensions must be positive');
  const expected = width * height * 4;
  if (rgba.length !== expected) throw new Error(`Expected ${expected} RGBA bytes, got ${rgba.length}`);

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  ihdr[8] = 8; // bit depth
  const isPalette = opts.palette !== undefined;
  ihdr[9] = isPalette ? 3 : 6; // color type
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  let scanlines: Uint8Array;
  let plte: Uint8Array | null = null;
  if (isPalette) {
    if (!opts.indices || opts.indices.length !== width * height)
      throw new Error('indices required (and must match pixel count) when palette is provided');
    plte = new Uint8Array(opts.palette!.length * 3);
    opts.palette!.forEach(([r, g, b], i) => {
      plte![i * 3] = r; plte![i * 3 + 1] = g; plte![i * 3 + 2] = b;
    });
    scanlines = new Uint8Array(height * (1 + width));
    for (let y = 0; y < height; y++) {
      scanlines[y * (1 + width)] = 0;
      scanlines.set(opts.indices.subarray(y * width, (y + 1) * width), y * (1 + width) + 1);
    }
  } else {
    scanlines = new Uint8Array(height * (1 + width * 4));
    for (let y = 0; y < height; y++) {
      scanlines[y * (1 + width * 4)] = 0;
      scanlines.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (1 + width * 4) + 1);
    }
  }

  const idat = zlibEncode(scanlines);
  const parts = [signature, crcChunk('IHDR', ihdr)];
  if (plte) parts.push(crcChunk('PLTE', plte));
  parts.push(crcChunk('IDAT', idat), crcChunk('IEND', new Uint8Array(0)));
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) { out.set(p, pos); pos += p.length; }
  return out;
}

/** JSON config export, PixiJS/Phaser-style */
export interface ExportConfig {
  name: string;
  version: 1;
  sheet: { width: number; height: number; image: string; pixelRatio?: number };
  frames: Record<string, { x: number; y: number; width: number; height: number; boxes: unknown[] }>;
  animations: {
    name: string;
    loop: string;
    duration: number;
    frames: { frame: string; duration: number }[];
    boxes: unknown[];
  }[];
}

export function buildExportConfig(opts: {
  name: string;
  image: string;
  packed: PackResult;
  animations: Animation[];
  boxes: CollisionBox[];
}): ExportConfig {
  const frames: ExportConfig['frames'] = {};
  for (const p of opts.packed.frames) {
    const frameBoxes = opts.boxes.filter((b) => b.scope === 'frame' && b.frameId === p.id);
    frames[p.id] = { x: p.x, y: p.y, width: p.width, height: p.height, boxes: serializeBoxes(frameBoxes) as unknown[] };
  }
  const animations = opts.animations.map((anim) => ({
    name: anim.name,
    loop: anim.loop,
    duration: totalDuration(anim),
    frames: anim.frames.map((f) => ({ frame: f.frameId, duration: f.duration })),
    boxes: serializeBoxes(opts.boxes.filter((b) => b.scope === 'animation')) as unknown[],
  }));
  return {
    name: opts.name,
    version: 1,
    sheet: { width: opts.packed.width, height: opts.packed.height, image: opts.image },
    frames,
    animations,
  };
}

export type { PackedFrame };

// ---------- pixel-ratio export & optimization toggles ----------

export type PixelRatio = 1 | 2 | 3;

/** Nearest-neighbor upscale of an RGBA buffer by an integer ratio. */
export function upscalePixels(pixels: Uint8Array, width: number, height: number, ratio: number): { width: number; height: number; pixels: Uint8Array } {
  if (!Number.isInteger(ratio) || ratio < 1) throw new Error('ratio must be a positive integer');
  if (pixels.length !== width * height * 4) throw new Error('pixel buffer size mismatch');
  if (ratio === 1) return { width, height, pixels: new Uint8Array(pixels) };
  const outW = width * ratio, outH = height * ratio;
  const out = new Uint8Array(outW * outH * 4);
  for (let y = 0; y < outH; y++) {
    const sy = Math.floor(y / ratio);
    for (let x = 0; x < outW; x++) {
      const sx = Math.floor(x / ratio);
      const src = (sy * width + sx) * 4;
      const dst = (y * outW + x) * 4;
      out[dst] = pixels[src]!; out[dst + 1] = pixels[src + 1]!; out[dst + 2] = pixels[src + 2]!; out[dst + 3] = pixels[src + 3]!;
    }
  }
  return { width: outW, height: outH, pixels: out };
}

export interface ExportOptions {
  /** Pixel ratio for the exported PNG (1, 2 or 3). Default 1. */
  pixelRatio?: PixelRatio;
  /** Quantize to a palette (color type 3). Default false. */
  palette?: boolean;
  /** Max palette colors when palette is enabled. Default 256. */
  maxColors?: number;
}

/** Render a packed sheet at the requested pixel ratio. */
export function renderSheetScaled(frames: FramePixels[], packed: PackResult, ratio: PixelRatio = 1): { width: number; height: number; pixels: Uint8Array } {
  const base = renderSheet(frames, packed);
  if (ratio === 1) return { width: packed.width, height: packed.height, pixels: base };
  return upscalePixels(base, packed.width, packed.height, ratio);
}

export interface BuiltExport {
  png: Uint8Array;
  config: ExportConfig;
  width: number;
  height: number;
  pixelRatio: PixelRatio;
  palette: boolean;
}

/**
 * Full export pipeline: render sheet at pixel ratio, optionally quantize to palette,
 * encode PNG, and build the JSON config (sheet dims in actual PNG pixels).
 */
export function buildExport(opts: {
  name: string;
  image: string;
  frames: FramePixels[];
  packed: PackResult;
  animations: Animation[];
  boxes: CollisionBox[];
  pixelRatio?: PixelRatio;
  palette?: boolean;
  maxColors?: number;
}): BuiltExport {
  const ratio = opts.pixelRatio ?? 1;
  if (ratio !== 1 && ratio !== 2 && ratio !== 3) throw new Error('pixelRatio must be 1, 2 or 3');
  const sheet = renderSheetScaled(opts.frames, opts.packed, ratio);
  let png: Uint8Array;
  if (opts.palette) {
    const { palette, indices } = quantizePalette(sheet.pixels, opts.maxColors ?? 256);
    png = encodePng(sheet.width, sheet.height, sheet.pixels, { palette, indices });
  } else {
    png = encodePng(sheet.width, sheet.height, sheet.pixels);
  }
  const scaledPacked: PackResult = {
    width: sheet.width,
    height: sheet.height,
    frames: opts.packed.frames.map((f) => ({ ...f, x: f.x * ratio, y: f.y * ratio, width: f.width * ratio, height: f.height * ratio })),
  };
  const scaledBoxes = opts.boxes.map((b) => {
    if (b.shape === 'rect') {
      return { ...b, x: (b.x ?? 0) * ratio, y: (b.y ?? 0) * ratio, width: (b.width ?? 0) * ratio, height: (b.height ?? 0) * ratio };
    }
    return { ...b, points: (b.points ?? []).map((pt) => ({ x: pt.x * ratio, y: pt.y * ratio })) };
  });
  const config = buildExportConfig({ name: opts.name, image: opts.image, packed: scaledPacked, animations: opts.animations, boxes: scaledBoxes });
  config.sheet.pixelRatio = ratio;
  return { png, config, width: sheet.width, height: sheet.height, pixelRatio: ratio, palette: !!opts.palette };
}
