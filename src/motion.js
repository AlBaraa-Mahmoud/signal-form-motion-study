// SIGNAL / FORM renderer.
//
// draw(ctx, frame, config) is a pure function of the frame number: no wall
// clock, no random state, no DOM. The browser player and the offline MP4
// exporter call the same function, so a frame looks the same wherever it is
// sampled, in any order.

import { config as defaults } from './config.js';
import { clamp, progress, ease, settle } from './easing.js';

export { ease };

const WIPE = 0.42; // half-length of each scene wipe, in seconds

export const SCENES = [
  { id: 'receive', number: '01', name: 'Receive', caption: 'Receive the signal' },
  { id: 'transform', number: '02', name: 'Transform', caption: 'Shape the system' },
  { id: 'resolve', number: '03', name: 'Resolve', caption: 'Resolve the form' }
];

export const frameCount = c => Math.round(c.duration * c.fps);

export function designSpace(c) {
  const portrait = c.height > c.width;
  return portrait ? { W: 720, H: 1280, portrait } : { W: 1280, H: 720, portrait };
}

export function validate(c) {
  const dims = [c.width, c.height, c.fps, c.duration];
  if (!dims.every(v => Number.isFinite(v) && v > 0)) throw Error('Width, height, fps and duration must be positive numbers');
  if (c.width % 2 || c.height % 2 || !Number.isInteger(c.fps) || !Number.isInteger(c.duration * c.fps)) {
    throw Error('Use even dimensions, an integer fps and a whole number of frames');
  }
  const ratio = c.width / c.height;
  if (Math.abs(ratio - 16 / 9) > 0.01 && Math.abs(ratio - 9 / 16) > 0.01) throw Error('Use a 16:9 or 9:16 frame');
  if (!Array.isArray(c.data) || c.data.length < 3 || c.data.length > 10 ||
      !c.data.every(v => Number.isFinite(v) && v >= 0 && v <= 100)) {
    throw Error('Data needs 3 to 10 values from 0 to 100');
  }
  if (!Array.isArray(c.title) || c.title.length !== 2 || !c.title.every(s => typeof s === 'string' && s.length)) {
    throw Error('Title needs two non-empty lines');
  }
  for (const key of ['background', 'ink', 'muted', 'accent', 'grid']) {
    if (typeof c.colors?.[key] !== 'string') throw Error(`Missing colour "${key}"`);
  }
  const { introEnd: a, orbitEnd: b, end } = c.timings;
  if (!(a >= 2.5 && b >= a + 2.5 && end >= b + 2.5 && end === c.duration)) {
    throw Error('Scenes need at least 2.5 seconds each, in order, ending at the duration');
  }
}

