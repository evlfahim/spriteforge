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
