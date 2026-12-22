import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from 'mp4-muxer';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget } from 'webm-muxer';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { zipSync } from 'fflate';

/* ================= utilities ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const uid = (p = 'l') => p + Math.random().toString(36).slice(2, 8);
const clone = (o) => JSON.parse(JSON.stringify(o));
const DEG = Math.PI / 180;
const isNum = (v) => typeof v === 'number' && isFinite(v);
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const k of kids) if (k != null) e.append(k);
  return e;
}
function fmtTime(t, fps) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60), f = Math.round((t % 1) * fps) % fps;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(f).padStart(2, '0')}`;
}
function hexToRgb(h) {
  h = String(h || '#000').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgbToHex = (r) => '#' + r.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const isColor = (v) => typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v);
const shortSrc = (s) => (!s ? '(empty)' : s.startsWith('data:') ? `embedded ${s.slice(5, s.indexOf(';'))} file` : s.length > 90 ? '…' + s.slice(-88) : s);

/* ================= easing ================= */
const EASE = {
  linear: (t) => t,
  hold: (t) => (t >= 1 ? 1 : 0),
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  expoOut: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  expoInOut: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2),
  back: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  elastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
  bounce: (t) => {
    const n1 = 7.5625, d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
};
const EASE_NAMES = Object.keys(EASE);
/* Custom curves: "cubic(x1,y1,x2,y2)" works anywhere an ease name does (CSS cubic-bezier semantics). */
const bezCache = new Map();
function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t, sy = (t) => ((ay * t + by) * t + cy) * t;
  const dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    let t = x;
    for (let i = 0; i < 8; i++) { const e = sx(t) - x; const d = dx(t); if (Math.abs(e) < 1e-6 || Math.abs(d) < 1e-6) break; t -= e / d; }
    t = clamp(t);
    return sy(t);
  };
}
function easeFn(name) {
  if (EASE[name]) return EASE[name];
  if (typeof name === 'string' && name.startsWith('cubic(')) {
    if (!bezCache.has(name)) { const a = name.slice(6, -1).split(',').map(Number); bezCache.set(name, a.length === 4 && a.every(isFinite) ? cubicBezier(...a) : EASE.inOut); }
    return bezCache.get(name);
  }
  return EASE.inOut;
}
const isEase = (n) => !!EASE[n] || (typeof n === 'string' && /^cubic\(\s*-?[\d.]+\s*,\s*-?[\d.]+\s*,\s*-?[\d.]+\s*,\s*-?[\d.]+\s*\)$/.test(n));

function mix(a, b, k) {
  if (isNum(a) && isNum(b)) return a + (b - a) * k;
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => mix(v, b[i] ?? v, k));
  if (isColor(a) && isColor(b)) { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(A.map((v, i) => v + (B[i] - v) * k)); }
  return k < 1 ? a : b;
}

/* Keyframe track value. Keys hold global times; the easing on key[i+1] shapes the segment arriving at it. */
function valueAt(layer, prop, t) {
  const k = layer.keys && layer.keys[prop];
  let v;
  if (!k || !k.length) v = layer.props[prop];
  else if (t <= k[0].t) v = k[0].v;
  else if (t >= k[k.length - 1].t) v = k[k.length - 1].v;
  else {
    let i = 0;
    while (i < k.length - 2 && t >= k[i + 1].t) i++;
    const a = k[i], b = k[i + 1];
    const u = (t - a.t) / Math.max(1e-6, b.t - a.t);
    v = mix(a.v, b.v, easeFn(b.ease)(clamp(u)));
  }
  const dr = layer.drive && layer.drive[prop];
  if (dr && typeof audioLevel === 'function') {
    const lvl = audioLevel(dr.source, t, dr.band);
    const amt = (dr.amount ?? 1) * lvl;
    if (isNum(v)) v = v + amt;
    else if (Array.isArray(v)) v = v.map((x) => x + amt);
  }
  return v;
}

/* ================= layer schema =================
   Each prop: P(key, label, kind, opts). kind: num | vec3 | color | text | area | select | bool | range | font | media | layer
   anim:true marks props that can carry keyframes. `unit` documents meaning for agents. */
const FONTS = ['Bebas Neue', 'Anton', 'Oswald', 'Archivo Black', 'Inter', 'Montserrat', 'Poppins', 'Space Grotesk', 'Bodoni Moda', 'Playfair Display', 'DM Serif Display', 'Merriweather', 'Satisfy', 'Caveat', 'Permanent Marker', 'JetBrains Mono', 'Unbounded', 'Titan One', 'Bungee', 'Pacifico', 'Bangers', 'Lobster', 'Shrikhand', 'Rubik Wet Paint', 'Cinzel', 'Cinzel Decorative', 'Monoton', 'Rye', 'Press Start 2P', 'DM Sans', 'Cormorant Garamond'];
const REVEALS = ['none', 'fade', 'rise', 'drop', 'slideLeft', 'slideRight', 'pop', 'blur', 'type', 'words', 'chars', 'charsPop', 'wipe', 'mask'];
const EXITS = ['none', 'fade', 'rise', 'drop', 'pop', 'blur', 'wipe'];
const SHAPES3D = ['box', 'roundedBox', 'sphere', 'torus', 'torusKnot', 'cylinder', 'cone', 'capsule', 'icosahedron', 'octahedron', 'ring', 'plane', 'text3d'];
const PARTICLE_SHAPES = ['circle', 'square', 'confetti', 'spark', 'star'];
const BLENDS = { normal: 'source-over', multiply: 'multiply', screen: 'screen', overlay: 'overlay', add: 'lighter', softLight: 'soft-light', hardLight: 'hard-light', colorDodge: 'color-dodge', colorBurn: 'color-burn', darken: 'darken', lighten: 'lighten', difference: 'difference', exclusion: 'exclusion', hue: 'hue', saturation: 'saturation', color: 'color', luminosity: 'luminosity' };
const MASK_MODES = ['alpha', 'alphaInvert', 'luma', 'lumaInvert'];
const TRANSITIONS = ['crossfade', 'dip', 'flash', 'push', 'whip', 'zoom', 'wipe', 'iris', 'glitch', 'leak', 'focus'];
const DIRS = ['left', 'right', 'up', 'down'];

const P = (key, label, kind, opts = {}) => ({ key, label, kind, ...opts });
const COMMON_2D_ANIM = [
  P('reveal', 'Reveal', 'select', { options: REVEALS }),
  P('revealDur', 'Reveal secs', 'num', { step: 0.05, min: 0 }),
  P('exit', 'Exit', 'select', { options: EXITS }),
  P('exitDur', 'Exit secs', 'num', { step: 0.05, min: 0 }),
];
const COMPOSITE_2D = ['Compositing', [
  P('blend', 'Blend mode', 'select', { options: Object.keys(BLENDS) }),
  P('parent', 'Parent', 'layer', { unit: 'id of a layer this one follows (move, scale, rotate, fade)' }),
  P('maskBy', 'Track matte', 'layer', { unit: 'id of a layer whose shape masks this one; that layer stops drawing on its own' }),
  P('maskMode', 'Matte mode', 'select', { options: MASK_MODES }),
  P('motionBlur', 'Motion blur', 'bool'),
]];
const TRANSFORM_2D = (extra = []) => ['Transform', [P('x', 'X (0–1)', 'num', { anim: true, step: 0.01, unit: 'fraction of frame width, layer center' }), P('y', 'Y (0–1)', 'num', { anim: true, step: 0.01, unit: 'fraction of frame height, layer center' }), ...extra, P('scale', 'Scale', 'num', { anim: true, step: 0.05 }), P('rotation', 'Rotation°', 'num', { anim: true, step: 1 }), P('opacity', 'Opacity', 'range', { anim: true, min: 0, max: 1, step: 0.01 })]];
const PARENT_3D = P('parent', 'Parent', 'layer', { unit: 'id of a 3D layer (shape, model or 3D null) this one is attached to' });

