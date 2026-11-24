#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import {
  CORE_VERSION,
  shelfPack,
  skylinePack,
  trimFrame,
  buildExport,
  deserializeBoxes,
  type Animation,
  type CollisionBox,
  type FramePixels,
  type PixelRatio,
} from 'sprite-forge-core';
import { decodePng } from './png.js';

interface ProjectFrame { id: string; name?: string; file: string; }
interface ProjectFile {
  version?: number;
  name?: string;
  frames?: ProjectFrame[];
  animation?: { id?: string; name?: string; loop?: string; frames?: { frameId: string; duration: number }[] };
  boxes?: unknown;
  options?: {
    pixelRatio?: number;
    palette?: boolean;
    maxColors?: number;
    maxWidth?: number;
    padding?: number;
    pack?: 'shelf' | 'skyline';
    trim?: boolean;
    outDir?: string;
    image?: string;
  };
}

function fail(msg: string): never {
  console.error(`sprite-forge: error: ${msg}`);
  process.exit(1);
}

function parseArgs(argv: string[]): { command: string; project: string | undefined; outDir: string | undefined; name: string | undefined } {
  const args = [...argv];
  const command = args.shift();
  if (!command) fail('missing command. Usage: sprite-forge build <project.json> [--out <dir>] [--name <name>]');
  let project: string | undefined;
  let outDir: string | undefined;
  let name: string | undefined;
  while (args.length) {
    const a = args.shift()!;
    if (a === '--out' || a === '-o') outDir = args.shift();
    else if (a === '--name' || a === '-n') name = args.shift();
    else if (a === '--help' || a === '-h') { console.log('Usage: sprite-forge build <project.json> [--out <dir>] [--name <name>]'); process.exit(0); }
    else if (a.startsWith('--')) fail(`unknown option ${a}`);
    else if (!project) project = a;
    else fail(`unexpected argument ${a}`);
  }
  return { command, project, outDir, name };
}

async function build(projectPath: string, outDirOpt?: string, nameOpt?: string): Promise<void> {
  const absProject = resolve(projectPath);
  let raw: string;
  try { raw = readFileSync(absProject, 'utf8'); } catch { fail(`cannot read project file: ${projectPath}`); }
  let project: ProjectFile;
  try { project = JSON.parse(raw!) as ProjectFile; } catch (e) { fail(`invalid JSON in project file: ${(e as Error).message}`); }
  if (!project || typeof project !== 'object') fail('project must be an object');
  if (!Array.isArray(project.frames) || project.frames.length === 0) fail('project has no frames');

  const baseDir = dirname(absProject);
  const opts = project.options ?? {};
  const trim = opts.trim === true;

  const frames: FramePixels[] = [];
  for (const f of project.frames!) {
    if (!f || typeof f.id !== 'string' || !f.id) fail('each frame needs a string id');
    if (typeof f.file !== 'string' || !f.file) fail(`frame ${f.id}: missing file`);
    const filePath = resolve(baseDir, f.file);
    let pngBuf: Buffer;
    try { pngBuf = readFileSync(filePath); } catch { fail(`frame ${f.id}: cannot read ${f.file}`); }
    const decoded = decodePng(new Uint8Array(pngBuf!));
    let { width, height, pixels } = decoded;
    if (trim) {
      const t = trimFrame(pixels, width, height);
      if (!t) fail(`frame ${f.id}: fully transparent, nothing to trim`);
      const cropped = new Uint8Array(t.width * t.height * 4);
      for (let y = 0; y < t.height; y++) {
        const src = ((t.y + y) * width + t.x) * 4;
        cropped.set(pixels.subarray(src, src + t.width * 4), y * t.width * 4);
      }
      pixels = cropped; width = t.width; height = t.height;
    }
    frames.push({ id: f.id, width, height, pixels });
  }

  const animRaw = project.animation ?? {};
  const animation: Animation = {
    id: typeof animRaw.id === 'string' ? animRaw.id : 'anim-main',
    name: typeof animRaw.name === 'string' ? animRaw.name : 'Main',
    loop: (['loop', 'pingpong', 'once'] as const).includes(animRaw.loop as never) ? (animRaw.loop as Animation['loop']) : 'loop',
    frames: [],
  };
  const frameIds = new Set(frames.map((f) => f.id));
  for (const af of animRaw.frames ?? []) {
    if (!frameIds.has(af.frameId)) fail(`animation references unknown frame: ${af.frameId}`);
    if (!Number.isFinite(af.duration) || af.duration <= 0) fail(`animation frame ${af.frameId}: duration must be positive`);
    animation.frames.push({ frameId: af.frameId, duration: af.duration });
  }
  if (animation.frames.length === 0) {
    // default: all frames in order, 100ms each
    animation.frames = frames.map((f) => ({ frameId: f.id, duration: 100 }));
  }

  let boxes: CollisionBox[] = [];
  try { boxes = deserializeBoxes(project.boxes ?? []); } catch (e) { fail(`invalid boxes: ${(e as Error).message}`); }
  for (const b of boxes) {
    if (b.scope === 'frame' && b.frameId && !frameIds.has(b.frameId)) fail(`box ${b.id}: unknown frame ${b.frameId}`);
  }

  const packFn = opts.pack === 'skyline' ? skylinePack : shelfPack;
  const packOpts: { maxWidth?: number; padding?: number } = {};
  if (opts.maxWidth !== undefined) packOpts.maxWidth = opts.maxWidth;
  if (opts.padding !== undefined) packOpts.padding = opts.padding;
  const packed = packFn(frames.map((f) => ({ id: f.id, width: f.width, height: f.height })), packOpts);

  const pixelRatio = (opts.pixelRatio ?? 1) as PixelRatio;
  if (pixelRatio !== 1 && pixelRatio !== 2 && pixelRatio !== 3) fail('pixelRatio must be 1, 2 or 3');

  const name = nameOpt ?? project.name ?? 'sprite-sheet';
  const image = opts.image ?? `${name}.png`;
  const built = buildExport({
    name,
    image,
    frames,
    packed,
    animations: [animation],
    boxes,
    pixelRatio,
    palette: opts.palette === true,
    ...(opts.maxColors !== undefined ? { maxColors: opts.maxColors } : {}),
  });

  const outDir = resolve(baseDir, outDirOpt ?? opts.outDir ?? '.');
  mkdirSync(outDir, { recursive: true });
  const pngPath = join(outDir, image);
  const jsonPath = join(outDir, `${name}.json`);
  writeFileSync(pngPath, built.png);
  writeFileSync(jsonPath, JSON.stringify(built.config, null, 2));
  console.log(`sprite-forge: wrote ${pngPath} (${built.width}x${built.height}${built.palette ? ', palette' : ''}${built.pixelRatio > 1 ? `, ${built.pixelRatio}x` : ''})`);
  console.log(`sprite-forge: wrote ${jsonPath}`);
}

const { command, project, outDir, name } = parseArgs(process.argv.slice(2));
if (command === '--version' || command === '-v') {
  console.log(`sprite-forge ${CORE_VERSION}`);
  process.exit(0);
}
if (command !== 'build') fail(`unknown command: ${command}. Usage: sprite-forge build <project.json>`);
if (!project) fail('missing project file. Usage: sprite-forge build <project.json>');
build(project, outDir, name).catch((e) => fail((e as Error).message));
