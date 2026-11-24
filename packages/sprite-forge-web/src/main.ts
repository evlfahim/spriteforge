import './style.css';
import {
  CORE_VERSION,
  sampleAnimation,
  totalDuration,
  addFrame,
  removeFrame as animRemoveFrame,
  moveFrame,
  setFrameDuration,
  setLoopMode,
  type LoopMode,
} from 'sprite-forge-core';
import { createState, loadImageFile, type AppState, type LoadedFrame } from './state';

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app');

const state: AppState = createState();
let rafId: number | null = null;
let playStart = 0;
let playOffset = 0;

app.innerHTML = `
  <div class="app">
    <header class="toolbar">
      <h1>SpriteForge</h1>
      <span class="version">core v${CORE_VERSION}</span>
      <div class="spacer"></div>
      <button id="btn-play" class="btn primary" disabled>▶ Play</button>
      <button id="btn-stop" class="btn" disabled>■ Stop</button>
    </header>
    <div class="workspace">
      <aside class="sidebar">
        <div id="dropzone" class="dropzone">
          <p><strong>Drop PNG/WebP frames here</strong></p>
          <p class="hint">or click to browse</p>
          <input id="file-input" type="file" accept="image/*" multiple hidden />
        </div>
        <div class="panel-title">Frames <span id="frame-count"></span></div>
        <ul id="frame-list" class="frame-list"></ul>
      </aside>
      <main class="preview-area">
        <div class="preview-header">
          <span id="preview-title">Preview</span>
          <span id="preview-info" class="hint"></span>
          <label class="loop-label">Loop
            <select id="loop-select">
              <option value="loop">Loop</option>
              <option value="pingpong">Ping-pong</option>
              <option value="once">Once</option>
            </select>
          </label>
        </div>
        <div class="canvas-wrap">
          <canvas id="preview" width="256" height="256"></canvas>
        </div>
        <div class="timeline-wrap">
          <div class="timeline-header">
            <span class="panel-title" style="border:none;padding:0">Timeline</span>
            <span id="timeline-total" class="hint"></span>
          </div>
          <div id="timeline" class="timeline"></div>
        </div>
        <div class="statusbar">
          <span id="status-frames">0 frames</span>
          <span id="status-anim"></span>
          <span id="status-msg"></span>
        </div>
      </main>
    </div>
  </div>`;

const $ = <T extends HTMLElement>(sel: string) => {
  const el = document.querySelector(sel);
  if (!el) throw new Error(`Missing element ${sel}`);
  return el as T;
};

const dropzone = $<HTMLDivElement>('#dropzone');
const fileInput = $<HTMLInputElement>('#file-input');
const frameList = $<HTMLUListElement>('#frame-list');
const frameCount = $('#frame-count');
const canvas = $<HTMLCanvasElement>('#preview');
const ctx = canvas.getContext('2d')!;
const btnPlay = $<HTMLButtonElement>('#btn-play');
const btnStop = $<HTMLButtonElement>('#btn-stop');
const previewTitle = $('#preview-title');
const previewInfo = $('#preview-info');
const statusFrames = $('#status-frames');
const statusAnim = $('#status-anim');
const statusMsg = $('#status-msg');
const loopSelect = $<HTMLSelectElement>('#loop-select');
const timeline = $<HTMLDivElement>('#timeline');
const timelineTotal = $('#timeline-total');

function setStatus(msg: string) {
  statusMsg.textContent = msg;
  setTimeout(() => { if (statusMsg.textContent === msg) statusMsg.textContent = ''; }, 4000);
}

function frameById(id: string): LoadedFrame | undefined {
  return state.frames.find((f) => f.id === id);
}