// Positions for every element, in design-space units, per orientation.
export function layout(c) {
  const { W, H, portrait } = designSpace(c);
  if (!portrait) {
    const m = 64;
    return {
      W, H, portrait, m,
      grid: { x0: 64, x1: 1216, dx: 96, y0: 80, y1: 656, dy: 96 },
      stage: { x: 64, y: 80, w: 1152, h: 524 },
      hud: { top: 44, track: 621, caption: 656, right: 1216, short: false },
      label: 120,
      intro: {
        title: [{ y: 318, size: 190, maxW: 760 }, { y: 464, size: 146, maxW: 560 }],
        wave: { x: 684, y: 418, step: 14, bars: 36, width: 5, scale: 1 },
        sub: { y: 547, size: 20 }, tag: { y: 581, size: 13 }
      },
      orbit: {
        head: [{ y: 250, size: 64 }, { y: 320, size: 64 }], meta: { y: 376, size: 13 }, body: { y: 414, size: 19 },
        cx: 914, cy: 346, r: 176, squash: 0.64, offset: 12, readout: { x: 744, y: 584 }
      },
      chart: {
        head: [{ y: 236, size: 72 }, { y: 312, size: 72 }], meta: { y: 362, size: 13 },
        x: 688, w: 528, base: 541, max: 345, index: 571,
        lock: [{ y: 492, size: 30 }, { y: 532, size: 18 }, { y: 566, size: 12 }]
      }
    };
  }
  const m = 56;
  return {
    W, H, portrait, m,
    grid: { x0: 56, x1: 664, dx: 76, y0: 100, y1: 1164, dy: 76 },
    stage: { x: 56, y: 100, w: 608, h: 1000 },
    hud: { top: 64, track: 1118, caption: 1160, right: 664, short: true },
    label: 154,
    intro: {
      title: [{ y: 420, size: 200, maxW: 612 }, { y: 566, size: 156, maxW: 440 }],
      wave: { x: 64, y: 762, step: 17, bars: 36, width: 6, scale: 1.45 },
      sub: { y: 948, size: 28 }, tag: { y: 990, size: 16 }
    },
    orbit: {
      head: [{ y: 286, size: 68 }, { y: 360, size: 68 }], meta: { y: 414, size: 15 }, body: { y: 454, size: 24 },
      cx: 360, cy: 744, r: 238, squash: 0.62, offset: 15, readout: { x: 56, y: 1050 }
    },
    chart: {
      head: [{ y: 276, size: 76 }, { y: 356, size: 76 }], meta: { y: 410, size: 15 },
      x: 56, w: 608, base: 900, max: 380, index: 932,
      lock: [{ y: 1002, size: 36 }, { y: 1044, size: 22 }, { y: 1078, size: 14 }]
    }
  };
}

// Which scene is on screen at time t (switches at the middle of each wipe).
export function sceneAt(t, c) {
  const { introEnd: a, orbitEnd: b } = c.timings;
  return t < a ? 0 : t < b ? 1 : 2;
}