const SCHEMA = {
  camera: {
    label: 'Camera', color: 'var(--tav)', groups: [
      ['Shot', [P('position', 'Position', 'vec3', { anim: true, step: 0.1, unit: 'world units' }), P('target', 'Look at', 'vec3', { anim: true, step: 0.1 }), P('fov', 'Lens (FOV°)', 'num', { anim: true, step: 1, min: 5, max: 120 }), P('focalLength', 'Focal length mm', 'num', { anim: true, step: 1, min: 0, max: 600, unit: 'mm; 0 = use FOV. Overrides fov when set' }), P('sensor', 'Sensor mm', 'num', { step: 1, min: 4, max: 100, unit: 'sensor size along the longer frame side (Blender convention), 36 = full frame' }), P('roll', 'Roll°', 'num', { anim: true, step: 1 })]],
      ['Motion', [P('shake', 'Handheld', 'range', { anim: true, min: 0, max: 1, step: 0.01 }), P('orbit', 'Auto orbit °/s', 'num', { step: 1 })]],
      ['Depth of field', [P('dof', 'Depth of field', 'bool'), P('focus', 'Focus distance', 'num', { anim: true, step: 0.1, min: 0.1, unit: 'world units from camera' }), P('aperture', 'Blur amount', 'range', { anim: true, min: 0, max: 1, step: 0.01 }), P('fstop', 'f-stop', 'num', { anim: true, step: 0.1, min: 0, max: 64, unit: '0 = use Blur amount. With dof on, drives a physical circle of confusion from focal length, sensor and world.unitMeters' })]],
    ],
  },
  mesh: {
    label: '3D Shape', color: 'var(--t3d)', groups: [
      ['Object', [P('shape', 'Shape', 'select', { options: SHAPES3D }), P('text3d', '3D text', 'text', { unit: 'used when shape is text3d' }), P('depth3d', 'Text depth', 'num', { step: 0.02, min: 0.01 }), P('position', 'Position', 'vec3', { anim: true, step: 0.1 }), P('rotation', 'Rotation°', 'vec3', { anim: true, step: 1 }), P('scale', 'Scale', 'vec3', { anim: true, step: 0.05 }), P('spin', 'Spin °/s', 'vec3', { step: 1 }), P('float', 'Float', 'range', { min: 0, max: 1, step: 0.01 }), PARENT_3D]],
      ['Material', [P('color', 'Color', 'color', { anim: true }), P('texture', 'Image / video map', 'media'), P('textureRepeat', 'Map repeat', 'num', { step: 0.5, min: 0.1 }), P('normalMap', 'Normal map', 'media'), P('normalScale', 'Normal strength', 'num', { step: 0.1 }), P('roughnessMap', 'Roughness map', 'media'), P('metalnessMap', 'Metalness map', 'media'), P('emissiveMap', 'Emissive map', 'media'), P('aoMap', 'AO map', 'media'), P('aoMapIntensity', 'AO map strength', 'range', { min: 0, max: 1, step: 0.01 }), P('metalness', 'Metal', 'range', { anim: true, min: 0, max: 1, step: 0.01 }), P('roughness', 'Rough', 'range', { anim: true, min: 0, max: 1, step: 0.01 }), P('clearcoat', 'Clearcoat', 'range', { min: 0, max: 1, step: 0.01 }), P('clearcoatRoughness', 'Clearcoat rough', 'range', { min: 0, max: 1, step: 0.01 }), P('sheen', 'Sheen', 'range', { min: 0, max: 1, step: 0.01 }), P('sheenColor', 'Sheen color', 'color'), P('sheenRoughness', 'Sheen rough', 'range', { min: 0, max: 1, step: 0.01 }), P('transmission', 'Glass', 'range', { min: 0, max: 1, step: 0.01 }), P('emissive', 'Glow color', 'color', { anim: true }), P('emissiveIntensity', 'Glow', 'range', { anim: true, min: 0, max: 5, step: 0.05 }), P('opacity', 'Opacity', 'range', { anim: true, min: 0, max: 1, step: 0.01 }), P('wireframe', 'Wireframe', 'bool'), P('castShadow', 'Casts shadow', 'bool'), P('receiveShadow', 'Gets shadow', 'bool')]],
    ],
  },
  model: {
    label: '3D Model', color: 'var(--t3d)', groups: [
      ['Object', [P('src', 'File (.glb)', 'media'), P('position', 'Position', 'vec3', { anim: true, step: 0.1 }), P('rotation', 'Rotation°', 'vec3', { anim: true, step: 1 }), P('scale', 'Scale', 'vec3', { anim: true, step: 0.05 }), P('spin', 'Spin °/s', 'vec3', { step: 1 }), P('float', 'Float', 'range', { min: 0, max: 1, step: 0.01 }), P('opacity', 'Opacity', 'range', { anim: true, min: 0, max: 1, step: 0.01 }), P('fitSize', 'Fit to size', 'num', { step: 0.1, min: 0 }), P('animClip', 'Built-in anim', 'num', { step: 1, min: -1 }), P('castShadow', 'Casts shadow', 'bool'), PARENT_3D]],
    ],
  },
  group: {
    label: '3D Null', color: 'var(--t3d)', groups: [
      ['Null', [P('position', 'Position', 'vec3', { anim: true, step: 0.1 }), P('rotation', 'Rotation°', 'vec3', { anim: true, step: 1 }), P('scale', 'Scale', 'vec3', { anim: true, step: 0.05 }), P('spin', 'Spin °/s', 'vec3', { step: 1 }), P('float', 'Float', 'range', { min: 0, max: 1, step: 0.01 }), PARENT_3D]],
    ],
  },
  light: {
    label: 'Light', color: 'var(--tlight)', groups: [
      ['Light', [P('kind', 'Type', 'select', { options: ['directional', 'point', 'spot', 'ambient', 'hemisphere', 'rectArea'] }), P('color', 'Color', 'color', { anim: true }), P('groundColor', 'Ground color', 'color'), P('intensity', 'Intensity', 'num', { anim: true, step: 0.1, min: 0 }), P('position', 'Position', 'vec3', { anim: true, step: 0.1 }), P('target', 'Aims at', 'vec3', { step: 0.1 }), P('angle', 'Spot angle°', 'num', { step: 1, min: 1, max: 89 }), P('width', 'Area width', 'num', { anim: true, step: 0.1, min: 0.01, unit: 'rectArea only, world units' }), P('height', 'Area height', 'num', { anim: true, step: 0.1, min: 0.01, unit: 'rectArea only, world units' }), P('castShadow', 'Shadows', 'bool'), P('shadowSize', 'Shadow area', 'num', { step: 0.5, min: 0.5, unit: 'directional: half-width of the shadowed area around the target, world units. Smaller = sharper shadows' }), P('shadowRes', 'Shadow map px', 'num', { step: 512, min: 256, max: 4096 }), PARENT_3D]],
    ],
  },
  text: {
    label: 'Text', color: 'var(--t2d)', groups: [
      ['Text', [P('text', 'Text', 'area'), P('arc', 'Arc°', 'num', { step: 5, unit: 'bend the line along a circle: positive = rainbow, negative = smile, 0 = straight' }), P('font', 'Font', 'font'), P('weight', 'Weight', 'select', { options: ['100', '200', '300', '400', '500', '600', '700', '800', '900'] }), P('italic', 'Italic', 'bool'), P('uppercase', 'All caps', 'bool'), P('size', 'Size px', 'num', { anim: true, step: 2, min: 4, unit: 'px at 1080 short side' }), P('lineHeight', 'Line height', 'num', { step: 0.05 }), P('letterSpacing', 'Tracking px', 'num', { anim: true, step: 0.5 }), P('align', 'Align', 'select', { options: ['center', 'left', 'right'] }), P('maxWidth', 'Wrap width', 'range', { min: 0.1, max: 1, step: 0.01 })]],
      ['Style', [P('color', 'Color', 'color', { anim: true }), P('color2', 'Gradient to', 'color'), P('gradientAngle', 'Gradient angle°', 'num', { step: 5 }), P('highlight', 'Accent words', 'text', { unit: 'space or comma separated words drawn in the accent color' }), P('accentColor', 'Accent color', 'color'), P('stroke', 'Outline', 'color'), P('strokeWidth', 'Outline px', 'num', { step: 1, min: 0 }), P('shadow', 'Shadow', 'range', { min: 0, max: 1, step: 0.01 }), P('glow', 'Glow', 'range', { min: 0, max: 1, step: 0.01 }), P('bg', 'Box color', 'color'), P('bgOpacity', 'Box opacity', 'range', { min: 0, max: 1, step: 0.01 }), P('bgPad', 'Box padding px', 'num', { step: 2, min: 0 }), P('bgRadius', 'Box radius px', 'num', { step: 2, min: 0 })]],
      TRANSFORM_2D(),
      ['Animation', COMMON_2D_ANIM.concat([P('stagger', 'Stagger secs', 'num', { step: 0.01, min: 0, unit: 'delay between words / characters for words, chars, charsPop' })])],
      COMPOSITE_2D,
    ],
  },
  shape: {
    label: 'Shape', color: 'var(--t2d)', groups: [
      ['Shape', [P('kind', 'Kind', 'select', { options: ['rect', 'circle', 'line', 'triangle', 'gradientBar', 'ring', 'star'] }), P('color', 'Fill', 'color', { anim: true }), P('color2', 'Fill 2 (gradient)', 'color'), P('stroke', 'Outline', 'color'), P('strokeWidth', 'Outline px', 'num', { step: 1, min: 0 }), P('radius', 'Corner px', 'num', { step: 2, min: 0 }), P('progress', 'Draw progress', 'range', { anim: true, min: 0, max: 1, step: 0.01, unit: 'for ring/line: how much is drawn' })]],
      TRANSFORM_2D([P('w', 'Width (0–1)', 'num', { anim: true, step: 0.01 }), P('h', 'Height (0–1)', 'num', { anim: true, step: 0.01 })]),
      ['Animation', COMMON_2D_ANIM],
      COMPOSITE_2D,
    ],
  },
  image: {
    label: 'Image', color: 'var(--t2d)', groups: [
      ['Image', [P('src', 'Source', 'media'), P('fit', 'Fit', 'select', { options: ['width', 'cover', 'contain'] }), P('radius', 'Corner px', 'num', { step: 2, min: 0 }), P('shadow', 'Shadow', 'range', { min: 0, max: 1, step: 0.01 }), P('kenBurns', 'Ken Burns', 'range', { min: 0, max: 0.4, step: 0.01 })]],
      TRANSFORM_2D([P('w', 'Width (0–1)', 'num', { anim: true, step: 0.01 }), P('h', 'Height (cover/contain)', 'num', { anim: true, step: 0.01 })]),
      ['Light on subject', [P('lightColor', 'Light color', 'color', { unit: 'empty = off; for cutouts' }), P('shadeColor', 'Shade color', 'color'), P('lightDir', 'Light from°', 'num', { step: 5, unit: '0 = right, 90 = above, 180 = left' }), P('lightContrast', 'Contrast', 'range', { min: -0.5, max: 1, step: 0.01 }), P('gain', 'Brightness', 'range', { anim: true, min: 0, max: 4, step: 0.01 }), P('rimColor', 'Edge light color', 'color'), P('rim', 'Edge light', 'range', { anim: true, min: 0, max: 2, step: 0.01 }), P('dissolve', 'Blow away', 'range', { anim: true, min: 0, max: 1, step: 0.01 })]],
      ['Lens', [P('shake', 'Handheld', 'range', { anim: true, min: 0, max: 5, step: 0.05, unit: 'operator movement' }), P('blur', 'Defocus px', 'num', { anim: true, step: 1, min: 0, unit: 'px at 1080 wide' }), P('cleanBehind', 'Hide subject of', 'layer', { unit: 'id of a cutout layer: the subject is painted out of this picture, so the two can move apart' })]],
      ['Animation', COMMON_2D_ANIM],
      COMPOSITE_2D,
    ],
  },
  video: {
    label: 'Video', color: 'var(--t2d)', groups: [
      ['Clip', [P('src', 'Source', 'media', { unit: 'video file, or an image sequence pattern like render/mf.%04d.png' }), P('seqFps', 'Sequence fps', 'num', { step: 1, min: 0, unit: 'image sequences only; 0 = scene fps' }), P('seqFrames', 'Sequence frames', 'num', { step: 1, min: 0, unit: 'image sequences only; holds the last frame after this' }), P('offset', 'Source start s', 'num', { step: 0.1, min: 0 }), P('speed', 'Speed', 'num', { anim: true, step: 0.05, min: 0.05, max: 8, unit: 'keyframe it for speed ramps' }), P('volume', 'Volume', 'range', { anim: true, min: 0, max: 1, step: 0.01 }), P('fit', 'Fit', 'select', { options: ['cover', 'contain', 'width'] }), P('radius', 'Corner px', 'num', { step: 2, min: 0 })]],
      ['Chroma key', [P('chroma', 'Key color', 'color', { unit: 'empty = off; e.g. #00ff00 for green screen' }), P('chromaTol', 'Tolerance', 'range', { min: 0, max: 1, step: 0.01 }), P('chromaSoft', 'Softness', 'range', { min: 0, max: 1, step: 0.01 })]],
      TRANSFORM_2D([P('w', 'Width (0–1)', 'num', { anim: true, step: 0.01 }), P('h', 'Height (0–1)', 'num', { anim: true, step: 0.01 })]),
      ['Light on subject', [P('lightColor', 'Light color', 'color', { unit: 'empty = off; for cutouts' }), P('shadeColor', 'Shade color', 'color'), P('lightDir', 'Light from°', 'num', { step: 5, unit: '0 = right, 90 = above, 180 = left' }), P('lightContrast', 'Contrast', 'range', { min: -0.5, max: 1, step: 0.01 }), P('gain', 'Brightness', 'range', { anim: true, min: 0, max: 4, step: 0.01 }), P('rimColor', 'Edge light color', 'color'), P('rim', 'Edge light', 'range', { anim: true, min: 0, max: 2, step: 0.01 }), P('dissolve', 'Blow away', 'range', { anim: true, min: 0, max: 1, step: 0.01 })]],
      ['Lens', [P('shake', 'Handheld', 'range', { anim: true, min: 0, max: 5, step: 0.05, unit: 'operator movement' }), P('blur', 'Defocus px', 'num', { anim: true, step: 1, min: 0, unit: 'px at 1080 wide' }), P('cleanBehind', 'Hide subject of', 'layer', { unit: 'id of a cutout layer: the subject is painted out of this picture, so the two can move apart' })]],
      ['Animation', COMMON_2D_ANIM],
      COMPOSITE_2D,
    ],
  },
  captions: {
    label: 'Captions', color: 'var(--tav)', groups: [
      ['Cues', [P('srt', 'SRT / script', 'area', { unit: 'SRT cues, or plain lines spread over the layer' }), P('words', 'Word timings (JSON)', 'area', { unit: '[{"w":"word","s":0.1,"e":0.4}] seconds from layer start; overrides srt' }), P('style', 'Style', 'select', { options: ['karaoke', 'pop', 'box', 'plain', 'wordByWord'] }), P('wordsPerLine', 'Max words', 'num', { step: 1, min: 1 })]],
      ['Look', [P('font', 'Font', 'font'), P('weight', 'Weight', 'select', { options: ['400', '500', '600', '700', '800', '900'] }), P('uppercase', 'All caps', 'bool'), P('size', 'Size px', 'num', { step: 2, min: 8 }), P('color', 'Upcoming words', 'color'), P('pastColor', 'Spoken words', 'color'), P('activeColor', 'Active word', 'color'), P('emphasis', 'Emphasis words', 'text'), P('emphasisColor', 'Emphasis color', 'color'), P('stroke', 'Outline', 'color'), P('strokeWidth', 'Outline px', 'num', { step: 1, min: 0 }), P('boxColor', 'Active box', 'color'), P('bg', 'Back box', 'color'), P('bgOpacity', 'Back box opacity', 'range', { min: 0, max: 1, step: 0.01 }), P('y', 'Y (0–1)', 'num', { anim: true, step: 0.01 }), P('maxWidth', 'Wrap width', 'range', { min: 0.2, max: 1, step: 0.01 })]],
      COMPOSITE_2D,
    ],
  },
  lettering: {
    label: 'Lettering', color: 'var(--t2d)', groups: [
      ['Letters', [P('text', 'Text', 'textarea'), P('style', 'Material', 'select', { options: ['chrome', 'gold', 'glass', 'balloon', 'ice', 'lava', 'neon', 'holo', 'slime', 'brush', 'candy', 'comic'] }), P('anim', 'Entrance', 'select', { options: ['auto', 'none', 'slam', 'drop', 'rise', 'spin', 'bounce', 'wave', 'wipe', 'flicker', 'stretch', 'type'] }), P('animDur', 'Entrance s', 'num', { step: 0.05, min: 0.05 }), P('stagger', 'Per letter s', 'num', { step: 0.01, min: 0 }), P('exit', 'Exit', 'select', { options: ['none', 'fade', 'burst'] }), P('size', 'Size px', 'num', { step: 5, min: 10 }), P('maxWidth', 'Max width', 'range', { min: 0.1, max: 1.2, step: 0.01 }), P('font', 'Font', 'text', { unit: 'empty = the font that suits the material' }), P('weight', 'Weight', 'text'), P('upper', 'Capitals', 'select', { options: ['auto', 'yes', 'no'] }), P('tracking', 'Tracking', 'num', { step: 0.01 }), P('lineHeight', 'Line height', 'num', { step: 0.02 })]],
      ['Surface', [P('color', 'Color', 'color', { unit: 'empty = the material default' }), P('color2', 'Color 2', 'color'), P('depth', 'Depth px', 'num', { step: 1, min: -1, unit: '-1 = material default' }), P('sideColor', 'Side color', 'color'), P('shine', 'Light sweep', 'bool'), P('outline', 'Outline px', 'num', { step: 1, min: 0 }), P('outlineColor', 'Outline color', 'color'), P('shadow', 'Shadow', 'range', { min: 0, max: 1, step: 0.01 }), P('skew', 'Slant', 'num', { step: 0.02 })]],
      TRANSFORM_2D(),
      COMPOSITE_2D,
    ],
  },
  fx: {
    label: 'Effect', color: 'var(--t2d)', groups: [
      ['Effect', [P('effect', 'Effect', 'select', { options: ['cursor', 'prompt', 'zoom_through', 'kinetic', 'camcorder', 'punch', 'clones', 'orbit_cards', 'code', 'slice', 'layers', 'doodle', 'sticker', 'magazine', 'markup', 'keycaps', 'banknote', 'arcade', 'poster', 'timeline', 'impact', 'newspaper', 'tear', 'contact_sheet', 'collapse', 'old_film', 'countdown', 'dial', 'texts', 'blizzard', 'flood', 'portal', 'penthouse', 'green_screen', 'infinite_phone', 'neon_sign', 'spotlight', 'moon', 'rewind', 'freeze', 'shatter', 'sketch', 'cartoon', 'comic_page', 'tiny', 'hand_scan', 'world', 'time_stop', 'invisible', 'wall'] }), P('src', 'Footage', 'media'), P('cut', 'Cutout', 'media', { unit: 'transparent picture or sequence of the subject' }), P('offset', 'Source start s', 'num', { step: 0.1, min: 0 }), P('speed', 'Speed', 'num', { step: 0.05, min: 0.05 }), P('text', 'Words', 'textarea', { unit: 'JSON list; empty = built-in words' }), P('accent', 'Accent', 'color'), P('thumbs', 'Thumbnail times', 'text', { unit: 'seconds in the footage, comma separated' }), P('seqFps', 'Cutout fps', 'num', { step: 1, min: 0 }), P('heads', 'Head positions', 'text'), P('hands', 'Hand positions', 'text'), P('art', 'Drawings', 'text', { unit: 'pattern with * for cel or pencil' }), P('plate', 'Empty room', 'media')]],
      ['Frame', [P('scale', 'Scale', 'num', { anim: true, step: 0.05 }), P('shake', 'Handheld', 'range', { anim: true, min: 0, max: 8, step: 0.05 }), P('opacity', 'Opacity', 'range', { anim: true, min: 0, max: 1, step: 0.01 })]],
      COMPOSITE_2D,
    ],
  },
  set: {
    label: 'Virtual set', color: 'var(--t2d)', groups: [
      ['World', [P('kind', 'Place', 'select', { options: ['storm', 'orbit', 'inferno', 'desert', 'city', 'rain', 'embers', 'dust'], unit: 'rain, embers and dust are see-through: put them in front' }), P('events', 'Hits at s', 'text', { unit: 'up to 3 seconds from the layer start: lightning in storm and rain, explosions in inferno' }), P('power', 'Exposure', 'range', { anim: true, min: 0, max: 3, step: 0.01 }), P('clock', 'Start clock s', 'num', { step: 0.5 }), P('seed', 'Seed', 'num', { step: 1 }), P('detail', 'Detail', 'range', { min: 0.2, max: 1, step: 0.05, unit: 'share of full size; lower is faster' })]],
      ['Camera', [P('yaw', 'Turn°', 'num', { anim: true, step: 1 }), P('pitch', 'Look up°', 'num', { anim: true, step: 1 }), P('roll', 'Lean°', 'num', { anim: true, step: 1 }), P('fov', 'Field of view°', 'num', { anim: true, step: 1, min: 10, max: 120 }), P('zoom', 'Zoom', 'num', { anim: true, step: 0.05, min: 0.2 }), P('dolly', 'Travel', 'num', { anim: true, step: 0.1 }), P('shake', 'Handheld', 'range', { anim: true, min: 0, max: 8, step: 0.05 }), P('blur', 'Defocus px', 'num', { anim: true, step: 1, min: 0 }), P('opacity', 'Opacity', 'range', { anim: true, min: 0, max: 1, step: 0.01 })]],
      COMPOSITE_2D,
    ],
  },
  null: {
    label: '2D Null', color: 'var(--t2d)', groups: [TRANSFORM_2D()],
  },
  comp: {
    label: 'Composition', color: 'var(--sel)', groups: [
      ['Composition', [P('comp', 'Composition', 'comp', { unit: 'key in scene.comps' }), P('offset', 'Time offset s', 'num', { step: 0.1, unit: 'comp time at this layer start' }), P('speed', 'Speed', 'num', { step: 0.05, min: 0.05 }), P('loop', 'Loop', 'bool'), P('fit', 'Fit', 'select', { options: ['width', 'cover', 'contain'] }), P('radius', 'Corner px', 'num', { step: 2, min: 0 }), P('shadow', 'Shadow', 'range', { min: 0, max: 1, step: 0.01 })]],
      TRANSFORM_2D([P('w', 'Width (0–1)', 'num', { anim: true, step: 0.01 }), P('h', 'Height (cover/contain)', 'num', { anim: true, step: 0.01 })]),
      ['Lens', [P('shake', 'Handheld', 'range', { anim: true, min: 0, max: 5, step: 0.05, unit: 'operator movement' }), P('blur', 'Defocus px', 'num', { anim: true, step: 1, min: 0, unit: 'px at 1080 wide' }), P('cleanBehind', 'Hide subject of', 'layer', { unit: 'id of a cutout layer: the subject is painted out of this picture, so the two can move apart' })]],
      ['Animation', COMMON_2D_ANIM],
      COMPOSITE_2D,
    ],
  },
  particles: {
    label: 'Particles', color: 'var(--t2d)', groups: [
      ['Emitter', [P('shape', 'Particle', 'select', { options: PARTICLE_SHAPES }), P('burst', 'Burst count', 'num', { step: 10, min: 0, unit: 'particles fired at the layer start' }), P('rate', 'Per second', 'num', { step: 5, min: 0, unit: 'continuous emission' }), P('life', 'Life s', 'num', { step: 0.1, min: 0.05 }), P('x', 'X (0–1)', 'num', { anim: true, step: 0.01 }), P('y', 'Y (0–1)', 'num', { anim: true, step: 0.01 }), P('spread', 'Spread X', 'range', { min: 0, max: 1.2, step: 0.01 }), P('spreadY', 'Spread Y', 'range', { min: 0, max: 1.2, step: 0.01 }), P('angle', 'Direction°', 'num', { step: 5, unit: '-90 = up, 90 = down' }), P('angleSpread', 'Cone°', 'num', { step: 5, min: 0, max: 360 }), P('speed', 'Speed px/s', 'num', { step: 50, min: 0 }), P('gravity', 'Gravity', 'num', { step: 50 }), P('drag', 'Air drag', 'num', { step: 0.1, min: 0 }), P('wobble', 'Wobble', 'range', { min: 0, max: 1, step: 0.01 }), P('seed', 'Seed', 'num', { step: 1 })]],
      ['Look', [P('colors', 'Colors', 'text', { unit: 'comma separated hex colors' }), P('size', 'Size px', 'num', { step: 1, min: 1 }), P('sizeVar', 'Size variety', 'range', { min: 0, max: 1, step: 0.01 }), P('spin', 'Spin °/s', 'num', { step: 30 }), P('shrink', 'Shrink with age', 'bool'), P('fadeOut', 'Fade out', 'bool'), P('opacity', 'Opacity', 'range', { anim: true, min: 0, max: 1, step: 0.01 })]],
      COMPOSITE_2D,
    ],
  },
  audio: {
    label: 'Audio', color: 'var(--tav)', groups: [
      ['Audio', [P('src', 'Source', 'media'), P('offset', 'Source start s', 'num', { step: 0.1, min: 0 }), P('volume', 'Volume', 'range', { anim: true, min: 0, max: 1.5, step: 0.01 }), P('fadeIn', 'Fade in s', 'num', { step: 0.1, min: 0 }), P('fadeOut', 'Fade out s', 'num', { step: 0.1, min: 0 }), P('duckUnder', 'Duck under', 'layer', { unit: 'id of a voice audio layer; music dips while it plays' }), P('duckAmount', 'Duck amount', 'range', { min: 0, max: 1, step: 0.01 })]],
    ],
  },
};
const IS3D = (l) => l.type === 'mesh' || l.type === 'model' || l.type === 'light' || l.type === 'group';
const IS3D_TYPE = (t) => ['mesh', 'model', 'light', 'group', 'camera'].includes(t);
const IS2D_DRAWN = (l) => ['text', 'shape', 'image', 'video', 'captions', 'particles', 'comp', 'set', 'lettering', 'fx'].includes(l.type);

