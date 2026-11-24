import { describe, it, expect } from 'vitest';
import { createFrame, CORE_VERSION } from './index';

describe('createFrame', () => {
  it('creates a frame', () => {
    expect(createFrame('a', 'idle', 32, 32)).toEqual({
      id: 'a',
      name: 'idle',
      width: 32,
      height: 32,
    });
  });
  it('rejects non-positive dimensions', () => {
    expect(() => createFrame('a', 'x', 0, 1)).toThrow();
  });
});

describe('CORE_VERSION', () => {
  it('is semver-ish', () => {
    expect(CORE_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
