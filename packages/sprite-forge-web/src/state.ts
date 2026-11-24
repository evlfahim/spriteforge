import { createAnimation, type Animation, type CollisionBox } from 'sprite-forge-core';

export interface LoadedFrame {
  id: string;
  name: string;
  width: number;
  height: number;
  image: HTMLImageElement;
}

export interface AppState {
  frames: LoadedFrame[];
  animation: Animation;
  boxes: CollisionBox[];
  selectedFrameId: string | null;
  selectedBoxId: string | null;
  playing: boolean;
}

let counter = 0;
export function uid(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

export function createState(): AppState {
  return {
    frames: [],
    animation: createAnimation('anim-main', 'Main', 'loop'),
    boxes: [],
    selectedFrameId: null,
    selectedBoxId: null,
    playing: false,
  };
}

export function loadImageFile(file: File): Promise<LoadedFrame> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error(`Not an image file: ${file.name}`));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ id: uid('frame'), name: file.name.replace(/\.[^.]+$/, ''), width: img.naturalWidth, height: img.naturalHeight, image: img });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Failed to load image: ${file.name}`));
    };
    img.src = url;
  });
}

// ---------- project save/load ----------

export interface ProjectFrame {
  id: string;
  name: string;
  width: number;
  height: number;
  dataUrl: string;
}

export interface ProjectFile {
  version: 1;
  name: string;
  frames: ProjectFrame[];
  animation: Animation;
  boxes: CollisionBox[];
}

export function frameToDataUrl(frame: LoadedFrame): Promise<string> {
  return new Promise((resolve, reject) => {
    const c = document.createElement('canvas');
    c.width = frame.width; c.height = frame.height;
    const cx = c.getContext('2d');
    if (!cx) { reject(new Error('Canvas unavailable')); return; }
    cx.drawImage(frame.image, 0, 0);
    try { resolve(c.toDataURL('image/png')); } catch (err) { reject(err instanceof Error ? err : new Error(String(err))); }
  });
}

export function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image from project file'));
    img.src = dataUrl;
  });
}

export async function serializeProject(frames: LoadedFrame[], animation: Animation, boxes: CollisionBox[]): Promise<ProjectFile> {
  const pf: ProjectFrame[] = [];
  for (const f of frames) {
    pf.push({ id: f.id, name: f.name, width: f.width, height: f.height, dataUrl: await frameToDataUrl(f) });
  }
  return { version: 1, name: animation.name, frames: pf, animation, boxes };
}

export async function deserializeProject(project: unknown): Promise<{ frames: LoadedFrame[]; animation: Animation; boxes: CollisionBox[] }> {
  if (!project || typeof project !== 'object') throw new Error('Invalid project file');
  const p = project as Partial<ProjectFile>;
  if (p.version !== 1) throw new Error('Unsupported project version');
  if (!Array.isArray(p.frames)) throw new Error('Project missing frames');
  if (!p.animation || !Array.isArray(p.animation.frames)) throw new Error('Project missing animation');
  const frames: LoadedFrame[] = [];
  for (const pf of p.frames) {
    if (!pf || typeof pf.id !== 'string' || typeof pf.dataUrl !== 'string') throw new Error('Invalid frame entry in project');
    const image = await loadImageFromDataUrl(pf.dataUrl);
    frames.push({ id: pf.id, name: pf.name ?? 'frame', width: pf.width ?? image.naturalWidth, height: pf.height ?? image.naturalHeight, image });
  }
  const boxes = Array.isArray(p.boxes) ? p.boxes : [];
  return { frames, animation: p.animation, boxes };
}
