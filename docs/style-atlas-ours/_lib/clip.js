// Shared setup for our three.js style clips. Each clip page calls clip({duration, setup, frame}).
// setup(ctx) builds the scene (may be async); frame(t, ctx) poses everything for time t (seconds) and returns
// nothing; clip() then renders through ctx.composer if set, else renderer.render. Fully deterministic in t.
import * as THREE from 'three';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';

export const q = new URLSearchParams(location.search);
export const W = +q.get('w') || 720, H = +q.get('h') || 1280;

export const ease = {
  inOut: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)),
  out: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3)),
  in: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x),
};
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const seg = (t, a, b) => clamp01((t - a) / (b - a));
// Deterministic pseudo-random from an integer seed.
export const rand = (s) => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function loadFont(name = 'helvetiker_bold') {
  return new Promise((res, rej) => new FontLoader().load(`./_lib/fonts/${name}.typeface.json`, res, undefined, rej));
}

export function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  t.anisotropy = 8;
  return t;
}

export function clip({ duration, fps = 30, setup, frame }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, W / H, 0.05, 200);
  const ctx = { THREE, renderer, scene, camera, W, H, composer: null };
  const ready = Promise.resolve(setup(ctx)).then(() => { draw(0); return true; });
  function draw(t) { frame(t, ctx); if (ctx.composer) ctx.composer.render(); else renderer.render(scene, camera); }
  window.__mf = { duration, fps, ready, seek: draw };
  // Live preview when opened in a normal browser tab with ?play
  if (q.has('play')) ready.then(() => { const t0 = performance.now(); const loop = () => { draw(((performance.now() - t0) / 1000) % duration); requestAnimationFrame(loop); }; loop(); });
}
