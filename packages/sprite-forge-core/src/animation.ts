export type LoopMode = 'loop' | 'pingpong' | 'once';

export interface AnimationFrame {
  /** Reference to a sprite frame id */
  frameId: string;
  /** Duration in milliseconds */
  duration: number;
}

export interface Animation {
  id: string;
  name: string;
  frames: AnimationFrame[];
  loop: LoopMode;
}

export function createAnimation(id: string, name: string, loop: LoopMode = 'loop'): Animation {
  if (!id) throw new Error('Animation id is required');
  if (!name) throw new Error('Animation name is required');
  if (!['loop', 'pingpong', 'once'].includes(loop)) throw new Error(`Unknown loop mode: ${loop}`);
  return { id, name, frames: [], loop };
}

export function addFrame(anim: Animation, frameId: string, duration = 100): Animation {
  if (!frameId) throw new Error('frameId is required');
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('Duration must be a positive number');
  return { ...anim, frames: [...anim.frames, { frameId, duration }] };
}

export function removeFrame(anim: Animation, index: number): Animation {
  if (index < 0 || index >= anim.frames.length) throw new Error('Frame index out of range');
  return { ...anim, frames: anim.frames.filter((_, i) => i !== index) };
}

export function moveFrame(anim: Animation, from: number, to: number): Animation {
  if (from < 0 || from >= anim.frames.length || to < 0 || to >= anim.frames.length)
    throw new Error('Frame index out of range');
  const frames = [...anim.frames];
  const [item] = frames.splice(from, 1);
  frames.splice(to, 0, item!);
  return { ...anim, frames };
}

export function setFrameDuration(anim: Animation, index: number, duration: number): Animation {
  if (index < 0 || index >= anim.frames.length) throw new Error('Frame index out of range');
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('Duration must be a positive number');
  const frames = anim.frames.map((f, i) => (i === index ? { ...f, duration } : f));
  return { ...anim, frames };
}

export function setLoopMode(anim: Animation, loop: LoopMode): Animation {
  if (!['loop', 'pingpong', 'once'].includes(loop)) throw new Error(`Unknown loop mode: ${loop}`);
  return { ...anim, loop };
}

export function totalDuration(anim: Animation): number {
  return anim.frames.reduce((sum, f) => sum + f.duration, 0);
}

export interface PlaybackSample {
  /** Index into anim.frames */
  frameIndex: number;
  /** Milliseconds elapsed within the current frame */
  elapsedInFrame: number;
  /** True when the animation has finished (only for 'once' mode) */
  finished: boolean;
}

/**
 * Sample the animation at a given time (ms).
 * - loop: wraps around
 * - pingpong: plays forward then backward
 * - once: clamps at the last frame and reports finished
 */
export function sampleAnimation(anim: Animation, timeMs: number): PlaybackSample {
  if (anim.frames.length === 0) throw new Error('Animation has no frames');
  const total = totalDuration(anim);
  if (timeMs < 0) timeMs = 0;

  if (anim.loop === 'once') {
    if (timeMs >= total) {
      const last = anim.frames.length - 1;
      return { frameIndex: last, elapsedInFrame: anim.frames[last]!.duration, finished: true };
    }
    return locate(anim, timeMs);
  }

  let t = timeMs;
  if (anim.loop === 'loop') {
    t = t % total;
  } else {
    // pingpong: period = 2 * total (with a single frame, period = total)
    const period = anim.frames.length === 1 ? total : total * 2;
    t = t % period;
    if (t > total) t = period - t;
  }
  return locate(anim, t);
}

function locate(anim: Animation, t: number): PlaybackSample {
  let acc = 0;
  for (let i = 0; i < anim.frames.length; i++) {
    const f = anim.frames[i]!;
    if (t < acc + f.duration) {
      return { frameIndex: i, elapsedInFrame: t - acc, finished: false };
    }
    acc += f.duration;
  }
  const last = anim.frames.length - 1;
  return { frameIndex: last, elapsedInFrame: anim.frames[last]!.duration, finished: false };
}
