// Small, dependency-free timing toolkit. All functions are pure.

export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;

// Progress of an animation that starts at `start` and lasts `duration` seconds.
export const progress = (t, start, duration) => clamp((t - start) / duration);

export const smoothstep = v => {
  v = clamp(v);
  return v * v * (3 - 2 * v);
};

// CSS-style cubic-bezier(x1, y1, x2, y2): solve x(u) = time, then sample y(u).
export function cubicBezier(x1, y1, x2, y2) {
  const curve = (u, a, b) => 3 * (1 - u) * (1 - u) * u * a + 3 * (1 - u) * u * u * b + u * u * u;
  return v => {
    v = clamp(v);
    if (v === 0 || v === 1) return v;
    let lo = 0, hi = 1;
    for (let i = 0; i < 28; i++) {
      const u = (lo + hi) / 2;
      if (curve(u, x1, x2) < v) lo = u; else hi = u;
    }
    return curve((lo + hi) / 2, y1, y2);
  };
}

export const ease = {
  // Fast attack, long soft settle. Used for every entrance.
  out: cubicBezier(0.16, 1, 0.3, 1),
  // Symmetric and decisive. Used for scene wipes.
  inOut: cubicBezier(0.76, 0, 0.24, 1),
  // Gentle, for secondary drift such as rotation.
  standard: cubicBezier(0.4, 0, 0.2, 1)
};

// Lock moving text to its exact rest position once the remaining travel is
// below half an output pixel. This removes subpixel shimmer at the end of an
// eased entrance without rounding (and stepping) the motion on the way in.
export const settle = (distance, p, pixelScale) => {
  const remaining = distance * (1 - p);
  return Math.abs(remaining) * pixelScale < 0.5 ? 0 : remaining;
};
