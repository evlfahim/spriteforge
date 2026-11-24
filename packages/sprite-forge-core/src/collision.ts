export type CollisionShape = 'rect' | 'polygon';
export type CollisionScope = 'frame' | 'animation';

export interface Point {
  x: number;
  y: number;
}

export interface CollisionBox {
  id: string;
  shape: CollisionShape;
  /** Scope of this box: attached to a single frame or the whole animation */
  scope: CollisionScope;
  /** Frame id when scope === 'frame' */
  frameId?: string | undefined;
  /** Rotation in degrees (rect only) */
  rotation?: number | undefined;
  /** Rect: top-left origin */
  x?: number | undefined;
  y?: number | undefined;
  width?: number | undefined;
  height?: number | undefined;
  /** Polygon: vertices in local (unrotated) space */
  points?: Point[] | undefined;
}

export function createRectBox(id: string, x: number, y: number, width: number, height: number, scope: CollisionScope = 'frame', frameId?: string, rotation = 0): CollisionBox {
  if (!id) throw new Error('Box id is required');
  if (!(width > 0) || !(height > 0)) throw new Error('Rect dimensions must be positive');
  if (scope === 'frame' && !frameId) throw new Error('frameId is required for frame-scoped boxes');
  return { id, shape: 'rect', scope, frameId, x, y, width, height, rotation };
}

export function createPolygonBox(id: string, points: Point[], scope: CollisionScope = 'frame', frameId?: string): CollisionBox {
  if (!id) throw new Error('Box id is required');
  if (points.length < 3) throw new Error('Polygon needs at least 3 points');
  if (scope === 'frame' && !frameId) throw new Error('frameId is required for frame-scoped boxes');
  return { id, shape: 'polygon', scope, frameId, points: points.map((p) => ({ ...p })) };
}

function rotatePoint(p: Point, cx: number, cy: number, deg: number): Point {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = p.x - cx;
  const dy = p.y - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}

/** World-space vertices of a box (rect rotated about its center, or polygon as-is) */
export function boxVertices(box: CollisionBox): Point[] {
  if (box.shape === 'rect') {
    const x = box.x ?? 0;
    const y = box.y ?? 0;
    const w = box.width ?? 0;
    const h = box.height ?? 0;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rot = box.rotation ?? 0;
    const corners: Point[] = [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
    return corners.map((p) => rotatePoint(p, cx, cy, rot));
  }
  return (box.points ?? []).map((p) => ({ ...p }));
}

function pointInPolygon(p: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/** Hit-test a point against the box (world space) */
export function hitTest(box: CollisionBox, point: Point): boolean {
  return pointInPolygon(point, boxVertices(box));
}

/** Serialize boxes to a plain JSON-safe object */
export function serializeBoxes(boxes: CollisionBox[]): unknown {
  return boxes.map((b) => {
    const out: Record<string, unknown> = { id: b.id, shape: b.shape, scope: b.scope };
    if (b.scope === 'frame') out.frameId = b.frameId;
    if (b.shape === 'rect') {
      out.x = b.x; out.y = b.y; out.width = b.width; out.height = b.height;
      if (b.rotation) out.rotation = b.rotation;
    } else {
      out.points = (b.points ?? []).map((p) => ({ x: p.x, y: p.y }));
    }
    return out;
  });
}

/** Parse boxes from a serialized payload (validates shape) */
export function deserializeBoxes(data: unknown): CollisionBox[] {
  if (!Array.isArray(data)) throw new Error('Expected an array of collision boxes');
  return data.map((raw, i) => {
    if (typeof raw !== 'object' || raw === null) throw new Error(`Box ${i}: not an object`);
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id) throw new Error(`Box ${i}: missing id`);
    const scope = r.scope === 'animation' ? 'animation' : 'frame';
    if (r.shape === 'rect') {
      const box = createRectBox(r.id, num(r.x, `Box ${i}: x`), num(r.y, `Box ${i}: y`), num(r.width, `Box ${i}: width`), num(r.height, `Box ${i}: height`), scope, typeof r.frameId === 'string' ? r.frameId : undefined, typeof r.rotation === 'number' ? r.rotation : 0);
      return box;
    }
    if (r.shape === 'polygon') {
      if (!Array.isArray(r.points)) throw new Error(`Box ${i}: polygon missing points`);
      const pts = r.points.map((p) => {
        const pt = p as Record<string, unknown>;
        return { x: num(pt.x, `Box ${i}: point.x`), y: num(pt.y, `Box ${i}: point.y`) };
      });
      return createPolygonBox(r.id, pts, scope, typeof r.frameId === 'string' ? r.frameId : undefined);
    }
    throw new Error(`Box ${i}: unknown shape`);
  });
}

function num(v: unknown, label: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${label} must be a finite number`);
  return v;
}

/** Boxes applicable to a given frame (frame-scoped + animation-scoped) */
export function boxesForFrame(boxes: CollisionBox[], frameId: string): CollisionBox[] {
  return boxes.filter((b) => b.scope === 'animation' || b.frameId === frameId);
}
