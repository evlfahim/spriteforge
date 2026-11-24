import { describe, it, expect } from 'vitest';
import {
  createRectBox, createPolygonBox, boxVertices, hitTest,
  serializeBoxes, deserializeBoxes, boxesForFrame,
} from './collision.js';

describe('collision boxes', () => {
  it('creates rect boxes and hit-tests points', () => {
    const box = createRectBox('b1', 10, 10, 20, 20, 'frame', 'f1');
    expect(hitTest(box, { x: 15, y: 15 })).toBe(true);
    expect(hitTest(box, { x: 5, y: 5 })).toBe(false);
  });

  it('computes rotated rect vertices', () => {
    const box = createRectBox('b1', 0, 0, 20, 10, 'frame', 'f1', 90);
    const verts = boxVertices(box);
    expect(verts).toHaveLength(4);
    // center stays at (10,5)
    const cx = verts.reduce((s, p) => s + p.x, 0) / 4;
    const cy = verts.reduce((s, p) => s + p.y, 0) / 4;
    expect(cx).toBeCloseTo(10);
    expect(cy).toBeCloseTo(5);
  });

  it('hit-tests rotated rects', () => {
    const box = createRectBox('b1', 0, 0, 20, 10, 'frame', 'f1', 90);
    // rotated 90° about center (10,5): now tall and narrow
    expect(hitTest(box, { x: 10, y: 0 })).toBe(true);
    expect(hitTest(box, { x: 0, y: 5 })).toBe(false);
  });

  it('hit-tests polygons', () => {
    const box = createPolygonBox('p1', [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 10 }], 'animation');
    expect(hitTest(box, { x: 5, y: 3 })).toBe(true);
    expect(hitTest(box, { x: 0, y: 10 })).toBe(false);
  });

  it('serializes and deserializes round-trip', () => {
    const boxes = [
      createRectBox('r1', 1, 2, 3, 4, 'frame', 'f1', 15),
      createPolygonBox('p1', [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 2, y: 5 }], 'animation'),
    ];
    const parsed = deserializeBoxes(serializeBoxes(boxes));
    expect(parsed).toEqual(boxes);
  });

  it('filters boxes for a frame', () => {
    const boxes = [
      createRectBox('r1', 0, 0, 5, 5, 'frame', 'f1'),
      createRectBox('r2', 0, 0, 5, 5, 'frame', 'f2'),
      createRectBox('r3', 0, 0, 5, 5, 'animation'),
    ];
    const forF1 = boxesForFrame(boxes, 'f1');
    expect(forF1.map((b) => b.id).sort()).toEqual(['r1', 'r3']);
  });

  it('rejects invalid input', () => {
    expect(() => createRectBox('x', 0, 0, 0, 5, 'frame', 'f')).toThrow();
    expect(() => createPolygonBox('x', [{ x: 0, y: 0 }, { x: 1, y: 1 }], 'animation')).toThrow();
    expect(() => createRectBox('x', 0, 0, 5, 5, 'frame')).toThrow();
    expect(() => deserializeBoxes([{ id: 'x', shape: 'rect', scope: 'frame' }])).toThrow();
  });
});