async function addFiles(files: FileList | File[]) {
  const list = Array.from(files);
  let added = 0;
  for (const file of list) {
    try {
      const frame = await loadImageFile(file);
      state.frames.push(frame);
      state.animation = addFrame(state.animation, frame.id, 100);
      added++;
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  }
  if (added > 0) {
    setStatus(`Imported ${added} frame${added === 1 ? '' : 's'}`);
    render();
  }
}

function removeFrame(id: string) {
  const idx = state.frames.findIndex((f) => f.id === id);
  if (idx < 0) return;
  state.frames.splice(idx, 1);
  state.animation = { ...state.animation, frames: state.animation.frames.filter((f) => f.frameId !== id) };
  if (state.selectedFrameId === id) state.selectedFrameId = null;
  render();
}

function removeTimelineFrame(index: number) {
  state.animation = animRemoveFrame(state.animation, index);
  render();
}

function moveTimelineFrame(index: number, dir: -1 | 1) {
  const to = index + dir;
  if (to < 0 || to >= state.animation.frames.length) return;
  state.animation = moveFrame(state.animation, index, to);
  render();
}

function setDuration(index: number, duration: number) {
  if (!Number.isFinite(duration) || duration <= 0) return;
  state.animation = setFrameDuration(state.animation, index, Math.round(duration));
  render();
}

function setLoop(loop: LoopMode) {
  state.animation = setLoopMode(state.animation, loop);
  render();
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function render() {
  // frame list
  frameList.innerHTML = '';
  state.frames.forEach((f, i) => {
    const li = document.createElement('li');
    li.className = 'frame-item' + (state.selectedFrameId === f.id ? ' selected' : '');
    const thumb = document.createElement('img');
    thumb.src = f.image.src;
    thumb.alt = f.name;
    const meta = document.createElement('div');
    meta.className = 'frame-meta';
    meta.innerHTML = `<span class="frame-name">${i + 1}. ${escapeHtml(f.name)}</span><span class="frame-dims">${f.width}×${f.height}</span>`;
    const del = document.createElement('button');
    del.className = 'icon-btn';
    del.textContent = '×';
    del.title = 'Remove frame';
    del.addEventListener('click', (e) => { e.stopPropagation(); removeFrame(f.id); });
    li.append(thumb, meta, del);
    li.addEventListener('click', () => { state.selectedFrameId = f.id; render(); });
    frameList.appendChild(li);
  });
  frameCount.textContent = `(${state.frames.length})`;
  statusFrames.textContent = `${state.frames.length} frame${state.frames.length === 1 ? '' : 's'}`;
  const total = state.animation.frames.length ? totalDuration(state.animation) : 0;
  statusAnim.textContent = state.animation.frames.length ? `Animation: ${state.animation.frames.length} frames · ${total} ms · ${state.animation.loop}` : 'Animation: empty';
  btnPlay.disabled = state.animation.frames.length === 0;
  btnStop.disabled = !state.playing;
  loopSelect.value = state.animation.loop;
  loopSelect.disabled = state.animation.frames.length === 0;
  previewTitle.textContent = state.selectedFrameId ? `Frame: ${frameById(state.selectedFrameId)?.name ?? ''}` : 'Preview';
  renderTimeline();
  drawPreview();
}

function renderTimeline() {
  timeline.innerHTML = '';
  const total = totalDuration(state.animation);
  timelineTotal.textContent = state.animation.frames.length ? `${state.animation.frames.length} frames · ${total} ms` : 'empty';
  if (state.animation.frames.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'timeline-empty';
    empty.textContent = 'Import frames to build the timeline';
    timeline.appendChild(empty);
    return;
  }
  state.animation.frames.forEach((af, i) => {
    const frame = frameById(af.frameId);
    const chip = document.createElement('div');
    chip.className = 'timeline-chip' + (state.selectedFrameId === af.frameId ? ' selected' : '');
    const thumb = document.createElement('img');
    if (frame) { thumb.src = frame.image.src; thumb.alt = frame.name; }
    else { thumb.className = 'timeline-missing'; thumb.alt = 'missing'; }
    const idx = document.createElement('span');
    idx.className = 'timeline-idx';
    idx.textContent = String(i + 1);
    const dur = document.createElement('input');
    dur.type = 'number';
    dur.min = '1';
    dur.step = '10';
    dur.value = String(af.duration);
    dur.title = 'Duration (ms)';
    dur.className = 'timeline-dur';
    dur.addEventListener('change', () => setDuration(i, Number(dur.value)));
    const controls = document.createElement('div');
    controls.className = 'timeline-controls';
    const up = document.createElement('button');
    up.className = 'icon-btn';
    up.textContent = '‹';
    up.title = 'Move earlier';
    up.disabled = i === 0;
    up.addEventListener('click', () => moveTimelineFrame(i, -1));
    const down = document.createElement('button');
    down.className = 'icon-btn';
    down.textContent = '›';
    down.title = 'Move later';
    down.disabled = i === state.animation.frames.length - 1;
    down.addEventListener('click', () => moveTimelineFrame(i, 1));
    const del = document.createElement('button');
    del.className = 'icon-btn';
    del.textContent = '×';
    del.title = 'Remove from timeline';
    del.addEventListener('click', () => removeTimelineFrame(i));
    controls.append(up, down, del);
    chip.append(idx, thumb, dur, controls);
    chip.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'BUTTON') return;
      state.selectedFrameId = af.frameId;
      render();
    });
    timeline.appendChild(chip);
  });
}

