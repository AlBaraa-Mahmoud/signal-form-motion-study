// Browser player. All drawing goes through draw() from motion.js.
import { config, palettes, formats, withOptions } from './config.js';
import { draw, validate, frameCount, sceneAt, SCENES } from './motion.js';

const $ = s => document.querySelector(s);
const stage = $('#stage'), canvas = $('#canvas'), ctx = canvas.getContext('2d');
const playBtn = $('#play'), playIcon = $('#play-icon'), overlay = $('#overlay');
const seek = $('#seek'), timeOut = $('#time'), markers = $('#markers'), live = $('#live');

const PLAY = 'M7 4.5v15l12.5-7.5z';
const PAUSE = 'M7 4.5h3.5v15H7zM13.5 4.5H17v15h-3.5z';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- state ----------
const params = new URLSearchParams(location.search);
const pick = (value, options, fallback) => (value in options ? value : fallback);
const prefersPortrait = matchMedia('(max-aspect-ratio: 4/5)').matches;
let format = pick(params.get('format'), formats, prefersPortrait ? 'portrait' : 'landscape');
let palette = pick(params.get('palette'), palettes, config.palette);
let c = withOptions(config, { format, palette });
const total = frameCount(c);

let frame = reduceMotion.matches ? Math.round(c.fps * 3) : 0;
let playing = false, startFrame = 0, startTime = 0, visible = true, dirty = true, lastScene = -1;

// ---------- palette swatches ----------
const paletteSet = $('#palette');
for (const [key, p] of Object.entries(palettes)) {
  const label = document.createElement('label');
  const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'palette', value: key });
  input.setAttribute('aria-label', `${p.name} palette`);
  const dot = document.createElement('span');
  dot.setAttribute('aria-hidden', 'true');
  dot.style.setProperty('--sw-accent', p.accent);
  dot.style.setProperty('--sw-bg', p.background);
  label.append(input, dot);
  label.title = p.name;
  paletteSet.append(label);
}

// ---------- scene markers on the scrubber ----------
const sceneStarts = [0, c.timings.introEnd, c.timings.orbitEnd];
const markerButtons = SCENES.map((s, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = `${s.number} ${s.name}`;
  b.style.left = `${(sceneStarts[i] / c.duration) * 100}%`;
  b.setAttribute('aria-label', `Jump to scene ${i + 1}, ${s.name}`);
  b.addEventListener('click', () => { pause(); setFrame(Math.round(sceneStarts[i] * c.fps), true); });
  markers.append(b);
  return b;
});

// ---------- sizing ----------
// Pick an exact 16:9 or 9:16 pixel size near the displayed size × devicePixelRatio.
function resize() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const portrait = format === 'portrait';
  const unit = portrait ? 18 : 32;
  const k = Math.max(4, Math.round((rect.width * dpr) / unit));
  const width = unit * k, height = (portrait ? 32 : 18) * k;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    c = withOptions(config, { format, palette, width, height });
    validate(c);
    dirty = true;
  }
}

function applyTheme() {
  const p = palettes[palette], root = document.documentElement;
  root.dataset.palette = palette;
  for (const key of ['background', 'ink', 'muted', 'accent', 'grid']) {
    root.style.setProperty(key === 'background' ? '--bg' : `--${key}`, p[key]);
  }
  root.style.setProperty('--on-accent', palette === 'paper' ? '#ffffff' : p.background);
  document.querySelector('meta[name="theme-color"]').content = p.background;
}

function syncUrl() {
  const q = new URLSearchParams();
  if (format !== (prefersPortrait ? 'portrait' : 'landscape')) q.set('format', format);
  if (palette !== config.palette) q.set('palette', palette);
  const s = q.toString();
  history.replaceState(null, '', s ? `?${s}` : location.pathname);
}

// ---------- playback ----------
const fmtTime = f => {
  const s = Math.floor(f / c.fps), ff = f % c.fps;
  return `${String(s).padStart(2, '0')}:${String(ff).padStart(2, '0')}`;
};

function paint() {
  draw(ctx, frame, c);
  seek.value = frame;
  seek.style.setProperty('--fill', `${(frame / (total - 1)) * 100}%`);
  timeOut.textContent = fmtTime(frame);
  const scene = sceneAt(frame / c.fps, c);
  seek.setAttribute('aria-valuetext', `${(frame / c.fps).toFixed(1)} seconds, scene ${scene + 1}, ${SCENES[scene].name}`);
  if (scene !== lastScene) {
    markerButtons.forEach((b, i) => b.setAttribute('aria-current', String(i === scene)));
    lastScene = scene;
  }
  dirty = false;
}