const DEFAULT_PROPS = {
  camera: { position: [0, 1.2, 8], target: [0, 0.6, 0], fov: 35, focalLength: 0, sensor: 36, roll: 0, shake: 0, orbit: 0, dof: false, focus: 8, aperture: 0.4, fstop: 0 },
  mesh: { shape: 'torusKnot', text3d: 'HELLO', depth3d: 0.18, position: [0, 0.8, 0], rotation: [0, 0, 0], scale: [1, 1, 1], spin: [0, 30, 0], float: 0, parent: '', color: '#e2553c', texture: '', textureRepeat: 1, normalMap: '', normalScale: 1, roughnessMap: '', metalnessMap: '', emissiveMap: '', aoMap: '', aoMapIntensity: 1, metalness: 0.3, roughness: 0.35, clearcoat: 0.4, clearcoatRoughness: 0.15, sheen: 0, sheenColor: '#ffffff', sheenRoughness: 0.6, transmission: 0, emissive: '#000000', emissiveIntensity: 0, opacity: 1, wireframe: false, castShadow: true, receiveShadow: true },
  model: { src: '', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], spin: [0, 0, 0], float: 0, opacity: 1, fitSize: 2, animClip: 0, castShadow: true, parent: '' },
  group: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], spin: [0, 0, 0], float: 0, parent: '' },
  light: { kind: 'directional', color: '#ffffff', groundColor: '#b9a68e', intensity: 2.5, position: [3, 6, 4], target: [0, 0, 0], angle: 30, width: 4, height: 4, castShadow: true, shadowSize: 9, shadowRes: 2048, parent: '' },
  text: { text: 'Your headline', arc: 0, font: 'Bebas Neue', weight: '400', italic: false, uppercase: false, size: 150, lineHeight: 0.95, letterSpacing: 0, align: 'center', maxWidth: 0.86, color: '#1d1b18', color2: '', gradientAngle: 90, highlight: '', accentColor: '#e2553c', stroke: '', strokeWidth: 0, shadow: 0, glow: 0, bg: '', bgOpacity: 1, bgPad: 24, bgRadius: 18, x: 0.5, y: 0.3, scale: 1, rotation: 0, opacity: 1, reveal: 'rise', revealDur: 0.6, exit: 'fade', exitDur: 0.35, stagger: 0.06, blend: 'normal', parent: '', maskBy: '', maskMode: 'alpha', motionBlur: true },
  shape: { kind: 'rect', color: '#e2553c', color2: '#f2a541', stroke: '', strokeWidth: 0, radius: 24, progress: 1, x: 0.5, y: 0.5, w: 0.5, h: 0.08, rotation: 0, scale: 1, opacity: 1, reveal: 'wipe', revealDur: 0.5, exit: 'fade', exitDur: 0.3, blend: 'normal', parent: '', maskBy: '', maskMode: 'alpha', motionBlur: true },
  image: { src: '', fit: 'width', radius: 24, shadow: 0.3, kenBurns: 0, x: 0.5, y: 0.5, w: 0.7, h: 0.4, rotation: 0, scale: 1, opacity: 1, lightColor: '', shadeColor: '', lightDir: 60, lightContrast: 0, gain: 1, rimColor: '#ffffff', rim: 0, dissolve: 0, shake: 0, blur: 0, cleanBehind: '', reveal: 'pop', revealDur: 0.5, exit: 'fade', exitDur: 0.3, blend: 'normal', parent: '', maskBy: '', maskMode: 'alpha', motionBlur: true },
  video: { src: '', seqFps: 0, seqFrames: 0, offset: 0, speed: 1, volume: 1, fit: 'cover', radius: 0, chroma: '', chromaTol: 0.35, chromaSoft: 0.15, x: 0.5, y: 0.5, w: 1, h: 1, rotation: 0, scale: 1, opacity: 1, lightColor: '', shadeColor: '', lightDir: 60, lightContrast: 0, gain: 1, rimColor: '#ffffff', rim: 0, dissolve: 0, shake: 0, blur: 0, cleanBehind: '', reveal: 'none', revealDur: 0.4, exit: 'none', exitDur: 0.3, blend: 'normal', parent: '', maskBy: '', maskMode: 'alpha', motionBlur: false },
  captions: { srt: '1\n00:00:00,500 --> 00:00:02,000\nCaptions go right here\n\n2\n00:00:02,000 --> 00:00:04,000\nevery word lights up', words: '', style: 'karaoke', wordsPerLine: 4, font: 'Montserrat', weight: '900', uppercase: true, size: 78, color: '#ffffff', pastColor: '#ffffff', activeColor: '#ffd34d', emphasis: '', emphasisColor: '#ff5a5f', stroke: '#111111', strokeWidth: 10, boxColor: '#e2553c', bg: '', bgOpacity: 0.7, y: 0.68, maxWidth: 0.86, blend: 'normal', parent: '', maskBy: '', maskMode: 'alpha', motionBlur: false },
  lettering: { text: 'MAKE IT\nMOVE', style: 'chrome', anim: 'auto', animDur: 0.5, stagger: 0.045, exit: 'none', size: 230, maxWidth: 0.92, font: '', weight: '', upper: 'auto', tracking: 0, lineHeight: 1.02, color: '', color2: '', depth: -1, sideColor: '', shine: false, outline: 0, outlineColor: '#ffffff', shadow: 0.7, skew: 0, x: 0.5, y: 0.3, scale: 1, rotation: 0, opacity: 1, blend: 'normal', parent: '', maskBy: '', maskMode: 'alpha', motionBlur: false },
  fx: { effect: 'sticker', brand: '', src: '', cut: '', offset: 0, speed: 1, text: '', accent: '#F43201', thumbs: '', seqFps: 0, heads: '', hands: '', art: '', plate: '', scale: 1, shake: 0, opacity: 1, blend: 'normal', parent: '', maskBy: '', maskMode: 'alpha', motionBlur: false },
  set: { kind: 'storm', events: '', power: 1, clock: 0, seed: 0, detail: 0.6, yaw: 0, pitch: 8, roll: 0, fov: 58, zoom: 1, dolly: 0, shake: 0, blur: 0, opacity: 1, blend: 'normal', parent: '', maskBy: '', maskMode: 'alpha', motionBlur: false },
  null: { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 },
  comp: { comp: '', offset: 0, speed: 1, loop: false, fit: 'width', radius: 0, shadow: 0, kenBurns: 0, x: 0.5, y: 0.5, w: 1, h: 1, scale: 1, rotation: 0, opacity: 1, shake: 0, blur: 0, cleanBehind: '', reveal: 'none', revealDur: 0.4, exit: 'none', exitDur: 0.3, blend: 'normal', parent: '', maskBy: '', maskMode: 'alpha', motionBlur: true },
  particles: { shape: 'confetti', burst: 140, rate: 0, life: 3, x: 0.5, y: 0.45, spread: 0.1, spreadY: 0, angle: -90, angleSpread: 70, speed: 1500, gravity: 1700, drag: 1.2, wobble: 0.3, seed: 7, colors: '#e2553c,#f2a541,#2f6fdb,#3c8d7a,#ffd34d', size: 22, sizeVar: 0.4, spin: 540, shrink: false, fadeOut: true, opacity: 1, blend: 'normal', parent: '', maskBy: '', maskMode: 'alpha', motionBlur: true },
  audio: { src: '', offset: 0, volume: 1, fadeIn: 0.3, fadeOut: 0.8, duckUnder: '', duckAmount: 0.6 },
};
const TYPE_NAMES = { camera: 'Camera', mesh: 'Shape', model: 'Model', group: '3D Null', light: 'Light', text: 'Text', shape: 'Shape', image: 'Image', video: 'Video', captions: 'Captions', set: 'Set', lettering: 'Lettering', fx: 'Effect', null: 'Null', particles: 'Particles', comp: 'Comp', audio: 'Audio' };
const VEC_PROPS = ['position', 'rotation', 'scale', 'spin', 'target'];
const animKeysOf = (type) => new Set(SCHEMA[type].groups.flatMap((g) => g[1]).filter((p) => p.anim).map((p) => p.key));