function drawPreview() {
  const dpr = window.devicePixelRatio || 1;
  const wrap = canvas.parentElement!;
  const maxW = Math.max(200, wrap.clientWidth - 32);
  const maxH = Math.max(200, wrap.clientHeight - 32);
  let frame: LoadedFrame | undefined;
  let info = '';
  if (state.playing && state.animation.frames.length) {
    const sample = sampleAnimation(state.animation, performance.now() - playStart + playOffset);
    const af = state.animation.frames[sample.frameIndex];
    frame = af ? frameById(af.frameId) : undefined;
    info = `frame ${sample.frameIndex + 1}/${state.animation.frames.length} · ${Math.round(sample.elapsedInFrame)}ms`;
  } else if (state.selectedFrameId) {
    frame = frameById(state.selectedFrameId);
    info = frame ? `${frame.width}×${frame.height}` : '';
  } else if (state.frames.length) {
    frame = state.frames[0];
    info = frame ? `${frame.width}×${frame.height}` : '';
  }
  previewInfo.textContent = info;
  if (!frame) {
    canvas.width = maxW * dpr; canvas.height = maxH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, maxW, maxH);
    ctx.fillStyle = '#1d2026';
    ctx.fillRect(0, 0, maxW, maxH);
    ctx.fillStyle = '#5a5f6a';
    ctx.font = '14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('Import frames to preview', maxW / 2, maxH / 2);
    return;
  }
  const scale = Math.min(maxW / frame.width, maxH / frame.height, 8);
  const w = Math.max(1, Math.round(frame.width * scale));
  const h = Math.max(1, Math.round(frame.height * scale));
  canvas.width = w * dpr; canvas.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cell = 8;
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      ctx.fillStyle = ((x / cell + y / cell) % 2 === 0) ? '#262a31' : '#1d2026';
      ctx.fillRect(x, y, cell, cell);
    }
  }
  ctx.imageSmoothingEnabled = scale < 2;
  ctx.drawImage(frame.image, 0, 0, w, h);
}

function tick() {
  if (!state.playing) return;
  drawPreview();
  rafId = requestAnimationFrame(tick);
}

function play() {
  if (!state.animation.frames.length) return;
  state.playing = true;
  playStart = performance.now();
  playOffset = 0;
  btnPlay.textContent = '⏸ Pause';
  btnStop.disabled = false;
  rafId = requestAnimationFrame(tick);
}

function pause() {
  if (!state.playing) return;
  playOffset = performance.now() - playStart;
  state.playing = false;
  if (rafId !== null) cancelAnimationFrame(rafId);
  btnPlay.textContent = '▶ Play';
  btnStop.disabled = true;
  drawPreview();
}

function stop() {
  state.playing = false;
  playOffset = 0;
  if (rafId !== null) cancelAnimationFrame(rafId);
  btnPlay.textContent = '▶ Play';
  btnStop.disabled = true;
  render();
}

btnPlay.addEventListener('click', () => (state.playing ? pause() : play()));
btnStop.addEventListener('click', stop);
loopSelect.addEventListener('change', () => setLoop(loopSelect.value as LoopMode));

dropzone.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  if (fileInput.files) addFiles(fileInput.files);
  fileInput.value = '';
});
['dragenter', 'dragover'].forEach((ev) =>
  dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add('drag-over'); }),
);
['dragleave', 'drop'].forEach((ev) =>
  dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove('drag-over'); }),
);
dropzone.addEventListener('drop', (e) => {
  const files = e.dataTransfer?.files;
  if (files && files.length) addFiles(files);
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());
window.addEventListener('resize', drawPreview);

render();
