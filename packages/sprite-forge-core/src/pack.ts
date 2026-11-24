export interface PackInput {
  id: string;
  width: number;
  height: number;
}

export interface PackedFrame extends PackInput {
  x: number;
  y: number;
}

export interface PackResult {
  width: number;
  height: number;
  frames: PackedFrame[];
}

export interface PackOptions {
  maxWidth?: number;
  padding?: number;
}

function sortByArea(frames: PackInput[]): PackInput[] {
  return [...frames].sort((a, b) => b.width * b.height - a.width * a.height);
}

/** Shelf packing: rows of frames, each row a horizontal shelf. */
export function shelfPack(frames: PackInput[], opts: PackOptions = {}): PackResult {
  const padding = opts.padding ?? 0;
  const maxWidth = opts.maxWidth ?? Math.max(...frames.map((f) => f.width), 1);
  const sorted = sortByArea(frames);
  const packed: PackedFrame[] = [];
  let x = 0, y = 0, rowHeight = 0, width = 0;
  for (const f of sorted) {
    const w = f.width + padding, h = f.height + padding;
    if (x > 0 && x + w > maxWidth) {
      x = 0; y += rowHeight; rowHeight = 0;
    }
    packed.push({ ...f, x, y });
    x += w;
    rowHeight = Math.max(rowHeight, h);
    width = Math.max(width, x - padding);
  }
  const height = frames.length === 0 ? 0 : y + rowHeight - padding;
  return { width: Math.max(width, 0), height: Math.max(height, 0), frames: packed };
}

/** Skyline packing: maintains a skyline of x-ranges with heights. */
export function skylinePack(frames: PackInput[], opts: PackOptions = {}): PackResult {
  const padding = opts.padding ?? 0;
  const maxWidth = opts.maxWidth ?? Math.max(...frames.map((f) => f.width), 1);
  const sorted = sortByArea(frames);
  const packed: PackedFrame[] = [];
  // skyline: list of {x, width, height}
  let skyline: { x: number; width: number; height: number }[] = [{ x: 0, width: maxWidth, height: 0 }];
  let maxHeight = 0;
  for (const f of sorted) {
    const w = f.width + padding, h = f.height + padding;
    let best: { x: number; y: number; score: number } | null = null;
    for (const seg of skyline) {
      if (seg.width < w) continue;
      const y = seg.height;
      const score = y + h; // best-fit-ish: lowest top, then leftmost
      if (!best || score < best.score || (score === best.score && seg.x < best.x)) {
        best = { x: seg.x, y, score };
      }
    }
    if (!best) throw new Error(`Frame ${f.id} (${f.width}x${f.height}) does not fit in maxWidth ${maxWidth}`);
    packed.push({ ...f, x: best.x, y: best.y });
    maxHeight = Math.max(maxHeight, best.y + h);
    // split skyline
    const newSkyline: typeof skyline = [];
    for (const seg of skyline) {
      if (seg.x + seg.width <= best.x) {
        newSkyline.push(seg);
      } else if (seg.x >= best.x + w) {
        newSkyline.push(seg);
      } else {
        if (seg.x < best.x) newSkyline.push({ x: seg.x, width: best.x - seg.x, height: seg.height });
        if (seg.x + seg.width > best.x + w)
          newSkyline.push({ x: best.x + w, width: seg.x + seg.width - (best.x + w), height: seg.height });
      }
    }
    // add new segment
    newSkyline.push({ x: best.x, width: w, height: best.y + h });
    // merge adjacent segments with equal height
    newSkyline.sort((a, b) => a.x - b.x);
    const merged: typeof skyline = [];
    for (const seg of newSkyline) {
      const last = merged[merged.length - 1];
      if (last && last.height === seg.height && last.x + last.width === seg.x) {
        last.width += seg.width;
      } else {
        merged.push({ ...seg });
      }
    }
    skyline = merged;
  }
  const width = frames.length === 0 ? 0 : Math.min(maxWidth, Math.max(...packed.map((p) => p.x + p.width)));
  return { width, height: maxHeight, frames: packed };
}
