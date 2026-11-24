export interface TrimResult {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Compute the bounding box of non-transparent pixels in an RGBA buffer.
 * Returns null when the image is fully transparent.
 * pixels: RGBA, length = width * height * 4
 */
export function trimFrame(
  pixels: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 1,
): TrimResult | null {
  if (pixels.length < width * height * 4) throw new Error('Pixel buffer too small');
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = pixels[(y * width + x) * 4 + 3] ?? 0;
      if (a > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}
