import './style.css';
import {
  CORE_VERSION,
  shelfPack,
  buildExport,
  type FramePixels,
  type PixelRatio,
  sampleAnimation,
  totalDuration,
  addFrame,
  removeFrame as animRemoveFrame,
  moveFrame,
  setFrameDuration,
  setLoopMode,
  createRectBox,
  createPolygonBox,
  boxVertices,
  hitTest,
  serializeBoxes,
  boxesForFrame,
  type LoopMode,
  type Animation,
  type CollisionBox,
  type Point,
} from 'sprite-forge-core';
import { createState, loadImageFile, uid, serializeProject, deserializeProject, type AppState, type LoadedFrame } from './state';

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app');

const state: AppState = createState();
let rafId: number | null = null;
let playStart = 0;
let playOffset = 0;

type Tool = 'select' | 'draw-rect' | 'draw-polygon';
let tool: Tool = 'select';
let polygonDraft: Point[] = [];
let drag:
  | { kind: 'move'; boxId: string; start: Point; orig: CollisionBox }
  | { kind: 'resize'; boxId: string; corner: number; orig: CollisionBox }
  | { kind: 'rotate'; boxId: string; startAngle: number; origRotation: number }
  | { kind: 'draw-rect'; start: Point }
  | null = null;

let viewScale = 1;
let zoom = 1;
let gridOn = true;
let showBoxes = true;