function makeLayer(type, props = {}, extra = {}) {
  const base = clone(DEFAULT_PROPS[type]);
  return { id: uid(type[0]), type, name: extra.name || TYPE_NAMES[type], visible: true, start: 0, end: null, props: Object.assign(base, props), keys: {}, ...extra };
}

function defaultSceneFields() {
  return {
    background: { type: 'gradient', color: '#f6efe4', color2: '#f3c9b4', angle: 160 },
    world: { exposure: 1, env: 'studio', hdri: '', hdriBackground: false, envIntensity: 1, fog: false, fogColor: '#f3d9c8', fogNear: 8, fogFar: 26, fogHeight: 4, volumetricFog: false, fogGlow: 0.5, lightShafts: false, sky: false, unrealOutput: 'alpha', floor: true, floorStyle: 'shadow', floorColor: '#efe2d3', floorShadow: 0.35, shadowSoftness: 0.5, softShadows: false, ao: 0, aoRadius: 0.5, hdrBloom: 0, hdrBloomThreshold: 1, toneMapping: 'aces', envRotation: 0, unitMeters: 1 },
    grade: { brightness: 1, contrast: 1, saturation: 1, hue: 0, temperature: 0, vignette: 0.15, grain: 0.04, bloom: 0, bloomThreshold: 0.75, bloomRadius: 1, chromatic: 0, sharpen: 0, lut: '', lutStrength: 1, fadeIn: 0, fadeOut: 0, fadeColor: '#000000', ...clone(CINEMA.GRADE_EXTRA) },
    motionBlur: { enabled: false, samples: 8, shutter: 0.5 },
  };
}

