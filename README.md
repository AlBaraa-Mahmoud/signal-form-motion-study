# Signal / Form

A 12-second, code-driven motion study by **Albaraa Mahmoud**: kinetic type, an oscillating orbital field and a data-led resolve. It plays live in the browser and exports to MP4 from the same code.

**[Open the live player](https://albaraa-mahmoud.github.io/signal-form-motion-study/)** · [MP4 16:9](renders/signal-form-landscape.mp4) · [MP4 9:16](renders/signal-form-portrait.mp4)

| 16:9 | 9:16 |
| --- | --- |
| ![Landscape frame](renders/signal-form-landscape-poster.png) | <img src="renders/signal-form-portrait-poster.png" alt="Portrait frame" width="240"> |

## The piece

| Time | Scene | Motion |
| --- | --- | --- |
| 0–4s | Receive | Title letters rise through a mask one by one on `cubic-bezier(0.16, 1, 0.3, 1)`. A waveform of two summed sines opens from its centre. |
| 4–8s | Transform | A fixed-width accent shutter wipes to fifteen orbital contours driven by phase, frequency and amplitude, with a tracer running along the field. |
| 8–12s | Resolve | Bars grow in a tight stagger with counters that land on their values. The peak value takes the accent. A last wipe clears the stage so the loop is seamless. |

Both formats are laid out on their own, not cropped: 16:9 wipes left to right, 9:16 wipes bottom to top with larger type for phones. Three palettes are included: Evergreen, Ember and Paper.

## The player

- Play, pause and scrub, with scene markers you can jump to.
- Switch between 16:9 and 9:16 and between palettes. The page theme follows the palette, and the choice is kept in the URL (for example `?format=portrait&palette=ember`).
- Save the current frame as a full-size PNG (1920 × 1080 or 1080 × 1920).
- Keyboard: <kbd>Space</kbd> play or pause, <kbd>←</kbd> <kbd>→</kbd> one frame, <kbd>Shift</kbd> + arrow one second, <kbd>Home</kbd> back to the start.
- Sharp on high-density screens, paused when the tab is hidden or the player is off screen.
- With reduced motion turned on, the study starts paused on a still frame and only plays when asked.

## How it works

`draw(ctx, frame, config)` in [`src/motion.js`](src/motion.js) draws one frame from its number alone. There is no clock, random state or DOM inside it, so any frame can be sampled in any order and comes out the same. The browser player and the exporter both call it.

- [`src/config.js`](src/config.js): copy, data, timings, palettes and output sizes.
- [`src/easing.js`](src/easing.js): cubic-bezier solver, named curves and `settle()`, which locks moving text to its rest position once less than half an output pixel of travel remains. That removes the shimmer at the tail of an ease without stepping the motion on the way in.
- [`src/player.js`](src/player.js): the web player.
- [`scripts/render.mjs`](scripts/render.mjs): MP4 export.
- [`scripts/check.mjs`](scripts/check.mjs): automated checks.
- [`fonts/`](fonts): Space Grotesk and JetBrains Mono under the SIL Open Font License, bundled so the browser and the export use the same type.

## Run it

Requires Node.js 20+, Python 3 for the preview server, and FFmpeg on your PATH for export.

```sh
npm install
npm run preview          # http://localhost:8080
npm test                 # 14 checks
npm run render           # both formats into renders/
node scripts/render.mjs --format portrait --palette ember
```

The exporter renders each frame with `@napi-rs/canvas`, streams PNGs to FFmpeg with backpressure, and encodes H.264 (CRF 18, yuv420p, fast start). Each format is exactly 360 frames at 30 fps. A full custom config can be passed with `--config path/to/config.json`.

## Edit it

Change `src/config.js`:

- `title`, `subtitle`: two short title lines and a subtitle. Long titles scale down to fit.
- `data`: 3 to 10 values from 0 to 100. They drive the bar heights, counters and which bar is highlighted.
- `timings`: scene boundaries in seconds, at least 2.5 seconds per scene.
- `palettes`: add your own with `background`, `ink`, `muted`, `accent` and `grid`.
- `formats`: output sizes. Any even 16:9 or 9:16 size works.

## Checks

`npm test` renders both formats and checks that random access is repeatable, the three scenes differ, data changes the chart, every boundary frame renders, the last frame meets frame 0, settled headings are pixel-identical from frame to frame, every palette renders, and bad configs are rejected.

## Credits

Design and direction by Albaraa Mahmoud, built with AI assistance on the code. Fonts: [Space Grotesk](https://github.com/floriankarsten/space-grotesk) and [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), SIL Open Font License 1.1.
