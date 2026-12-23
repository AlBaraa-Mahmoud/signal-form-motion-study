// Shared Node setup: load @napi-rs/canvas and register the bundled fonts so
// exports use exactly the same typefaces as the browser player.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// CANVAS_PACKAGE_ROOT lets an offline machine point at a pre-installed copy.
const require = createRequire(process.env.CANVAS_PACKAGE_ROOT
  ? `${process.env.CANVAS_PACKAGE_ROOT}/package.json`
  : import.meta.url);
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');

for (const [file, family] of [
  ['SpaceGrotesk-Medium.ttf', 'Space Grotesk'],
  ['SpaceGrotesk-Bold.ttf', 'Space Grotesk'],
  ['JetBrainsMono-Medium.ttf', 'JetBrains Mono']
]) {
  if (!GlobalFonts.registerFromPath(join(root, 'fonts', file), family)) throw Error(`Could not load fonts/${file}`);
}

export { createCanvas, root };