/* Fill gaps so hand-written or agent-written scenes always load. Ids are deterministic (type + index). */
function normalizeScene(s, { isComp = false } = {}) {
  s = clone(s || {});
  if (isComp && !s.background) s.background = { type: 'none' };
  if (isComp && !s.world) s.world = { floor: false };
  if (!isComp) {
    const comps = s.comps && typeof s.comps === 'object' ? s.comps : {};
    s.comps = {};
    for (const [id, c] of Object.entries(comps)) if (c && typeof c === 'object') s.comps[id] = normalizeScene(c, { isComp: true });
  } else delete s.comps;
  const v1Floor = s.version === 1 && !(s.world && 'floorStyle' in s.world);
  s.version = 2;
  s.name = s.name || 'Untitled';
  s.width = Math.max(16, Math.round((s.width || 1080) / 2) * 2);
  s.height = Math.max(16, Math.round((s.height || 1920) / 2) * 2);
  s.fps = s.fps || 30;
  s.duration = s.duration || 6;
  const d = defaultSceneFields();
  s.background = Object.assign(d.background, s.background || {});
  s.world = Object.assign(d.world, s.world || {});
  // v1 scenes: a solid floor was the default.
  if (v1Floor) s.world.floorStyle = 'solid';
  s.grade = Object.assign(d.grade, s.grade || {});
  s.motionBlur = Object.assign(d.motionBlur, s.motionBlur || {});
  s.fonts = Array.isArray(s.fonts) ? s.fonts.filter((f) => f && f.family && f.src) : [];
  s.markers = Array.isArray(s.markers) ? s.markers.filter((m) => m && isNum(+m.t)).map((m) => ({ t: +m.t, label: m.label || '' })).sort((a, b) => a.t - b.t) : [];
  s.transitions = Array.isArray(s.transitions) ? s.transitions.filter((x) => x && isNum(+x.t)).map((x) => ({ t: +x.t, dur: +x.dur || 0.5, type: TRANSITIONS.includes(x.type) ? x.type : 'crossfade', dir: DIRS.includes(x.dir) ? x.dir : 'left', color: isColor(x.color) ? x.color : '#000000', ...(x.live ? { live: true } : {}) })).sort((a, b) => a.t - b.t) : [];
  s.looks = Array.isArray(s.looks) ? s.looks.filter((x) => x && isNum(+x.t) && x.grade).map((x) => ({ t: +x.t, end: isNum(+x.end) ? +x.end : s.duration, name: x.name || '', grade: x.grade })).sort((a, b) => a.t - b.t) : [];
  if (!s.looks.length) delete s.looks;
  s.layers = Array.isArray(s.layers) ? s.layers : [];
  if (!s.layers.some((l) => l && l.type === 'camera')) s.layers.push({ type: 'camera', id: 'camera', name: 'Camera' });
  const seen = new Set(), counts = {};
  s.layers = s.layers.filter((l) => l && SCHEMA[l.type]).map((l) => {
    const base = makeLayer(l.type);
    const out = Object.assign(base, l, { props: Object.assign(base.props, l.props || {}), keys: l.keys || {} });
    counts[out.type] = (counts[out.type] || 0) + 1;
    let id = l.id ? String(l.id) : out.type + counts[out.type];
    while (seen.has(id)) id = id + '_' + (counts[out.type]++);
    seen.add(id); out.id = id;
    if (out.name == null) out.name = TYPE_NAMES[out.type];
    const is3 = IS3D_TYPE(out.type);
    const fix = (p, v) => {
      if (!VEC_PROPS.includes(p)) return v;
      if (is3) return isNum(v) ? [v, v, v] : v;
      return Array.isArray(v) ? (isNum(v[0]) ? v[0] : 0) : v;  // 2D rotation/scale are single numbers
    };
    for (const p of VEC_PROPS) if (p in out.props) out.props[p] = fix(p, out.props[p]);
    for (const [prop, arr] of Object.entries(out.keys)) {
      if (!Array.isArray(arr) || !arr.length) { delete out.keys[prop]; continue; }
      out.keys[prop] = arr.filter((k) => k && isNum(+k.t)).map((k) => ({ t: +k.t, v: fix(prop, k.v), ease: k.ease || 'inOut' })).sort((a, b) => a.t - b.t);
      if (!out.keys[prop].length) delete out.keys[prop];
    }
    if (out.drive && typeof out.drive !== 'object') delete out.drive;
    return out;
  });
  return s;
}

