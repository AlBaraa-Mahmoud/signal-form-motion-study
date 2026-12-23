// Export MP4s by sampling draw() at exact frames and piping PNGs to FFmpeg.
//
//   node scripts/render.mjs                      both formats, default palette
//   node scripts/render.mjs --format portrait    one format
//   node scripts/render.mjs --palette ember      another palette
//   node scripts/render.mjs --config my.json     a full custom config
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { parseArgs } from 'node:util';
import { createCanvas } from './canvas.mjs';
import { config, formats, withOptions } from '../src/config.js';
import { draw, validate, frameCount } from '../src/motion.js';

const { values: args } = parseArgs({
  options: {
    format: { type: 'string', default: 'all' },
    palette: { type: 'string' },
    config: { type: 'string' },
    out: { type: 'string', default: 'renders' }
  }
});

const base = args.config ? JSON.parse(await readFile(args.config, 'utf8')) : config;
const list = args.format === 'all' ? Object.keys(formats) : [args.format];
await mkdir(args.out, { recursive: true });

for (const format of list) {
  const c = withOptions(base, { format, palette: args.palette });
  validate(c);
  const name = `signal-form-${format}${args.palette ? `-${args.palette}` : ''}`;
  const file = `${args.out}/${name}.mp4`;
  const canvas = createCanvas(c.width, c.height), ctx = canvas.getContext('2d');
  const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(c.fps), '-vcodec', 'png', '-i', 'pipe:0',
    '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file],
  { stdio: ['pipe', 'inherit', 'inherit'] });
  let pipeError;
  ff.stdin.on('error', e => { pipeError = e; });
  const finished = new Promise((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', code => code === 0 ? resolve() : reject(Error(`FFmpeg exited with ${code}`)));
  });
  finished.catch(() => {});
  const total = frameCount(c), posterFrame = Math.round(c.fps * 3);
  for (let frame = 0; frame < total; frame++) {
    if (pipeError) throw pipeError;
    draw(ctx, frame, c);
    const png = canvas.toBuffer('image/png');
    if (frame === posterFrame) await writeFile(`${args.out}/${name}-poster.png`, png);
    if (!ff.stdin.write(png)) await once(ff.stdin, 'drain');
    if (frame % c.fps === 0) process.stdout.write(`\r${format}: ${frame / c.fps}/${c.duration}s`);
  }
  ff.stdin.end();
  await finished;
  await writeFile(`${args.out}/${name}.json`, JSON.stringify(c, null, 2) + '\n');
  console.log(`\r${format}: wrote ${total} frames → ${file}`);
}
