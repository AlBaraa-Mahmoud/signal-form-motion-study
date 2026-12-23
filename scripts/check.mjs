// Automated checks for the renderer. Run with: npm test
import assert from 'node:assert/strict';
import { createCanvas } from './canvas.mjs';
import { config, formats, palettes, withOptions } from '../src/config.js';
import { draw, validate, layout, frameCount, sceneAt } from '../src/motion.js';

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log(`PASS  ${name}`); };

for (const format of Object.keys(formats)) {
  // Render at half size to keep the checks quick.
  const c = withOptions(config, { format, width: formats[format].width / 2, height: formats[format].height / 2 });
  validate(c);
  const canvas = createCanvas(c.width, c.height), ctx = canvas.getContext('2d');
  const png = f => { draw(ctx, f, c); return canvas.toBuffer('image/png'); };
  const pixels = (f, cfg = c) => { draw(ctx, f, cfg); return ctx.getImageData(0, 0, c.width, c.height).data; };
  const L = layout(c), s = c.width / L.W;
  const crop = (f, x, y, w, h) => { draw(ctx, f, c); return Buffer.from(ctx.getImageData(Math.round(x * s), Math.round(y * s), Math.round(w * s), Math.round(h * s)).data); };
  const last = frameCount(c) - 1;

  check(`${format}: same frame is identical whatever order it is sampled in`, () => {
    const a = png(177); png(20); png(301);
    assert.deepEqual(png(177), a);
  });

  check(`${format}: the three scenes look different`, () => {
    assert.equal(sceneAt(2, c), 0); assert.equal(sceneAt(6, c), 1); assert.equal(sceneAt(10, c), 2);
    const [a, b, d] = [png(60), png(180), png(300)];
    assert.notDeepEqual(a, b); assert.notDeepEqual(b, d); assert.notDeepEqual(a, d);
  });

  check(`${format}: data drives the chart`, () => {
    const changed = structuredClone(c); changed.data[3] = 12;
    assert.notDeepEqual(Buffer.from(pixels(320)), Buffer.from(pixels(320, changed)));
  });

  check(`${format}: every frame near a boundary renders`, () => {
    for (const f of [0, 1, 107, 108, 119, 120, 121, 132, 239, 240, 241, 330, 340, last]) png(f);
  });

  check(`${format}: the loop is seamless (last frame matches frame 0 outside the HUD)`, () => {
    const S = L.stage;
    const a = crop(0, S.x, S.y, S.w, S.h), b = crop(last, S.x, S.y, S.w, S.h);
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]);
    assert.ok(diff / a.length < 1.5, `mean channel difference ${(diff / a.length).toFixed(2)}`);
  });

  check(`${format}: headings hold perfectly still once settled (no shimmer)`, () => {
    const [t1] = L.intro.title, [h1] = L.orbit.head, [r1] = L.chart.head;
    assert.deepEqual(crop(52, L.m - 8, t1.y - t1.size, 500, t1.size * 1.1), crop(70, L.m - 8, t1.y - t1.size, 500, t1.size * 1.1));
    assert.deepEqual(crop(170, L.m - 8, h1.y - h1.size, 300, h1.size * 1.2), crop(190, L.m - 8, h1.y - h1.size, 300, h1.size * 1.2));
    assert.deepEqual(crop(290, L.m - 8, r1.y - r1.size, 260, r1.size * 1.2), crop(310, L.m - 8, r1.y - r1.size, 260, r1.size * 1.2));
  });
}

check('every palette renders', () => {
  for (const palette of Object.keys(palettes)) {
    const c = withOptions(config, { palette, width: 640, height: 360 });
    const canvas = createCanvas(c.width, c.height);
    draw(canvas.getContext('2d'), 200, c);
  }
});

check('bad configurations are rejected', () => {
  assert.throws(() => validate({ ...config, width: 1279 }));
  assert.throws(() => validate({ ...config, width: 1200, height: 1200 }));
  assert.throws(() => validate({ ...config, data: [NaN, 1, 2] }));
  assert.throws(() => validate({ ...config, data: [1, 2] }));
  assert.throws(() => validate({ ...config, title: ['ONLY'] }));
  assert.throws(() => validate({ ...config, timings: { introEnd: 6, orbitEnd: 7, end: 12 } }));
  assert.throws(() => withOptions(config, { format: 'square' }));
});

console.log(`\n${passed} checks passed`);