/* Reports everything an author (human or agent) probably got wrong. Never throws. */
function validateScene(raw, root = null) {
  const w = [];
  if (!raw || typeof raw !== 'object') return ['Scene is not a JSON object.'];
  root = root || raw;
  if (raw === root && raw.comps) {
    if (typeof raw.comps !== 'object' || Array.isArray(raw.comps)) w.push('"comps" must be an object of {id: composition}.');
    else for (const [cid, c] of Object.entries(raw.comps)) for (const m of validateScene(c, root)) w.push(`comps.${cid}: ${m}`);
  }
  const fams = new Set(FONTS.concat((root.fonts || []).map((f) => f && f.family).filter(Boolean)));
  const layers = Array.isArray(raw.layers) ? raw.layers : [];
  if (raw.layers && !Array.isArray(raw.layers)) w.push('"layers" must be an array.');
  const ids = new Map();
  layers.forEach((l, i) => {
    const where = `layers[${i}]${l && l.name ? ` "${l.name}"` : ''}`;
    if (!l || typeof l !== 'object') { w.push(`${where}: not an object.`); return; }
    if (!SCHEMA[l.type]) { w.push(`${where}: unknown type "${l.type}". Use one of: ${Object.keys(SCHEMA).join(', ')}.`); return; }
    if (l.id != null) { if (ids.has(String(l.id))) w.push(`${where}: duplicate id "${l.id}" (also layers[${ids.get(String(l.id))}]); it was renamed.`); else ids.set(String(l.id), i); }
    const known = DEFAULT_PROPS[l.type], anim = animKeysOf(l.type);
    for (const p of Object.keys(l.props || {})) if (!(p in known)) w.push(`${where}: unknown prop "${p}" for ${l.type}.`);
    for (const [p, arr] of Object.entries(l.keys || {})) {
      if (!(p in known)) w.push(`${where}: keys on unknown prop "${p}".`);
      else if (!anim.has(p)) w.push(`${where}: "${p}" cannot be keyframed; set props.${p} instead.`);
      if (!Array.isArray(arr)) { w.push(`${where}: keys.${p} must be an array of {t, v, ease}.`); continue; }
      for (const k of arr) if (k && k.ease && !isEase(k.ease)) w.push(`${where}: keys.${p} has unknown ease "${k.ease}". Use ${EASE_NAMES.join(', ')} or cubic(x1,y1,x2,y2).`);
    }
    const pr = l.props || {};
    if (pr.font && !fams.has(pr.font)) w.push(`${where}: font "${pr.font}" is not built in and not listed in scene.fonts.`);
    if (pr.reveal && !REVEALS.includes(pr.reveal)) w.push(`${where}: unknown reveal "${pr.reveal}".`);
    if (pr.exit && !EXITS.includes(pr.exit)) w.push(`${where}: unknown exit "${pr.exit}".`);
    if (pr.blend && !BLENDS[pr.blend]) w.push(`${where}: unknown blend "${pr.blend}".`);
    if (l.type === 'mesh' && pr.shape && !SHAPES3D.includes(pr.shape)) w.push(`${where}: unknown 3D shape "${pr.shape}".`);
    if (l.start != null && l.end != null && +l.end <= +l.start) w.push(`${where}: end (${l.end}) is not after start (${l.start}).`);
    if (l.type === 'comp' && !(root.comps && root.comps[pr.comp])) w.push(`${where}: composition "${pr.comp}" is not in scene.comps.`);
    if (l.type === 'captions' && pr.words) { try { const a = JSON.parse(pr.words); if (!Array.isArray(a)) throw 0; } catch { w.push(`${where}: props.words is not a JSON array of {w,s,e}.`); } }
  });
  const idSet = new Set(layers.map((l) => l && l.id).filter(Boolean).map(String));
  layers.forEach((l, i) => {
    if (!l || !l.props) return;
    for (const ref of ['parent', 'maskBy', 'duckUnder']) if (l.props[ref] && !idSet.has(String(l.props[ref]))) w.push(`layers[${i}]: ${ref} points at missing layer id "${l.props[ref]}".`);
    if (l.drive) for (const [p, dr] of Object.entries(l.drive)) if (!dr || !idSet.has(String(dr.source))) w.push(`layers[${i}]: drive.${p}.source must be an audio or video layer id.`);
  });
  for (const tr of raw.transitions || []) if (tr && tr.type && !TRANSITIONS.includes(tr.type)) w.push(`transition at ${tr.t}s: unknown type "${tr.type}". Use ${TRANSITIONS.join(', ')}.`);
  return w;
}

const layerEnd = (l, s) => (l.end == null ? s.duration : l.end);
const layerActive = (l, t, s) => l.visible !== false && t >= (l.start || 0) && t < layerEnd(l, s) + (t >= s.duration ? 1e-6 : 0);

/* ================= captions =================
   Returns chunks with times relative to the layer start. */
