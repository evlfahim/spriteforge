import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encodePng } from 'sprite-forge-core';

const CLI = new URL('../dist/cli.js', import.meta.url).pathname;

function makePng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  return encodePng(width, height, rgba);
}

function solidPixels(w: number, h: number, r: number, g: number, b: number, a = 255): Uint8Array {
  const p = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { p[i * 4] = r; p[i * 4 + 1] = g; p[i * 4 + 2] = b; p[i * 4 + 3] = a; }
  return p;
}

describe('sprite-forge CLI', () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'sprite-forge-cli-'));
    // two frames: 4x4 red, 2x2 blue
    writeFileSync(join(dir, 'red.png'), makePng(4, 4, solidPixels(4, 4, 220, 40, 40)));
    writeFileSync(join(dir, 'blue.png'), makePng(2, 2, solidPixels(2, 2, 40, 40, 220)));
    const project = {
      name: 'test-sheet',
      frames: [
        { id: 'red', file: 'red.png' },
        { id: 'blue', file: 'blue.png' },
      ],
      animation: {
        name: 'Main',
        loop: 'pingpong',
        frames: [
          { frameId: 'red', duration: 120 },
          { frameId: 'blue', duration: 80 },
        ],
      },
      boxes: [
        { id: 'box-1', shape: 'rect', scope: 'frame', frameId: 'red', x: 1, y: 1, width: 2, height: 2, rotation: 0 },
        { id: 'box-2', shape: 'rect', scope: 'animation', x: 0, y: 0, width: 3, height: 3 },
      ],
      options: { pack: 'shelf', pixelRatio: 2, outDir: 'out' },
    };
    writeFileSync(join(dir, 'project.json'), JSON.stringify(project));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('builds PNG + JSON from a project file', () => {
    const out = execFileSync(process.execPath, [CLI, 'build', join(dir, 'project.json')], { encoding: 'utf8' });
    expect(out).toContain('sprite-forge: wrote');
    const pngPath = join(dir, 'out', 'test-sheet.png');
    const jsonPath = join(dir, 'out', 'test-sheet.json');
    expect(existsSync(pngPath)).toBe(true);
    expect(existsSync(jsonPath)).toBe(true);
    const png = readFileSync(pngPath);
    expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const config = JSON.parse(readFileSync(jsonPath, 'utf8'));
    expect(config.name).toBe('test-sheet');
    expect(config.sheet.pixelRatio).toBe(2);
    expect(config.sheet.width).toBeGreaterThan(0);
    expect(config.frames.red).toBeDefined();
    expect(config.frames.red.width).toBe(8); // 4x2
    expect(config.frames.red.boxes).toHaveLength(1);
    expect(config.frames.red.boxes[0].width).toBe(4); // 2x2 scaled
    expect(config.animations).toHaveLength(1);
    expect(config.animations[0].loop).toBe('pingpong');
    expect(config.animations[0].frames).toHaveLength(2);
    expect(config.animations[0].boxes).toHaveLength(1);
  });

  it('fails cleanly on missing project file', () => {
    let code = 0;
    try {
      execFileSync(process.execPath, [CLI, 'build', join(dir, 'nope.json')], { encoding: 'utf8', stdio: 'pipe' });
    } catch (e) {
      code = (e as { status?: number }).status ?? 1;
    }
    expect(code).not.toBe(0);
  });
});