app.innerHTML = `
  <div class="app">
    <header class="toolbar">
      <h1><span class="logo">◆</span>SpriteForge</h1>
      <span class="version">core v${CORE_VERSION}</span>
      <div class="spacer"></div>
      <button id="btn-undo" class="btn" disabled title="Undo (Ctrl+Z)">↶ Undo</button>
      <button id="btn-redo" class="btn" disabled title="Redo (Ctrl+Shift+Z)">↷ Redo</button>
      <button id="btn-save" class="btn" title="Save project (Ctrl+S)">Save</button>
      <button id="btn-load" class="btn" title="Load project">Load</button>
      <input id="project-input" type="file" accept="application/json,.json" hidden />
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
          <div class="preview-controls">
            <button id="btn-zoom-out" class="btn small" title="Zoom out">−</button>
            <span id="zoom-label" class="hint">100%</span>
            <button id="btn-zoom-in" class="btn small" title="Zoom in">+</button>
            <button id="btn-zoom-fit" class="btn small" title="Fit to view">Fit</button>
            <label class="check-label"><input type="checkbox" id="chk-grid" checked /> Grid</label>
            <label class="check-label"><input type="checkbox" id="chk-boxes" checked /> Collisions</label>
          </div>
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
          <span class="status-sep"></span>
          <span id="status-anim"></span>
          <span class="status-sep"></span>
          <span id="status-tool">Tool: Select</span>
          <span class="status-sep"></span>
          <span id="status-sel"></span>
          <span id="status-msg"></span>
          <span class="shortcuts-hint"><kbd>Space</kbd> play · <kbd>1/2/3</kbd> tools · <kbd>←/→</kbd> frames · <kbd>G</kbd> grid · <kbd>C</kbd> boxes · <kbd>Del</kbd> delete box</span>
        </div>
      </main>
      <aside class="collision-panel">
        <div class="panel-title">Collision</div>
        <div class="collision-tools">
          <button id="tool-select" class="btn small tool-btn active">Select</button>
          <button id="tool-rect" class="btn small tool-btn">Rect</button>
          <button id="tool-polygon" class="btn small tool-btn">Polygon</button>
        </div>
        <label class="collision-scope">Scope
          <select id="scope-select">
            <option value="frame">Per-frame</option>
            <option value="animation">Per-animation</option>
          </select>
        </label>
        <div id="collision-list" class="collision-list"></div>
        <div class="collision-actions">
          <button id="btn-delete-box" class="btn small" disabled>Delete box</button>
          <button id="btn-export-json" class="btn small">Copy JSON</button>
        </div>
        <div class="export-panel">
          <div class="panel-title">Export</div>
          <label class="export-row">Pixel ratio
            <select id="export-ratio">
              <option value="1">1x</option>
              <option value="2">2x</option>
              <option value="3">3x</option>
            </select>
          </label>
          <label class="export-row checkbox"><input type="checkbox" id="export-palette" /> Palette PNG (optimized)</label>
          <button id="btn-export-png" class="btn small primary">Download PNG</button>
          <button id="btn-export-config" class="btn small">Download JSON</button>
        </div>
        <div class="hint" style="padding:0 0.75rem">Rect: drag to draw, drag corners to resize, rotate handle to rotate. Polygon: click vertices, double-click to finish.</div>
      </aside>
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
const statusTool = $('#status-tool');
const statusSel = $('#status-sel');
const loopSelect = $<HTMLSelectElement>('#loop-select');
const btnZoomIn = $<HTMLButtonElement>('#btn-zoom-in');
const btnZoomOut = $<HTMLButtonElement>('#btn-zoom-out');
const btnZoomFit = $<HTMLButtonElement>('#btn-zoom-fit');
const zoomLabel = $('#zoom-label');
const chkGrid = $<HTMLInputElement>('#chk-grid');
const chkBoxes = $<HTMLInputElement>('#chk-boxes');
const timeline = $<HTMLDivElement>('#timeline');
const timelineTotal = $('#timeline-total');
const toolSelect = $<HTMLButtonElement>('#tool-select');
const toolRect = $<HTMLButtonElement>('#tool-rect');
const toolPolygon = $<HTMLButtonElement>('#tool-polygon');
const scopeSelect = $<HTMLSelectElement>('#scope-select');
const collisionList = $<HTMLDivElement>('#collision-list');
const btnDeleteBox = $<HTMLButtonElement>('#btn-delete-box');
const btnExportJson = $<HTMLButtonElement>('#btn-export-json');
const exportRatio = $<HTMLSelectElement>('#export-ratio');
const exportPalette = $<HTMLInputElement>('#export-palette');
const btnExportPng = $<HTMLButtonElement>('#btn-export-png');
const btnExportConfig = $<HTMLButtonElement>('#btn-export-config');
const btnUndo = $<HTMLButtonElement>('#btn-undo');
const btnRedo = $<HTMLButtonElement>('#btn-redo');
const btnSave = $<HTMLButtonElement>('#btn-save');
const btnLoad = $<HTMLButtonElement>('#btn-load');
const projectInput = $<HTMLInputElement>('#project-input');

function setStatus(msg: string) {
  statusMsg.textContent = msg;
  setTimeout(() => { if (statusMsg.textContent === msg) statusMsg.textContent = ''; }, 4000);
}

// ---------- undo/redo history ----------

interface Snapshot {
  frames: LoadedFrame[];
  animation: Animation;
  boxes: CollisionBox[];
  selectedFrameId: string | null;
  selectedBoxId: string | null;
}

const history: { past: Snapshot[]; future: Snapshot[] } = { past: [], future: [] };
const HISTORY_LIMIT = 100;

function snapshot(): Snapshot {
  return {
    frames: [...state.frames],
    animation: JSON.parse(JSON.stringify(state.animation)) as Animation,
    boxes: JSON.parse(JSON.stringify(state.boxes)) as CollisionBox[],
    selectedFrameId: state.selectedFrameId,
    selectedBoxId: state.selectedBoxId,
  };
}

function commit() {
  history.past.push(snapshot());
  if (history.past.length > HISTORY_LIMIT) history.past.shift();
  history.future = [];
  updateHistoryButtons();
}

function restore(s: Snapshot) {
  state.frames = s.frames;
  state.animation = s.animation;
  state.boxes = s.boxes;
  state.selectedFrameId = s.selectedFrameId;
  state.selectedBoxId = s.selectedBoxId;
}

function undo() {
  if (!history.past.length) return;
  history.future.push(snapshot());
  const s = history.past.pop()!;
  restore(s);
  updateHistoryButtons();
  setStatus('Undo');
}

function redo() {
  if (!history.future.length) return;
  history.past.push(snapshot());
  const s = history.future.pop()!;
  restore(s);
  updateHistoryButtons();
  render();
  setStatus('Redo');
}

function updateHistoryButtons() {
  btnUndo.disabled = history.past.length === 0;
  btnRedo.disabled = history.future.length === 0;
}

function frameById(id: string): LoadedFrame | undefined {
  return state.frames.find((f) => f.id === id);
}

function currentFrame(): LoadedFrame | undefined {
  if (state.playing && state.animation.frames.length) {
    const sample = sampleAnimation(state.animation, performance.now() - playStart + playOffset);
    const af = state.animation.frames[sample.frameIndex];
    return af ? frameById(af.frameId) : undefined;
  }
  if (state.selectedFrameId) return frameById(state.selectedFrameId);
  return state.frames[0];
}

async function addFiles(files: FileList | File[]) {
  const list = Array.from(files);
  let added = 0;
  let pending = false;
  for (const file of list) {
    try {
      const frame = await loadImageFile(file);
      if (!pending) { commit(); pending = true; }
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
  commit();
  state.frames.splice(idx, 1);
  state.animation = { ...state.animation, frames: state.animation.frames.filter((f) => f.frameId !== id) };
  state.boxes = state.boxes.filter((b) => b.scope !== 'frame' || b.frameId !== id);
  if (state.selectedFrameId === id) state.selectedFrameId = null;
  if (state.selectedBoxId && !state.boxes.some((b) => b.id === state.selectedBoxId)) state.selectedBoxId = null;
  render();
}

function removeTimelineFrame(index: number) {
  commit();
  state.animation = animRemoveFrame(state.animation, index);
  render();
}

function moveTimelineFrame(index: number, dir: -1 | 1) {
  const to = index + dir;
  if (to < 0 || to >= state.animation.frames.length) return;
  commit();
  state.animation = moveFrame(state.animation, index, to);
  render();
}

function setDuration(index: number, duration: number) {
  if (!Number.isFinite(duration) || duration <= 0) return;
  commit();
  state.animation = setFrameDuration(state.animation, index, Math.round(duration));
  render();
}

function setLoop(loop: LoopMode) {
  commit();
  state.animation = setLoopMode(state.animation, loop);
  render();
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

// ---------- collision editing ----------

function currentBoxes(): CollisionBox[] {
  const frame = currentFrame();
  if (!frame) return [];
  return boxesForFrame(state.boxes, frame.id);
}

function selectedBox(): CollisionBox | undefined {
  return state.boxes.find((b) => b.id === state.selectedBoxId);
}

function updateBox(id: string, patch: Partial<CollisionBox>) {
  state.boxes = state.boxes.map((b) => (b.id === id ? { ...b, ...patch } : b));
}

function canvasPos(e: MouseEvent | PointerEvent): Point {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) / viewScale;
  const y = (e.clientY - rect.top) / viewScale;
  return { x, y };
}

function boxCenter(box: CollisionBox): Point {
  if (box.shape === 'rect') return { x: (box.x ?? 0) + (box.width ?? 0) / 2, y: (box.y ?? 0) + (box.height ?? 0) / 2 };
  const pts = box.points ?? [];
  return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
}

function rotateHandlePos(box: CollisionBox): Point {
  if (box.shape !== 'rect') return { x: 0, y: 0 };
  const cx = (box.x ?? 0) + (box.width ?? 0) / 2;
  const cy = (box.y ?? 0) + (box.height ?? 0) / 2;
  const rot = ((box.rotation ?? 0) * Math.PI) / 180;
  const dist = (box.height ?? 0) / 2 + 18;
  return { x: cx - Math.sin(rot) * dist, y: cy - Math.cos(rot) * dist };
}

function cornerHandlePos(box: CollisionBox, corner: number): Point {
  const verts = boxVertices(box);
  return verts[corner] ?? { x: 0, y: 0 };
}

function hitHandle(p: Point, box: CollisionBox): 'rotate' | number | null {
  if (box.shape !== 'rect') return null;
  const rh = rotateHandlePos(box);
  if (Math.hypot(p.x - rh.x, p.y - rh.y) < 8) return 'rotate';
  for (let i = 0; i < 4; i++) {
    const c = cornerHandlePos(box, i);
    if (Math.hypot(p.x - c.x, p.y - c.y) < 8) return i;
  }
  return null;
}

function setTool(t: Tool) {
  tool = t;
  polygonDraft = [];
  drag = null;
  dragCommitted = false;
  toolSelect.classList.toggle('active', t === 'select');
  toolRect.classList.toggle('active', t === 'draw-rect');
  toolPolygon.classList.toggle('active', t === 'draw-polygon');
  canvas.style.cursor = t === 'select' ? 'default' : 'crosshair';
  drawPreview();
}

function commitRect(start: Point, end: Point) {
  const frame = currentFrame();
  if (!frame) return;
  const x = Math.min(start.x, end.x);
  const y = Math.min(start.y, end.y);
  const w = Math.abs(end.x - start.x);
  const h = Math.abs(end.y - start.y);
  if (w < 2 || h < 2) return;
  commit();
  const scope = scopeSelect.value === 'animation' ? 'animation' : 'frame';
  const box = createRectBox(uid('box'), x, y, w, h, scope, scope === 'frame' ? frame.id : undefined, 0);
  state.boxes.push(box);
  state.selectedBoxId = box.id;
  setStatus('Rect box added');
  render();
}

function commitPolygon() {
  const frame = currentFrame();
  if (!frame || polygonDraft.length < 3) { polygonDraft = []; drawPreview(); return; }
  commit();
  const scope = scopeSelect.value === 'animation' ? 'animation' : 'frame';
  const box = createPolygonBox(uid('box'), polygonDraft, scope, scope === 'frame' ? frame.id : undefined);
  state.boxes.push(box);
  state.selectedBoxId = box.id;
  polygonDraft = [];
  setStatus('Polygon box added');
  render();
}

function onCanvasMouseDown(e: MouseEvent) {
  const frame = currentFrame();
  if (!frame) return;
  const p = canvasPos(e);
  if (tool === 'draw-rect') {
    drag = { kind: 'draw-rect', start: p };
    return;
  }
  if (tool === 'draw-polygon') {
    polygonDraft.push(p);
    drawPreview();
    return;
  }
  // select tool
  const boxes = currentBoxes();
  const sel = selectedBox();
  if (sel && boxes.some((b) => b.id === sel.id)) {
    const handle = hitHandle(p, sel);
    if (handle === 'rotate') {
      const c = boxCenter(sel);
      drag = { kind: 'rotate', boxId: sel.id, startAngle: Math.atan2(p.y - c.y, p.x - c.x), origRotation: sel.rotation ?? 0 };
      return;
    }
    if (typeof handle === 'number') {
      drag = { kind: 'resize', boxId: sel.id, corner: handle, orig: JSON.parse(JSON.stringify(sel)) as CollisionBox };
      return;
    }
  }
  // hit test topmost (last drawn) first
  for (let i = boxes.length - 1; i >= 0; i--) {
    const b = boxes[i]!;
    if (hitTest(b, p)) {
      state.selectedBoxId = b.id;
      drag = { kind: 'move', boxId: b.id, start: p, orig: JSON.parse(JSON.stringify(b)) as CollisionBox };
      render();
      return;
    }
  }
  state.selectedBoxId = null;
  render();
}

let dragCommitted = false;

function onCanvasMouseMove(e: MouseEvent) {
  const d = drag;
  if (!d) return;
  const p = canvasPos(e);
  if (d.kind !== 'draw-rect' && !dragCommitted) { commit(); dragCommitted = true; }
  if (d.kind === 'draw-rect') {
    // live preview handled in drawPreview via drag
    drawPreview();
    return;
  }
  if (d.kind === 'move') {
    const dx = p.x - d.start.x;
    const dy = p.y - d.start.y;
    const orig = d.orig;
    if (orig.shape === 'rect') {
      updateBox(d.boxId, { x: (orig.x ?? 0) + dx, y: (orig.y ?? 0) + dy });
    } else {
      updateBox(d.boxId, { points: (orig.points ?? []).map((pt) => ({ x: pt.x + dx, y: pt.y + dy })) });
    }
    drawPreview();
    return;
  }
  if (d.kind === 'resize') {
    const orig = d.orig;
    if (orig.shape !== 'rect') return;
    const x = orig.x ?? 0; const y = orig.y ?? 0; const w = orig.width ?? 0; const h = orig.height ?? 0;
    const cx = x + w / 2; const cy = y + h / 2;
    const rot = ((orig.rotation ?? 0) * Math.PI) / 180;
    // convert pointer to unrotated local space
    const dx = p.x - cx; const dy = p.y - cy;
    const lx = dx * Math.cos(-rot) - dy * Math.sin(-rot);
    const ly = dx * Math.sin(-rot) + dy * Math.cos(-rot);
    const local = { x: lx + w / 2, y: ly + h / 2 }; // relative to top-left
    let nx = x; let ny = y; let nw: number; let nh: number;
    const corner = d.corner;
    if (corner === 0) { // top-left
      nx = Math.min(x + local.x, x + w - 2);
      ny = Math.min(y + local.y, y + h - 2);
      nw = x + w - nx; nh = y + h - ny;
    } else if (corner === 1) { // top-right
      ny = Math.min(y + local.y, y + h - 2);
      nw = Math.max(2, local.x);
      nh = y + h - ny;
    } else if (corner === 2) { // bottom-right
      nw = Math.max(2, local.x);
      nh = Math.max(2, local.y);
    } else { // bottom-left
      nx = Math.min(x + local.x, x + w - 2);
      nw = x + w - nx;
      nh = Math.max(2, local.y);
    }
    updateBox(d.boxId, { x: nx, y: ny, width: nw, height: nh });
    drawPreview();
    return;
  }
  if (d.kind === 'rotate') {
    const box = state.boxes.find((b) => b.id === d!.boxId);
    if (!box) return;
    const c = boxCenter(box);
    const ang = Math.atan2(p.y - c.y, p.x - c.x);
    const deg = d.origRotation + ((ang - d.startAngle) * 180) / Math.PI;
    updateBox(d.boxId, { rotation: Math.round(deg * 10) / 10 });
    drawPreview();
  }
}

function onCanvasMouseUp(e: MouseEvent) {
  if (!drag) return;
  const p = canvasPos(e);
  if (drag.kind === 'draw-rect') {
    commitRect(drag.start, p);
  }
  drag = null;
  dragCommitted = false;
  render();
}

function onCanvasDblClick() {
  if (tool === 'draw-polygon') commitPolygon();
}

function deleteSelectedBox() {
  if (!state.selectedBoxId) return;
  commit();
  state.boxes = state.boxes.filter((b) => b.id !== state.selectedBoxId);
  state.selectedBoxId = null;
  render();
}

function exportJson() {
  const json = JSON.stringify(serializeBoxes(state.boxes), null, 2);
  navigator.clipboard?.writeText(json).then(
    () => setStatus('Collision JSON copied to clipboard'),
    () => setStatus('Clipboard unavailable — see console'),
  );
  console.log(json);
}

// ---------- export ----------

function frameToPixels(frame: LoadedFrame): FramePixels {
  const c = document.createElement('canvas');
  c.width = frame.width; c.height = frame.height;
  const cx = c.getContext('2d')!;
  cx.drawImage(frame.image, 0, 0);
  const data = cx.getImageData(0, 0, frame.width, frame.height).data;
  return { id: frame.id, width: frame.width, height: frame.height, pixels: new Uint8Array(data) };
}

function currentExportName(): string {
  return (state.animation.name || 'sprite-sheet').toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
}

async function doExport() {
  if (state.frames.length === 0) { setStatus('Import frames first'); return null; }
  const ratio = Number(exportRatio.value) as PixelRatio;
  const frames = state.frames.map(frameToPixels);
  const packed = shelfPack(state.frames.map((f) => ({ id: f.id, width: f.width, height: f.height })));
  const imageName = `${currentExportName()}@${ratio}x.png`;
  return buildExport({
    name: currentExportName(),
    image: imageName,
    frames,
    packed,
    animations: [state.animation],
    boxes: state.boxes,
    pixelRatio: ratio,
    palette: exportPalette.checked,
  });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

btnExportPng.addEventListener('click', async () => {
  const res = await doExport();
  if (!res) return;
  downloadBlob(new Blob([res.png.buffer as ArrayBuffer], { type: 'image/png' }), `${currentExportName()}@${res.pixelRatio}x.png`);
  setStatus(`Exported PNG ${res.width}×${res.height}${res.palette ? ' (palette)' : ''}`);
});

btnExportConfig.addEventListener('click', async () => {
  const res = await doExport();
  if (!res) return;
  downloadBlob(new Blob([JSON.stringify(res.config, null, 2)], { type: 'application/json' }), `${currentExportName()}.json`);
  setStatus('Exported JSON config');
});

// ---------- project save/load ----------

async function saveProject() {
  try {
    const project = await serializeProject(state.frames, state.animation, state.boxes);
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `${currentExportName()}.spriteforge.json`);
    setStatus('Project saved');
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err));
  }
}

async function loadProjectFile(file: File) {
  try {
    const text = await file.text();
    const project = JSON.parse(text);
    const { frames, animation, boxes } = await deserializeProject(project);
    commit();
    state.frames = frames;
    state.animation = animation;
    state.boxes = boxes;
    state.selectedFrameId = null;
    state.selectedBoxId = null;
    state.playing = false;
    if (rafId !== null) cancelAnimationFrame(rafId);
    btnPlay.textContent = '▶ Play';
    btnStop.disabled = true;
    render();
    setStatus(`Loaded project: ${frames.length} frames`);
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err));
  }
}

// ---------- rendering ----------

function render() {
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
  statusTool.textContent = `Tool: ${tool === 'select' ? 'Select' : tool === 'draw-rect' ? 'Rect' : 'Polygon'}`;
  const selBox = state.boxes.find((b) => b.id === state.selectedBoxId);
  statusSel.textContent = selBox ? `Box: ${selBox.shape} (${selBox.scope})` : state.selectedFrameId ? `Frame: ${frameById(state.selectedFrameId)?.name ?? ''}` : '';
  const total = state.animation.frames.length ? totalDuration(state.animation) : 0;
  statusAnim.textContent = state.animation.frames.length ? `Animation: ${state.animation.frames.length} frames · ${total} ms · ${state.animation.loop}` : 'Animation: empty';
  btnPlay.disabled = state.animation.frames.length === 0;
  btnStop.disabled = !state.playing;
  loopSelect.value = state.animation.loop;
  loopSelect.disabled = state.animation.frames.length === 0;
  previewTitle.textContent = state.selectedFrameId ? `Frame: ${frameById(state.selectedFrameId)?.name ?? ''}` : 'Preview';
  renderTimeline();
  renderCollisionList();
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

function renderCollisionList() {
  collisionList.innerHTML = '';
  const frame = currentFrame();
  const boxes = frame ? boxesForFrame(state.boxes, frame.id) : [];
  if (boxes.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'collision-empty';
    empty.textContent = 'No collision boxes';
    collisionList.appendChild(empty);
  } else {
    boxes.forEach((b) => {
      const item = document.createElement('button');
      item.className = 'collision-item' + (state.selectedBoxId === b.id ? ' selected' : '');
      const label = b.shape === 'rect'
        ? `Rect ${Math.round(b.width ?? 0)}×${Math.round(b.height ?? 0)}${b.rotation ? ` · ${Math.round(b.rotation)}°` : ''}`
        : `Polygon (${(b.points ?? []).length} pts)`;
      item.innerHTML = `<span>${escapeHtml(label)}</span><span class="collision-scope-tag">${b.scope === 'frame' ? 'frame' : 'anim'}</span>`;
      item.addEventListener('click', () => { state.selectedBoxId = b.id; render(); });
      collisionList.appendChild(item);
    });
  }
  btnDeleteBox.disabled = !state.selectedBoxId;
  btnExportJson.disabled = state.boxes.length === 0;
}

function drawPreview() {
  const dpr = window.devicePixelRatio || 1;
  const wrap = canvas.parentElement!;
  const maxW = Math.max(200, wrap.clientWidth - 32);
  const maxH = Math.max(200, wrap.clientHeight - 32);
  const frame = currentFrame();
  let info = '';
  if (state.playing && state.animation.frames.length) {
    const sample = sampleAnimation(state.animation, performance.now() - playStart + playOffset);
    info = `frame ${sample.frameIndex + 1}/${state.animation.frames.length} · ${Math.round(sample.elapsedInFrame)}ms`;
  } else if (frame) {
    info = `${frame.width}×${frame.height}`;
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
  const fitScale = Math.min(maxW / frame.width, maxH / frame.height, 8);
  const scale = Math.max(0.05, fitScale * zoom);
  viewScale = scale;
  zoomLabel.textContent = `${Math.round(scale * 100)}%`;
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
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
  // grid overlay (frame-space grid, 8px cells)
  if (gridOn) {
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1 / scale;
    ctx.beginPath();
    for (let gx = 0; gx <= frame.width; gx += 8) { ctx.moveTo(gx + 0.5, 0); ctx.lineTo(gx + 0.5, frame.height); }
    for (let gy = 0; gy <= frame.height; gy += 8) { ctx.moveTo(0, gy + 0.5); ctx.lineTo(frame.width, gy + 0.5); }
    ctx.stroke();
  }
  // draw boxes
  const boxes = showBoxes ? boxesForFrame(state.boxes, frame.id) : [];
  for (const b of boxes) {
    const verts = boxVertices(b);
    const selected = b.id === state.selectedBoxId;
    ctx.beginPath();
    verts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = selected ? 'rgba(47,111,237,0.25)' : 'rgba(255,209,102,0.15)';
    ctx.fill();
    ctx.strokeStyle = selected ? '#2f6fed' : '#ffd166';
    ctx.lineWidth = 1.5 / scale;
    ctx.stroke();
    if (selected) {
      // handles
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#2f6fed';
      ctx.lineWidth = 1 / scale;
      for (let i = 0; i < verts.length; i++) {
        const v = verts[i]!;
        ctx.beginPath();
        ctx.arc(v.x, v.y, 4 / scale, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      if (b.shape === 'rect') {
        const rh = rotateHandlePos(b);
        const c = boxCenter(b);
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(rh.x, rh.y);
        ctx.strokeStyle = '#2f6fed';
        ctx.lineWidth = 1 / scale;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(rh.x, rh.y, 5 / scale, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd166';
        ctx.fill(); ctx.stroke();
      }
    }
  }
  // polygon draft
  if (polygonDraft.length) {
    ctx.beginPath();
    polygonDraft.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 1.5 / scale;
    ctx.stroke();
    polygonDraft.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3 / scale, 0, Math.PI * 2);
      ctx.fillStyle = '#4ade80';
      ctx.fill();
    });
  }
  // live rect draw preview
  if (drag?.kind === 'draw-rect') {
    // store last pointer in drag via closure: use a temp variable
    const last = (drag as { last?: Point }).last;
    if (last) {
      const x = Math.min(drag.start.x, last.x);
      const y = Math.min(drag.start.y, last.y);
      const w = Math.abs(last.x - drag.start.x);
      const h = Math.abs(last.y - drag.start.y);
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 1.5 / scale;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = 'rgba(74,222,128,0.15)';
      ctx.fillRect(x, y, w, h);
    }
  }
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

btnZoomIn.addEventListener('click', () => { zoom = Math.min(8, zoom * 1.25); drawPreview(); });
btnZoomOut.addEventListener('click', () => { zoom = Math.max(0.1, zoom / 1.25); drawPreview(); });
btnZoomFit.addEventListener('click', () => { zoom = 1; drawPreview(); });
chkGrid.addEventListener('change', () => { gridOn = chkGrid.checked; drawPreview(); });
chkBoxes.addEventListener('change', () => { showBoxes = chkBoxes.checked; drawPreview(); });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoom = Math.max(0.1, Math.min(8, zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
  drawPreview();
}, { passive: false });

btnPlay.addEventListener('click', () => (state.playing ? pause() : play()));
btnStop.addEventListener('click', stop);
loopSelect.addEventListener('change', () => setLoop(loopSelect.value as LoopMode));

toolSelect.addEventListener('click', () => setTool('select'));
toolRect.addEventListener('click', () => setTool('draw-rect'));
toolPolygon.addEventListener('click', () => setTool('draw-polygon'));
btnDeleteBox.addEventListener('click', deleteSelectedBox);
btnExportJson.addEventListener('click', exportJson);

canvas.addEventListener('mousedown', onCanvasMouseDown);
canvas.addEventListener('mousemove', (e) => {
  if (drag?.kind === 'draw-rect') (drag as { last?: Point }).last = canvasPos(e);
  onCanvasMouseMove(e);
});
canvas.addEventListener('mouseup', onCanvasMouseUp);
canvas.addEventListener('mouseleave', () => { if (drag?.kind === 'draw-rect') { drag = null; dragCommitted = false; render(); } });
canvas.addEventListener('dblclick', onCanvasDblClick);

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

btnUndo.addEventListener('click', undo);
btnRedo.addEventListener('click', redo);
btnSave.addEventListener('click', () => { void saveProject(); });
btnLoad.addEventListener('click', () => projectInput.click());
projectInput.addEventListener('change', () => {
  const f = projectInput.files?.[0];
  if (f) void loadProjectFile(f);
  projectInput.value = '';
});

function isTypingTarget(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
}

function stepFrame(dir: -1 | 1) {
  if (!state.frames.length) return;
  const idx = state.frames.findIndex((f) => f.id === state.selectedFrameId);
  const next = idx < 0 ? 0 : (idx + dir + state.frames.length) % state.frames.length;
  state.selectedFrameId = state.frames[next]!.id;
  render();
}

window.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (mod && key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
  if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) { e.preventDefault(); redo(); return; }
  if (mod && key === 's') { e.preventDefault(); void saveProject(); return; }
  if (isTypingTarget(e)) return;
  if (key === ' ') { e.preventDefault(); if (state.playing) pause(); else play(); return; }
  if (key === 'delete' || key === 'backspace') { if (state.selectedBoxId) { e.preventDefault(); deleteSelectedBox(); } return; }
  if (key === 'g') { gridOn = !gridOn; chkGrid.checked = gridOn; drawPreview(); return; }
  if (key === 'c') { showBoxes = !showBoxes; chkBoxes.checked = showBoxes; drawPreview(); return; }
  if (key === 'f') { zoom = 1; drawPreview(); return; }
  if (key === '1') { setTool('select'); return; }
  if (key === '2') { setTool('draw-rect'); return; }
  if (key === '3') { setTool('draw-polygon'); return; }
  if (key === 'arrowleft') { e.preventDefault(); stepFrame(-1); return; }
  if (key === 'arrowright') { e.preventDefault(); stepFrame(1); return; }
  if (key === 'escape') { if (polygonDraft.length) { polygonDraft = []; drawPreview(); } else setTool('select'); return; }
});

updateHistoryButtons();
render();
