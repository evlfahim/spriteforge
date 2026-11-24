import { inflateSync } from 'node:zlib';

export interface DecodedPng {
  width: number;
  height: number;
  pixels: Uint8Array; // RGBA
}

function readU32(buf: Uint8Array, off: number): number {
  return (buf[off]! << 24 | buf[off + 1]! << 16 | buf[off + 2]! << 8 | buf[off + 3]!) >>> 0;
}

/** Minimal PNG decoder (8-bit RGB/RGBA, non-interlaced) using node:zlib. */
export function decodePng(buf: Uint8Array): DecodedPng {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) if (buf[i] !== sig[i]) throw new Error('Not a PNG file');
  let off = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idat: Uint8Array[] = [];
  while (off < buf.length) {
    const len = readU32(buf, off);
    const type = String.fromCharCode(buf[off + 4]!, buf[off + 5]!, buf[off + 6]!, buf[off + 7]!);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = readU32(data, 0); height = readU32(data, 4);
      bitDepth = data[8]!; colorType = data[9]!;
      if (data[10] !== 0 || data[11] !== 0 || data[12] !== 0) throw new Error('Unsupported PNG compression/filter/interlace');
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    off += 12 + len;
  }
  if (!width || !height) throw new Error('PNG missing IHDR');
  if (bitDepth !== 8) throw new Error(`Unsupported bit depth ${bitDepth} (only 8)`);
  if (colorType !== 6 && colorType !== 2) throw new Error(`Unsupported color type ${colorType} (only RGB/RGBA)`);
  const channels = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat.map((d) => Buffer.from(d))));
  const stride = width * channels;
  const out = new Uint8Array(width * height * channels);
  let pos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[pos++]!;
    const row = raw.subarray(pos, pos + stride);
    pos += stride;
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : new Uint8Array(stride);
    const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? cur[i - channels]! : 0;
      const b = prev[i]!;
      const c = i >= channels ? prev[i - channels]! : 0;
      let v = row[i]!;
      if (filter === 1) v = (v + a) & 0xff;
      else if (filter === 2) v = (v + b) & 0xff;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      } else if (filter !== 0) throw new Error(`Unknown PNG filter ${filter}`);
      cur[i] = v;
    }
  }
  if (colorType === 6) return { width, height, pixels: out };
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = out[i * 3]!; rgba[i * 4 + 1] = out[i * 3 + 1]!; rgba[i * 4 + 2] = out[i * 3 + 2]!; rgba[i * 4 + 3] = 255;
  }
  return { width, height, pixels: rgba };
}
