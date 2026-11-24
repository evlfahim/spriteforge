import { describe, expect, it } from 'vitest';
import {
  addFrame,
  createAnimation,
  moveFrame,
  removeFrame,
  sampleAnimation,
  setFrameDuration,
  setLoopMode,
  totalDuration,
} from './animation.js';

function makeAnim() {
  let a = createAnimation('a1', 'walk', 'loop');
  a = addFrame(a, 'f1', 100);
  a = addFrame(a, 'f2', 200);
  a = addFrame(a, 'f3', 100);
  return a;
}

describe('animation model', () => {
  it('creates animation and adds frames', () => {
    const a = makeAnim();
    expect(a.frames).toHaveLength(3);
    expect(totalDuration(a)).toBe(400);
  });

  it('rejects invalid durations and ids', () => {
    const a = createAnimation('a', 'x');
    expect(() => addFrame(a, '', 100)).toThrow();
    expect(() => addFrame(a, 'f', 0)).toThrow();
    expect(() => addFrame(a, 'f', -5)).toThrow();
    expect(() => createAnimation('', 'x')).toThrow();
  });

  it('removes, moves and re-times frames', () => {
    let a = makeAnim();
    a = removeFrame(a, 1);
    expect(a.frames.map((f) => f.frameId)).toEqual(['f1', 'f3']);
    a = moveFrame(a, 0, 1);
    expect(a.frames.map((f) => f.frameId)).toEqual(['f3', 'f1']);
    a = setFrameDuration(a, 0, 50);
    expect(a.frames[0]!.duration).toBe(50);
    expect(() => removeFrame(a, 5)).toThrow();
    expect(() => moveFrame(a, 0, 9)).toThrow();
  });

  it('sets loop mode', () => {
    let a = makeAnim();
    a = setLoopMode(a, 'pingpong');
    expect(a.loop).toBe('pingpong');
    expect(() => setLoopMode(a, 'bogus' as never)).toThrow();
  });

  it('samples loop mode with wraparound', () => {
    const a = makeAnim();
    expect(sampleAnimation(a, 0).frameIndex).toBe(0);
    expect(sampleAnimation(a, 150).frameIndex).toBe(1);
    expect(sampleAnimation(a, 350).frameIndex).toBe(2);
    expect(sampleAnimation(a, 450).frameIndex).toBe(0); // wraps
  });

  it('samples pingpong mode', () => {
    let a = makeAnim();
    a = setLoopMode(a, 'pingpong');
    expect(sampleAnimation(a, 0).frameIndex).toBe(0);
    expect(sampleAnimation(a, 350).frameIndex).toBe(2);
    // after total (400), plays backward: t=450 -> 400-50=350 -> frame 2
    expect(sampleAnimation(a, 450).frameIndex).toBe(2);
    // t=550 -> 800-550=250 -> frame 1
    expect(sampleAnimation(a, 550).frameIndex).toBe(1);
  });

  it('samples once mode and reports finished', () => {
    let a = makeAnim();
    a = setLoopMode(a, 'once');
    expect(sampleAnimation(a, 99).frameIndex).toBe(0);
    const end = sampleAnimation(a, 9999);
    expect(end.finished).toBe(true);
    expect(end.frameIndex).toBe(2);
  });

  it('throws on empty animation', () => {
    expect(() => sampleAnimation(createAnimation('a', 'x'), 0)).toThrow();
  });
});