export function draw(ctx, frame, c = defaults) {
  const t = frame / c.fps;
  const L = layout(c);
  const { W, H } = L;
  const k = c.width / W; // output pixels per design unit
  const C = c.colors;
  const { introEnd: a, orbitEnd: b, end } = c.timings;

  const font = (kind, weight, size) =>
    kind === 'mono'
      ? `${weight} ${size}px "${c.fonts.mono}", ui-monospace, Menlo, Consolas, monospace`
      : `${weight} ${size}px "${c.fonts.display}", "Helvetica Neue", Arial, sans-serif`;

  const text = (s, x, y, { size = 16, color = C.ink, kind = 'display', weight = 500, align = 'left' } = {}) => {
    ctx.font = font(kind, weight, size);
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  };

  const line = (x, y, X, Y, color = C.grid, width = 1) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(X, Y);
    ctx.stroke();
  };

  // A single line of text that rises into a mask. Moves while entering,
  // then locks in place (see settle).
  const rise = (local, s, x, y, opts, delay = 0, dur = 1.0) => {
    const p = ease.out(progress(local, delay, dur));
    if (p <= 0) return;
    let size = opts.size ?? 16;
    if (opts.weight === 700) {
      size = fitSize(s, size, W - 2 * L.m - 4);
      opts = { ...opts, size };
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 6, y - size * 1.05, W, size * 1.38);
    ctx.clip();
    ctx.globalAlpha *= clamp(p * 3);
    text(s, x, y + settle(size * 0.9, p, k), opts);
    ctx.restore();
  };

  // Per-character staggered reveal for the hero title.
  const chars = (local, s, x, y, size, color, start, stagger, dur) => {
    ctx.save();
    ctx.font = font('display', 700, size);
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.rect(x - size * 0.1, y - size * 0.86, W, size * 0.98);
    ctx.clip();
    for (let i = 0; i < s.length; i++) {
      const p = ease.out(progress(local, start + i * stagger, dur));
      if (p <= 0) continue;
      const cx = x + ctx.measureText(s.slice(0, i)).width;
      ctx.fillText(s[i], cx, y + settle(size * 0.92, p, k));
    }
    ctx.restore();
  };

  const fitSize = (s, size, maxW, weight = 700) => {
    ctx.font = font('display', weight, size);
    const w = ctx.measureText(s).width;
    return w > maxW ? Math.floor(size * maxW / w) : size;
  };

  // ---------- scenes ----------

  const sceneLabel = (local, i) => {
    const s = SCENES[i];
    rise(local, `${s.number} / ${s.name.toUpperCase()}`, L.m, L.label,
      { size: L.portrait ? 15 : 13, color: C.accent, kind: 'mono' }, 0.05, 0.8);
  };

  const receive = local => {
    const I = L.intro;
    sceneLabel(local, 0);
    const [l1, l2] = I.title;
    chars(local, c.title[0], L.m - 4, l1.y, fitSize(c.title[0], l1.size, l1.maxW), C.ink, 0.15, 0.055, 1.15);
    chars(local, c.title[1], L.m, l2.y, fitSize(c.title[1], l2.size, l2.maxW), C.accent, 0.42, 0.06, 1.15);

    // Signal bars: two summed sines, revealed from the centre outwards.
    const w = I.wave;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < w.bars; i++) {
      const fromCentre = Math.abs(i - (w.bars - 1) / 2);
      const enter = ease.out(progress(local, 0.55 + fromCentre * 0.028, 0.9));
      if (enter <= 0) continue;
      const amp = (20 + 16 * Math.sin(i * 0.5 + t * 2.7) + 9 * Math.sin(i * 0.19 - t * 1.6)) * w.scale * enter;
      const x = w.x + i * w.step;
      line(x, w.y - Math.max(amp, 1.5), x, w.y + Math.max(amp, 1.5), C.accent, w.width);
    }
    ctx.restore();

    rise(local, c.subtitle, L.m + 4, I.sub.y, { size: I.sub.size, color: C.muted }, 0.85);
    rise(local, 'INPUT → PATTERN → MEANING', L.m + 4, I.tag.y,
      { size: I.tag.size, color: C.muted, kind: 'mono' }, 0.97);
  };

  const transform = local => {
    const O = L.orbit;
    sceneLabel(local, 1);
    rise(local, 'Order from', L.m, O.head[0].y, { size: O.head[0].size, weight: 700 }, 0.0);
    rise(local, 'oscillation.', L.m, O.head[1].y, { size: O.head[1].size, weight: 700 }, 0.1);
    rise(local, 'PHASE / FREQUENCY / AMPLITUDE', L.m + 4, O.meta.y,
      { size: O.meta.size, color: C.muted, kind: 'mono' }, 0.24);
    rise(local, 'A deterministic field, shaped in time.', L.m + 4, O.body.y,
      { size: O.body.size, color: C.ink }, 0.32);

    const grow = ease.out(progress(local, 0.05, 1.6));
    const phase = local * 0.52 + 0.82 * ease.out(progress(local, 0, 1.7));
    const spin = -0.35 + 0.36 * ease.standard(progress(local, 0, 3.2));
    const contour = (j, u) => {
      const radius = (O.r + 24 * (O.r / 176) * Math.sin(u * 3 + phase * 1.3 + j * 0.22)) * grow;
      return [Math.cos(u) * radius, Math.sin(u) * radius * O.squash + (j - 7) * O.offset * grow];
    };
    ctx.save();
    ctx.translate(O.cx, O.cy);
    ctx.rotate(spin);
    ctx.lineJoin = 'round';
    for (let j = 0; j < 15; j++) {
      const lead = j % 4 === 0;
      ctx.strokeStyle = lead ? C.accent : C.muted;
      ctx.globalAlpha = lead ? 1 : 0.55 + 0.3 * Math.sin(j * 0.7);
      ctx.lineWidth = lead ? 2.4 : 1;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const [x, y] = contour(j, (i / 180) * Math.PI * 2);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
    // A tracer runs along the middle accent contour, with a fading trail.
    ctx.globalAlpha = 1;
    const tracer = ease.out(progress(local, 0.6, 0.6));
    if (tracer > 0) {
      for (let s = 10; s >= 0; s--) {
        const u = (local - 0.6) * 1.35 - s * 0.045;
        const [x, y] = contour(8, u);
        ctx.globalAlpha = tracer * (1 - s / 11);
        ctx.fillStyle = C.accent;
        ctx.beginPath();
        ctx.arc(x, y, (s === 0 ? 6 : 4 - s * 0.25) * (L.portrait ? 1.2 : 1), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    const readoutIn = ease.out(progress(local, 0.5, 0.8));
    if (readoutIn > 0) {
      ctx.save();
      ctx.globalAlpha *= readoutIn;
      const r = O.readout, size = L.portrait ? 15 : 13;
      const amp = 24 * (0.85 + 0.15 * Math.sin(phase * 1.3));
      text(`PHASE ${phase.toFixed(2).padStart(5, '0')}`, r.x, r.y, { size, color: C.accent, kind: 'mono' });
      text(`FREQ 3.00   AMP ${amp.toFixed(1)}`, r.x, r.y + size * 1.9, { size, color: C.muted, kind: 'mono' });
      ctx.restore();
    }
  };

  const resolve = local => {
    const R = L.chart;
    sceneLabel(local, 2);
    rise(local, 'Make it', L.m, R.head[0].y, { size: R.head[0].size, weight: 700 }, 0.0);
    rise(local, 'mean something.', L.m, R.head[1].y, { size: R.head[1].size, weight: 700 }, 0.1);
    rise(local, 'NORMALISED INPUT / 0–100', L.m + 4, R.meta.y,
      { size: R.meta.size, color: C.muted, kind: 'mono' }, 0.22);

    const n = c.data.length, gap = R.w / n, barW = gap * 0.6;
    const peak = c.data.indexOf(Math.max(...c.data));
    const baseIn = ease.out(progress(local, 0.1, 0.9));
    line(R.x, R.base + 0.5, R.x + R.w * baseIn, R.base + 0.5, C.muted, 1);
    const labelSize = L.portrait ? 22 : 18, indexSize = L.portrait ? 14 : 12;
    c.data.forEach((v, i) => {
      const p = ease.out(progress(local, 0.25 + i * 0.085, 1.5));
      if (p <= 0) return;
      const target = (v / 100) * R.max;
      const h = target - settle(target, p, k);
      const x = R.x + i * gap, centre = x + barW / 2;
      ctx.fillStyle = i === peak ? C.accent : C.muted;
      ctx.globalAlpha = i === peak ? 1 : 0.78;
      ctx.fillRect(x, R.base - h, barW, h);
      ctx.globalAlpha = clamp(p * 4);
      text(String(Math.round(v * p)).padStart(2, '0'), centre, R.base - h - 14,
        { size: labelSize, color: C.ink, kind: 'mono', align: 'center' });
      text(String(i + 1).padStart(2, '0'), centre, R.index,
        { size: indexSize, color: C.muted, kind: 'mono', align: 'center' });
      ctx.globalAlpha = 1;
    });

    const [a1, a2, a3] = R.lock;
    rise(local, `${c.title[0]} / ${c.title[1]}`, L.m + 4, a1.y, { size: a1.size, color: C.accent, weight: 700 }, 0.35);
    rise(local, 'Built from rules. Directed with intent.', L.m + 4, a2.y, { size: a2.size }, 0.43);
    rise(local, 'AN ORIGINAL MOTION STUDY', L.m + 4, a3.y, { size: a3.size, color: C.muted, kind: 'mono' }, 0.51);
  };

  const scenes = [receive, transform, resolve, () => {}];
  const starts = [0, a, b, end];

  // ---------- compose ----------

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(k, c.height / H);
  ctx.fillStyle = C.background;
  ctx.fillRect(0, 0, W, H);

  const G = L.grid;
  for (let x = G.x0; x <= G.x1 + 0.1; x += G.dx) line(x + 0.5, G.y0 - 16, x + 0.5, G.y1);
  for (let y = G.y0; y <= G.y1 + 0.1; y += G.dy) line(G.x0, y + 0.5, G.x1, y + 0.5);

  // Wipe between scene i and i+1, centred on each boundary. The outro wipes
  // to an empty stage so the last frame meets frame 0 and the loop is seamless.
  const S = L.stage;
  const boundaries = [a, b, end - WIPE];
  let from = 0, wipe = null;
  for (let i = 0; i < boundaries.length; i++) {
    const centre = boundaries[i];
    if (t >= centre + WIPE) from = i + 1;
    else if (t > centre - WIPE) { from = i; wipe = clamp((t - (centre - WIPE)) / (2 * WIPE)); break; }
    else break;
  }

  const region = (x, y, w, h, fn) => {
    if (w <= 0 || h <= 0) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    fn();
    ctx.restore();
  };
  const run = i => () => scenes[i](t - starts[i]);

  if (wipe === null) {
    region(0, 0, W, H, run(from));
  } else {
    // A solid accent shutter of fixed width crosses the stage. Behind it is
    // the next scene, ahead of it the current one.
    const band = L.portrait ? 72 : 64;
    const travel = ease.inOut(wipe) * ((L.portrait ? S.h : S.w) + band);
    if (!L.portrait) {
      // Left to right across the stage.
      const xl = Math.min(S.x + travel, S.x + S.w), xt = Math.max(S.x + travel - band, S.x);
      region(xl, 0, W - xl, H, run(from));
      region(0, 0, xt, H, run(from + 1));
      ctx.fillStyle = C.accent;
      ctx.fillRect(xt, S.y, xl - xt, S.h);
    } else {
      // Bottom to top, the direction a thumb scrolls.
      const yl = Math.max(S.y + S.h - travel, S.y), yt = Math.min(S.y + S.h - travel + band, S.y + S.h);
      region(0, 0, W, yl, run(from));
      region(0, yt, W, H - yt, run(from + 1));
      ctx.fillStyle = C.accent;
      ctx.fillRect(S.x, yl, S.w, yt - yl);
    }
  }

  // ---------- HUD ----------
  const hud = L.hud, hudSize = L.portrait ? 14 : 12;
  text('S/F — MOTION SYSTEMS', L.m, hud.top, { size: hudSize, color: C.muted, kind: 'mono' });
  text(hud.short ? 'EXP 001' : 'EXPERIMENT 001 / SYNTHETIC DATA', hud.right, hud.top,
    { size: hudSize, color: C.muted, kind: 'mono', align: 'right' });

  // Progress track in three segments, one per scene.
  const segGap = 8, trackW = hud.right - L.m;
  const lengths = [a, b - a, end - b];
  let sx = L.m;
  lengths.forEach((len, i) => {
    const w = (trackW - segGap * 2) * (len / end);
    const fill = clamp((t - starts[i]) / len);
    line(sx, hud.track, sx + w, hud.track, C.grid, 2);
    if (fill > 0) line(sx, hud.track, sx + w * fill, hud.track, C.accent, 2);
    sx += w + segGap;
  });

  const scene = sceneAt(t, c);
  text(SCENES[scene].caption.toUpperCase(), L.m, hud.caption, { size: hudSize, color: C.muted, kind: 'mono' });
  const secs = Math.floor(frame / c.fps), ff = frame % c.fps;
  text(`${String(secs).padStart(2, '0')}:${String(ff).padStart(2, '0')}  ${c.fps} FPS`, hud.right, hud.caption,
    { size: hudSize, color: C.muted, kind: 'mono', align: 'right' });

  ctx.restore();
}