function parseTime(str) {
  const m = String(str).trim().match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/);
  if (!m) return parseFloat(str) || 0;
  return (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / Math.pow(10, m[4].length);
}
const capCache = new Map();
function parseCaptions(srt, wordsJson, span, wordsPerLine) {
  const key = srt + '|' + wordsJson + '|' + span + '|' + wordsPerLine;
  if (capCache.has(key)) return capCache.get(key);
  const per0 = Math.max(1, wordsPerLine || 99);
  let out = [];
  let timed = null;
  if (wordsJson && String(wordsJson).trim()) { try { const a = JSON.parse(wordsJson); if (Array.isArray(a)) timed = a.filter((x) => x && x.w != null).map((x) => ({ w: String(x.w), s: +x.s || 0, e: +(x.e ?? x.s) || 0 })); } catch {} }
  if (timed && timed.length) {
    // Word timestamps (e.g. Whisper): group into lines, breaking on punctuation, long pauses and the word limit.
    let cur = [];
    const flush = () => { if (cur.length) out.push({ start: cur[0].s, end: cur[cur.length - 1].e, words: cur }); cur = []; };
    timed.forEach((w, i) => {
      const prev = timed[i - 1];
      if (cur.length && (cur.length >= per0 || (prev && w.s - prev.e > 0.6))) flush();
      cur.push(w);
      if (/[.!?…]$/.test(w.w)) flush();
    });
    flush();
    for (let i = 0; i < out.length - 1; i++) if (out[i + 1].start - out[i].end < 0.35) out[i].end = out[i + 1].start;
  } else {
    let cues = [];
    if (/-->/.test(srt)) {
      for (const block of String(srt).replace(/\r/g, '').split(/\n\s*\n/)) {
        const lines = block.trim().split('\n');
        const ti = lines.findIndex((x) => x.includes('-->'));
        if (ti < 0) continue;
        const [a, b] = lines[ti].split('-->');
        const text = lines.slice(ti + 1).join(' ').trim();
        if (text) cues.push({ start: parseTime(a), end: parseTime(b), text });
      }
    } else {
      const lines = String(srt || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
      const total = lines.reduce((n, l) => n + l.split(/\s+/).length, 0) || 1;
      let t = 0.2;
      const sp = Math.max(0.5, span - 0.4);
      for (const l of lines) { const d = sp * l.split(/\s+/).length / total; cues.push({ start: t, end: t + d, text: l }); t += d; }
    }
    for (const c of cues) {
      const words = c.text.split(/\s+/).filter(Boolean);
      const n = Math.ceil(words.length / per0);
      const per = Math.ceil(words.length / Math.max(1, n));
      const chunks = [];
      for (let i = 0; i < words.length; i += per) chunks.push(words.slice(i, i + per));
      const weight = (w) => 1 + w.length * 0.25;
      const tw = words.reduce((n2, w) => n2 + weight(w), 0) || 1;
      let t = c.start;
      for (const ch of chunks) {
        const cw = ch.reduce((n2, w) => n2 + weight(w), 0);
        const dd = (c.end - c.start) * cw / tw;
        let wt = t;
        const ws = ch.map((w) => { const wd = dd * weight(w) / cw; const o = { w, s: wt, e: wt + wd }; wt += wd; return o; });
        out.push({ start: t, end: t + dd, words: ws });
        t += dd;
      }
    }
  }
  capCache.set(key, out);
  if (capCache.size > 50) capCache.delete(capCache.keys().next().value);
  return out;
}

/* Word timings from Whisper / whisper.cpp / WhisperX / Deepgram-style JSON, or our own [{w,s,e}]. */
function parseWordJson(txt) {
  const j = typeof txt === 'string' ? JSON.parse(txt) : txt;
  let arr = Array.isArray(j) ? j : j.words || (j.segments || []).flatMap((s) => s.words || []) || [];
  if (!arr.length && j.transcription) arr = j.transcription.flatMap((s) => s.tokens || []).map((t) => ({ word: t.text, start: (t.offsets || {}).from / 1000, end: (t.offsets || {}).to / 1000 }));
  if (!arr.length && j.results && j.results.channels) arr = j.results.channels[0].alternatives[0].words || [];
  const words = arr.map((w) => ({ w: String(w.word ?? w.w ?? w.text ?? w.punctuated_word ?? '').trim(), s: +(w.start ?? w.s), e: +(w.end ?? w.e) })).filter((w) => w.w && isFinite(w.s) && isFinite(w.e));
  if (!words.length) throw new Error('no word timings found');
  return words;
}

/* ================= templates ================= */
const TEMPLATES = {
  'Hero object reel': () => ({
    name: 'Hero object reel', width: 1080, height: 1920, fps: 30, duration: 6,
    background: { type: 'gradient', color: '#f7f1e8', color2: '#f2c4ae', angle: 165 },
    world: { floor: true, floorStyle: 'shadow', floorShadow: 0.3, fog: false },
    grade: { vignette: 0.18, grain: 0.035, bloom: 0.25, fadeIn: 0.25, fadeOut: 0.3, fadeColor: '#f7f1e8' },
    motionBlur: { enabled: true, samples: 8, shutter: 0.5 },
    layers: [
      makeLayer('text', { text: 'BUILT IN ONE AFTERNOON', size: 172, y: 0.17, color: '#1d1b18', highlight: 'ONE', accentColor: '#e2553c', reveal: 'words', stagger: 0.09 }, { id: 'headline', name: 'Headline', start: 0.3 }),
      makeLayer('text', { text: 'Motion graphics and 3D, rendered frame by frame', font: 'Inter', weight: '600', size: 46, y: 0.265, color: '#5d564c', reveal: 'fade', revealDur: 0.8, maxWidth: 0.7, lineHeight: 1.2 }, { id: 'subhead', name: 'Subhead', start: 1.0 }),
      makeLayer('shape', { kind: 'rect', color: '#1d1b18', x: 0.5, y: 0.87, w: 0.62, h: 0.065, radius: 70, reveal: 'pop' }, { id: 'cta_pill', name: 'CTA pill', start: 2.2 }),
      makeLayer('text', { text: 'battlelabs.co', font: 'Space Grotesk', weight: '700', size: 52, y: 0.87, color: '#ffffff', reveal: 'fade' }, { id: 'cta_text', name: 'CTA text', start: 2.4 }),
      makeLayer('mesh', { shape: 'torusKnot', position: [0, 1.1, 0], scale: [1.25, 1.25, 1.25], spin: [12, 40, 0], float: 0.5, color: '#e2553c', metalness: 0.55, roughness: 0.22, clearcoat: 1 }, { id: 'knot', name: 'Hero knot', keys: { scale: [{ t: 0, v: [0.001, 0.001, 0.001] }, { t: 0.9, v: [1.25, 1.25, 1.25], ease: 'back' }] } }),
      makeLayer('mesh', { shape: 'sphere', position: [-1.5, 0.35, 1.2], scale: [0.45, 0.45, 0.45], spin: [0, 0, 0], float: 0.8, color: '#f2a541', metalness: 0.1, roughness: 0.6 }, { id: 'orb', name: 'Orb', start: 0.6 }),
      makeLayer('mesh', { shape: 'icosahedron', position: [1.6, 2.4, -0.8], scale: [0.4, 0.4, 0.4], spin: [30, 50, 0], float: 0.6, color: '#2f6fdb', metalness: 0.2, roughness: 0.3 }, { id: 'gem', name: 'Gem', start: 0.9 }),
      makeLayer('light', { kind: 'directional', intensity: 2.6, position: [3, 7, 5] }, { id: 'key', name: 'Key light' }),
      makeLayer('light', { kind: 'hemisphere', color: '#fff6ec', groundColor: '#e9b59c', intensity: 1.1, castShadow: false }, { id: 'fill', name: 'Fill' }),
      makeLayer('light', { kind: 'point', color: '#ffb38a', intensity: 30, position: [-3, 2, 3], castShadow: false }, { id: 'rim', name: 'Warm rim' }),
      makeLayer('camera', { dof: false, focus: 9, aperture: 0.35 }, { id: 'camera', name: 'Camera', keys: { position: [{ t: 0, v: [0, 1.6, 10.5] }, { t: 6, v: [1.4, 1.3, 7.6], ease: 'inOut' }], target: [{ t: 0, v: [0, 1.0, 0] }, { t: 6, v: [0, 1.1, 0] }] } }),
    ],
  }),
  'Product spin': () => ({
    name: 'Product spin', width: 1080, height: 1350, fps: 30, duration: 5,
    background: { type: 'radial', color: '#f4f8fb', color2: '#c9d8e8' },
    world: { floor: true, floorStyle: 'shadow', floorShadow: 0.4, fog: false },
    grade: { vignette: 0.12, grain: 0.02, bloom: 0.15 },
    layers: [
      makeLayer('text', { text: 'NEW DROP', size: 120, y: 0.12, color: '#18324f', reveal: 'chars', stagger: 0.05 }, { id: 'title', name: 'Title', start: 0.2 }),
      makeLayer('text', { text: 'Swap the box for your GLB model', font: 'Inter', weight: '500', size: 40, y: 0.9, color: '#3f5671', reveal: 'rise' }, { id: 'caption', name: 'Caption', start: 0.8 }),
      makeLayer('mesh', { shape: 'roundedBox', position: [0, 1, 0], scale: [1.4, 1.9, 0.6], spin: [0, 72, 0], float: 0.3, color: '#18324f', metalness: 0.4, roughness: 0.25, clearcoat: 1 }, { id: 'product', name: 'Product' }),
      makeLayer('light', { kind: 'spot', intensity: 120, position: [2.5, 6, 4], angle: 35 }, { id: 'spot', name: 'Spot' }),
      makeLayer('light', { kind: 'hemisphere', color: '#ffffff', groundColor: '#9fb4cc', intensity: 1.2, castShadow: false }, { id: 'fill', name: 'Fill' }),
      makeLayer('camera', { position: [0, 1.6, 7], target: [0, 1, 0], fov: 32, dof: true, focus: 7, aperture: 0.3 }, { id: 'camera', name: 'Camera' }),
    ],
  }),
  'Caption reel': () => ({
    name: 'Caption reel', width: 1080, height: 1920, fps: 30, duration: 8,
    background: { type: 'gradient', color: '#fff3d6', color2: '#ffc8a8', angle: 200 },
    world: { floor: false },
    grade: { vignette: 0.1, grain: 0.03 },
    layers: [
      makeLayer('text', { text: 'STOP SCROLLING', size: 150, y: 0.14, color: '#1d1b18', reveal: 'pop', bg: '#ffffff', bgPad: 26, bgRadius: 20 }, { id: 'hook', name: 'Hook', start: 0 }),
      makeLayer('captions', { srt: 'This whole video was written as a scene file\nClaude edits the JSON and the frames render themselves\nText 3D and captions all in one timeline\nFollow for the build', style: 'box', emphasis: 'Claude, 3D', y: 0.62 }, { id: 'captions', name: 'Captions' }),
      makeLayer('mesh', { shape: 'sphere', position: [0, 1.2, 0], scale: [1.1, 1.1, 1.1], float: 0.6, color: '#ff8a5b', metalness: 0, roughness: 0.15, clearcoat: 1 }, { id: 'blob', name: 'Blob' }),
      makeLayer('light', { kind: 'directional', intensity: 2.2, position: [2, 5, 6] }, { id: 'key', name: 'Key' }),
      makeLayer('light', { kind: 'ambient', intensity: 0.8, castShadow: false }, { id: 'ambient', name: 'Ambient' }),
      makeLayer('camera', { position: [0, 1.2, 8], target: [0, 1.2, 0], shake: 0.25 }, { id: 'camera', name: 'Camera' }),
    ],
  }),
  'Kinetic type': () => ({
    name: 'Kinetic type', width: 1080, height: 1920, fps: 30, duration: 6,
    background: { type: 'solid', color: '#f4f1ea' },
    world: { floor: false },
    grade: { vignette: 0, grain: 0.03 },
    motionBlur: { enabled: true, samples: 8, shutter: 0.6 },
    transitions: [{ t: 2.4, dur: 0.5, type: 'whip', dir: 'left' }],
    layers: [
      makeLayer('text', { text: 'AI', size: 520, y: 0.33, color: '#e2553c', color2: '#f2a541', reveal: 'pop', revealDur: 0.5 }, { id: 'big', name: 'Big', start: 0.1, end: 2.4 }),
      makeLayer('text', { text: 'agents that ship', font: 'Bodoni Moda', italic: true, weight: '700', size: 120, y: 0.5, color: '#1d1b18', reveal: 'words', stagger: 0.12, exit: 'none' }, { id: 'line2', name: 'Line 2', start: 0.6, end: 2.4 }),
      makeLayer('text', { text: 'WHILE YOU SLEEP', size: 210, y: 0.5, color: '#1d1b18', reveal: 'charsPop', stagger: 0.03, maxWidth: 0.8 }, { id: 'line3', name: 'Line 3', start: 2.5, keys: { scale: [{ t: 2.5, v: 1 }, { t: 6, v: 1.15, ease: 'linear' }] } }),
      makeLayer('shape', { kind: 'gradientBar', color: '#e2553c', color2: '#f2a541', x: 0.5, y: 0.5, w: 1, h: 1, radius: 0, reveal: 'none', exit: 'none' }, { id: 'wash', name: 'Color wash', start: 2.4 }),
      makeLayer('camera', {}, { id: 'camera', name: 'Camera' }),
    ],
  }),
  'Blank 9:16': () => ({ name: 'Untitled', width: 1080, height: 1920, fps: 30, duration: 6, layers: [makeLayer('light', {}, { id: 'key', name: 'Key light' }), makeLayer('light', { kind: 'ambient', intensity: 0.6, castShadow: false }, { id: 'ambient', name: 'Ambient' })] }),
  'Blank 16:9': () => ({ name: 'Untitled', width: 1920, height: 1080, fps: 30, duration: 6, layers: [makeLayer('light', {}, { id: 'key', name: 'Key light' }), makeLayer('light', { kind: 'ambient', intensity: 0.6, castShadow: false }, { id: 'ambient', name: 'Ambient' })] }),
};

/* ================= scene document for agents =================
   `--schema` and MF.schema() return this. It is the authoritative description of the format. */
function schemaDoc() {
  return {
    format: 'Motion Foundry scene, version 2',
    notes: [
      'Times are seconds on the scene timeline. Layer keyframe times are also global seconds.',
      'layers[0] is the front-most layer. 2D and 3D layers interleave: a 3D shape listed below a text layer renders behind it, and above it renders in front.',
      '2D positions x/y are fractions of the frame (0.5,0.5 = center). Pixel sizes are at a 1080px short side and scale with resolution.',
      '3D positions are world units; the floor is y=0, camera default looks at (0,0.6,0) from z=8.',
      'world atmosphere (Unreal renders): fog/fogColor/fogNear/fogFar also drive Unreal exponential height fog; fogHeight (world units, how high the fog reaches before thinning), volumetricFog (fog that catches light, needed for visible beams), fogGlow (0-1 how strongly lights scatter in volumetric fog), lightShafts (sun beams from directional lights), sky (Unreal sky atmosphere, plate output only), unrealOutput "alpha" (transparent 3D that composites under the 2D) or "plate" (opaque full frame: fog and sky fill the background, goes under everything). The Motion Foundry preview shows the fog color and distance only; volumetrics, shafts and sky appear in the Unreal render.',
      'world look (Motion Foundry renderer, all opt-in): softShadows true = contact-hardening soft shadows whose penumbra follows shadowSoftness (0-1); ao 0-2 = ambient occlusion strength with aoRadius in world units; hdrBloom 0-2 = bloom computed on linear HDR light before tone mapping, hdrBloomThreshold in scene-linear units (1 = diffuse white); toneMapping aces|agx|reinhard|cineon|linear|none; envRotation degrees turns the environment light (studio or HDRI); unitMeters = metres per world unit, used by the camera f-stop depth of field. Lights of kind rectArea are soft rectangular sources (width/height, aimed at target); they light standard materials but cast no shadows. Mesh map slots normalMap/roughnessMap/metalnessMap/emissiveMap/aoMap share textureRepeat with the colour map.',
      'Media src accepts https:// URLs, data: URLs, absolute paths (C:/...), or paths relative to the scene file (desktop app).',
      'An ease is one of the names below or cubic(x1,y1,x2,y2). The ease on a key shapes the motion arriving at that key.',
      'drive: {prop: {source: audioLayerId, amount, band: "bass"|"mid"|"high"|"all"}} adds the audio level x amount to a numeric prop.',
      'Use explicit ids. Renders are deterministic for a given file.',
    ],
    scene: {
      name: 'string', width: 'px (even)', height: 'px (even)', fps: 'number', duration: 'seconds',
      background: defaultSceneFields().background, world: defaultSceneFields().world, grade: defaultSceneFields().grade, motionBlur: defaultSceneFields().motionBlur,
      fonts: '[{family, src, weight?, style?}] extra font files (woff2/ttf/otf)',
      markers: '[{t, label}]',
      transitions: `[{t, dur, type: ${TRANSITIONS.join('|')}, dir: ${DIRS.join('|')}, color}] cut point t; outgoing layers end at t, incoming start at t`,
      looks: '[{t, end, name, grade: {...}}] optional per-shot finishing: between t and end these grade fields replace scene.grade; blended across transitions',
      layers: '[layer] front to back',
      comps: '{id: composition} nested compositions: each has name, width, height, fps, duration, background (default none = transparent), world, layers. Place one with a layer of type "comp" whose props.comp is the id. Comps can contain 3D and other comps (4 levels).',
    },
    layer: { id: 'string, unique', type: Object.keys(SCHEMA).join('|'), name: 'string', visible: 'bool', start: 'seconds', end: 'seconds or null (= scene end)', props: '{...}', keys: '{prop: [{t, v, ease}]}', drive: '{prop: {source, amount, band}}' },
    types: Object.fromEntries(Object.entries(SCHEMA).map(([k, v]) => [k, {
      label: v.label,
      props: Object.fromEntries(v.groups.flatMap((g) => g[1]).map((p) => [p.key, { kind: p.kind, default: DEFAULT_PROPS[k][p.key], animatable: !!p.anim, ...(p.options ? { options: p.options } : {}), ...(p.unit ? { unit: p.unit } : {}), ...(p.min != null ? { min: p.min } : {}), ...(p.max != null ? { max: p.max } : {}) }])),
    }])),
    easings: EASE_NAMES.concat(['cubic(x1,y1,x2,y2)']),
    fonts: FONTS,
    cinema: { looks: CINEMA.LOOKS, lenses: CINEMA.LENSES, lights: CINEMA.LIGHTS, footageMoves: Object.fromEntries(Object.entries(CINEMA.MOVES).map(([k, m]) => [k, m.about])), cameraMoves3d: Object.keys(CINEMA.RIGS), lightRigs3d: Object.keys(CINEMA.LIGHT_RIGS), filmCommand: 'node desktop/film.mjs help' },
    reveals: REVEALS, exits: EXITS, blends: Object.keys(BLENDS), maskModes: MASK_MODES, transitions: TRANSITIONS, shapes3d: SHAPES3D,
  };
}
