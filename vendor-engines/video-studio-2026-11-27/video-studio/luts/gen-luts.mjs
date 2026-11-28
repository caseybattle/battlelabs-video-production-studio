// Deterministic show-LUT generator. `node luts/gen-luts.mjs` rewrites every luts/<id>.cube from the table below.
// A LUT is pure maths on the params, so the same params always give the same file. Change a look's grade here, never by hand.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const N = 33;
// lift/gamma/gain per channel [r,g,b]; contrast 0..1 (S-curve mix); sat multiplier; split-tone tints added to shadows/highlights.
// Optional: mid = tint weighted (4l(1-l))^2, i.e. midtones only, gone by the highlights; gamut = channel ceiling (0..1): tints go in
// first, then sat is capped per pixel so no channel is pushed past the ceiling or below 0 (never below sat 1), which keeps
// near-white neutral and unclipped and stops sat crushing the blue out of saturated brights.
export const LUTS = {
  // 2026-11-19: was gain [1.04,1,0.98] + high [0.04,0.02,-0.02], flat sat 1.28: white tile 246,243,240 -> 255,249,230 (cream, red clipped),
  // #FFC93C -> 255,208,16. Warmth moved to the midtones, sat gamut-capped: white -> 249,245,242, #FFC93C -> 255,206,62.
  'wp-candy-01': { lift: [0.02, 0.0, 0.03], gamma: [1.05, 1.0, 1.0], gain: [1.0, 1.0, 1.0], contrast: 0.18, sat: 1.28, shadow: [0.03, 0.0, 0.06], high: [0.0, 0.0, 0.0], mid: [0.04, 0.01, 0.0], gamut: 0.975 },
  'noir-gold-01': { lift: [0.0, 0.0, 0.01], gamma: [0.92, 0.9, 0.86], gain: [1.06, 0.98, 0.84], contrast: 0.45, sat: 0.55, shadow: [-0.01, 0.0, 0.03], high: [0.07, 0.04, -0.05] },
  // heat-synthwave: gentle S, violet shadows, warm highs, sat 1.12 gamut-capped so neon never clips.
  'heat-synth-01': { lift: [0.0, 0.0, 0.015], gamma: [1.0, 0.98, 1.0], gain: [1.02, 1.0, 0.98], contrast: 0.22, sat: 1.12, shadow: [0.02, 0.0, 0.05], high: [0.03, 0.01, -0.02], gamut: 0.98 },
  'clean-neutral-01': { lift: [0.01, 0.01, 0.01], gamma: [1.0, 1.0, 1.0], gain: [1.0, 1.0, 1.0], contrast: 0.08, sat: 1.04, shadow: [0.0, 0.0, 0.01], high: [0.0, 0.0, 0.0] },
};

const clamp = (v) => Math.min(1, Math.max(0, v));
const scurve = (x) => x * x * (3 - 2 * x);

export function grade(rgb, p) {
  let c = rgb.map((x, i) => {
    x = x + (scurve(x) - x) * p.contrast;
    x = p.gain[i] * Math.pow(clamp(x + p.lift[i] * (1 - x)), 1 / p.gamma[i]);
    return x;
  });
  const luma = (v) => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  let l = luma(c);
  const tint = (i) => p.shadow[i] * (1 - l) ** 2 + p.high[i] * l ** 2 + (p.mid ? p.mid[i] * (4 * l * (1 - l)) ** 2 : 0);
  if (!p.gamut) return c.map((x, i) => clamp(l + (x - l) * p.sat + tint(i)));
  c = c.map((x, i) => clamp(x + tint(i)));
  l = luma(c);
  let s = p.sat;
  for (const x of c) if (x > l) s = Math.min(s, Math.max(1, (p.gamut - l) / (x - l))); else if (x < l) s = Math.min(s, Math.max(1, l / (l - x)));
  return c.map((x) => clamp(l + (x - l) * s));
}

export function cube(id, p) {
  const lines = [`TITLE "${id}"`, `LUT_3D_SIZE ${N}`, 'DOMAIN_MIN 0 0 0', 'DOMAIN_MAX 1 1 1'];
  // .cube order: red varies fastest, then green, then blue.
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    lines.push(grade([r / (N - 1), g / (N - 1), b / (N - 1)], p).map((v) => v.toFixed(6)).join(' '));
  }
  return lines.join('\n') + '\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  for (const [id, p] of Object.entries(LUTS)) {
    fs.writeFileSync(path.join(dir, `${id}.cube`), cube(id, p));
    console.log(`wrote luts/${id}.cube`);
  }
}