function setFrame(f, announce = false) {
  frame = ((Math.round(f) % total) + total) % total;
  dirty = true;
  if (announce) live.textContent = `${fmtTime(frame)}, ${SCENES[sceneAt(frame / c.fps, c)].name}`;
}

function setPlayingUi() {
  const label = playing ? 'Pause' : 'Play';
  playBtn.setAttribute('aria-label', label);
  overlay.setAttribute('aria-label', label);
  playIcon.setAttribute('d', playing ? PAUSE : PLAY);
  stage.classList.toggle('paused', !playing);
}

function play() {
  if (playing) return;
  playing = true;
  startFrame = frame === total - 1 ? 0 : frame;
  startTime = performance.now();
  setPlayingUi();
}
function pause() {
  if (!playing) return;
  playing = false;
  setPlayingUi();
}
const toggle = () => (playing ? pause() : play());

function tick(now) {
  if (playing && visible && !document.hidden) {
    const f = (startFrame + Math.floor(((now - startTime) * c.fps) / 1000)) % total;
    if (f !== frame) { frame = f; dirty = true; }
  } else if (playing) {
    // Hold position while hidden, then continue from the same frame.
    startFrame = frame;
    startTime = now;
  }
  if (dirty && visible) paint();
  requestAnimationFrame(tick);
}

// ---------- events ----------
playBtn.addEventListener('click', toggle);
overlay.addEventListener('click', toggle);
canvas.addEventListener('click', toggle);

seek.max = total - 1;
seek.addEventListener('input', () => { pause(); setFrame(+seek.value); });
seek.addEventListener('change', () => setFrame(+seek.value, true));

document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = e.target.tagName;
  const onControl = tag === 'BUTTON' || tag === 'A' || (tag === 'INPUT' && e.target.type !== 'range');
  if ((e.key === ' ' || e.key === 'k') && !onControl) {
    e.preventDefault();
    toggle();
  } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !onControl && tag !== 'INPUT') {
    e.preventDefault();
    pause();
    const step = e.shiftKey ? c.fps : 1;
    setFrame(frame + (e.key === 'ArrowRight' ? step : -step), true);
  } else if (e.key === 'Home' && tag !== 'INPUT') {
    setFrame(0, true);
  }
});

$('#format').addEventListener('change', e => {
  format = e.target.value;
  stage.dataset.format = format;
  canvas.width = 0; // force a fresh size for the new aspect ratio
  resize();
  syncUrl();
});
paletteSet.addEventListener('change', e => {
  palette = e.target.value;
  c = withOptions(config, { format, palette, width: canvas.width, height: canvas.height });
  applyTheme();
  dirty = true;
  syncUrl();
});

$('#still').addEventListener('click', async () => {
  // Export the current frame at full output size, not screen size.
  const full = withOptions(config, { format, palette });
  const off = document.createElement('canvas');
  off.width = full.width;
  off.height = full.height;
  draw(off.getContext('2d'), frame, full);
  const blob = await new Promise(r => off.toBlob(r, 'image/png'));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `signal-form-${format}-${palette}-${String(frame).padStart(3, '0')}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  live.textContent = `Saved frame ${frame} as a PNG.`;
});

new ResizeObserver(resize).observe(stage);
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) dirty = true; }).observe(stage);
document.addEventListener('visibilitychange', () => { dirty = true; });
reduceMotion.addEventListener('change', e => { if (e.matches) pause(); });

// ---------- start ----------
document.querySelector(`input[name="format"][value="${format}"]`).checked = true;
document.querySelector(`input[name="palette"][value="${palette}"]`).checked = true;
stage.dataset.format = format;
applyTheme();
setPlayingUi();

await Promise.all([
  document.fonts.load(`700 100px "${config.fonts.display}"`),
  document.fonts.load(`500 100px "${config.fonts.display}"`),
  document.fonts.load(`500 100px "${config.fonts.mono}"`)
]).catch(() => {});

resize();
paint();
if (reduceMotion.matches) $('#reduced').hidden = false;
else play();
requestAnimationFrame(tick);
