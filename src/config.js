// Editable creative configuration. Everything the renderer draws comes from here.

export const palettes = {
  evergreen: {
    name: 'Evergreen',
    background: '#0e1615', ink: '#f1f0df', muted: '#8ea89f', accent: '#d8ff62', grid: '#1f2d2a'
  },
  ember: {
    name: 'Ember',
    background: '#15100c', ink: '#f6ebdd', muted: '#b9a189', accent: '#ff5e1a', grid: '#2a2019'
  },
  paper: {
    name: 'Paper',
    background: '#f1eee5', ink: '#151515', muted: '#6c675c', accent: '#2a4dff', grid: '#ddd8ca'
  }
};

// Output sizes per format. The renderer works in a fixed design space
// (1280 × 720 or 720 × 1280) and scales it to these pixels.
export const formats = {
  landscape: { width: 1920, height: 1080, label: '16:9' },
  portrait: { width: 1080, height: 1920, label: '9:16' }
};

export const config = {
  format: 'landscape',
  width: formats.landscape.width,
  height: formats.landscape.height,
  fps: 30,
  duration: 12,
  palette: 'evergreen',
  colors: palettes.evergreen,
  fonts: { display: 'Space Grotesk', mono: 'JetBrains Mono' },
  title: ['SIGNAL', 'FORM'],
  subtitle: 'A study in controlled motion',
  data: [38, 67, 51, 92, 73, 58, 84],
  // Scene boundaries in seconds. Wipes are centred on introEnd and orbitEnd.
  timings: { introEnd: 4, orbitEnd: 8, end: 12 }
};

// Build a full config for a format and palette, keeping everything else.
export function withOptions(base, { format, palette, width, height } = {}) {
  const f = format ?? base.format;
  const p = palette ?? base.palette;
  if (!formats[f]) throw Error(`Unknown format "${f}"`);
  if (!palettes[p]) throw Error(`Unknown palette "${p}"`);
  return {
    ...base,
    format: f,
    palette: p,
    colors: palettes[p],
    width: width ?? formats[f].width,
    height: height ?? formats[f].height
  };
}
