import './style.css';
import { CORE_VERSION, sampleAnimation, totalDuration } from 'sprite-forge-core';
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
        </div>
        <div class="canvas-wrap">
          <canvas id="preview" width="256" height="256"></canvas>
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
      state.animation = { ...state.animation, frames: [...state.animation.frames, { frameId: frame.id, duration: 100 }] };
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
  previewTitle.textContent = state.selectedFrameId ? `Frame: ${frameById(state.selectedFrameId)?.name ?? ''}` : 'Preview';
  drawPreview();
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function drawPreview() {
  const dpr = window.devicePixelRatio || 1;
  const wrap = canvas.parentElement!;
  const maxW = Math.max(200, wrap.clientWidth - 32);
  const maxH = Math.max(200, wrap.clientHeight - 32);
  // Determine source frame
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
  // checkerboard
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
