// film.json -> ordinary Motion Foundry scenes. Pure: no files are read here, so it is easy to test.
import { createRequire } from 'node:module';
export const C = createRequire(import.meta.url)('./cinema.js');

const r4 = (x) => Math.round(x * 1e4) / 1e4;
const num = (x, d) => (Number.isFinite(+x) && x !== null && x !== '' ? +x : d);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ADD = ['halation', 'streak', 'edgeBlur', 'chromatic', 'vignette', 'distortion'];

export function cutOf(shot) {
  const c = shot.cut;
  if (!c || c === 'hard') return null;
  const o = typeof c === 'string' ? { type: c } : { ...c };
  if (o.type === 'hard') return null;
  return { type: o.type, dur: num(o.dur, C.T_DUR[o.type] || 0.4), dir: o.dir || 'left', color: o.color };
}
export function moveOf(shot) {
  const m = shot.move || 'static';
  return typeof m === 'string' ? { name: m, amount: 1 } : { amount: 1, ...m };
}
export const speedOf = (shot) => {
  const r = shot.ramp ? (typeof shot.ramp === 'string' ? C.RAMPS[shot.ramp] : shot.ramp) : null;
  return { ramp: r, mean: r ? C.rampMean(r) : num(shot.speed, 1) };
};
const FX_GRADE = { contrast: 1.05, saturation: 1.05, grain: 0.012 };   // effects carry their own look
export const setOf = (shot) => (!shot.set ? null : typeof shot.set === 'string' ? { name: shot.set } : shot.set);
export const framingZoom = (shot) => num(shot.zoom, C.FRAMING[shot.framing] ?? 1);

/* Resolves the shot list against the clock. Lengths are whole frames, so shots and sound cannot drift apart. */
export function timeline(film) {
  const fps = film.fps || 30; let f = 0;
  return film.shots.map((s, i) => {
    const { mean } = speedOf(s), len = s.src ? (num(s.out, 0) - num(s.in, 0)) / mean : num(s.dur, 2);
    const n = Math.max(1, Math.round((s.dur && s.src && s.out == null ? num(s.dur) : len) * fps)), x = { i, id: s.id || `s${String(i + 1).padStart(2, '0')}`, shot: s, f0: f, n, t0: f / fps, t1: (f + n) / fps, dur: n / fps, cut: i ? cutOf(s) : null };
    f += n; return x;
  });
}
/* A beat is a run of shots joined by transitions; hard cuts are the boundaries, so each beat can be rendered alone. */
export function beats(film) {
  const out = [];
  for (const x of timeline(film)) { if (x.cut && out.length) out[out.length - 1].push(x); else out.push([x]); }
  return out;
}

export function gradeOf(film, shot = {}) {
  const g = structuredClone(C.GRADE_EXTRA); Object.assign(g, { brightness: 1, contrast: 1, saturation: 1, hue: 0, temperature: 0, vignette: 0, grain: 0, bloom: 0, chromatic: 0, sharpen: 0 });
  const put = (src, name, bag) => { if (!name || name === 'none') return; const k = bag[name]; if (!k) return; for (const [f, v] of Object.entries(k.g)) g[f] = ADD.includes(f) && typeof v === 'number' ? (g[f] || 0) + v : structuredClone(v); };
  if (shot.fx) return Object.assign(g, FX_GRADE, film.fxTrim || {});
  put(film, shot.raw ? 'none' : film.look || 'neutral', C.LOOKS);
  if (shot.raw) return g;   // straight from the camera, for a before and after
  const base = { contrast: g.contrast };
  put(film, shot.lens || film.lens, C.LENSES); g.contrast = base.contrast * ((C.LENSES[shot.lens || film.lens] || { g: {} }).g.contrast || 1);
  put(film, shot.light || film.light, C.LIGHTS);
  for (const t of [film.trim, shot.trim]) for (const [k, v] of Object.entries(t || {})) {
    if (k === 'exposure') g.brightness *= 2 ** v; else if (k === 'temp') g.temperature += v; else if (k === 'sat') g.saturation *= v; else if (k === 'punch') g.contrast *= v; else g[k] = v;
  }
  if (film.letterbox) g.letterbox = +film.letterbox;
  return g;
}

/* Camera states -> keyframes for one picture. The frame is always covered: the picture is enlarged just enough for the
   pan, the lean and the operator's movement, and never slides past its own edge. */
function framePicture({ states, zoom, W, H, sw, sh, subject, place, t0, dur, shake, k = 1, panK = 1, zoomOverride, blurKey }) {
  const a = sw / sh, A = W / H, dw = Math.max(1, a / A), dh = Math.max(1, A / a), as = Math.max(W / H, H / W);
  const S = states.map((s, i) => ({ at: s.at, ease: s.ease, z: zoom * (zoomOverride ? zoomOverride[Math.min(i, zoomOverride.length - 1)] : 1 + ((s.z ?? 1) - 1) * k), x: (s.x || 0) * panK, y: (s.y || 0) * panK, r: s.r || 0, blur: s[blurKey] }));
  const X = Math.max(...S.map((s) => Math.abs(s.x))), Y = Math.max(...S.map((s) => Math.abs(s.y)));
  let need = 1;
  for (const s of S) { const th = Math.abs(s.r) * Math.PI / 180, m = 1 + shake * 0.02; need = Math.max(need, (Math.cos(th) + as * Math.sin(th)) * m / s.z, (1 + 2 * X) * m / (dw * s.z), (1 + 2 * Y) * m / (dh * s.z)); }
  const keys = { x: [], y: [], scale: [], rotation: [] }, blur = [];
  let top = 0;
  for (const s of S) {
    const z = s.z * need, t = r4(t0 + s.at * dur), e = s.ease || 'linear', Lx = (dw * z - 1) / 2, Ly = (dh * z - 1) / 2;
    const cx = clamp(place[0] - (subject[0] - 0.5) * dw * z, 0.5 - Lx + X, 0.5 + Lx - X) - s.x, cy = clamp(place[1] - (subject[1] - 0.5) * dh * z, 0.5 - Ly + Y, 0.5 + Ly - Y) - s.y;
    keys.x.push({ t, v: r4(cx), ease: e }); keys.y.push({ t, v: r4(cy), ease: e }); keys.scale.push({ t, v: r4(z), ease: e }); keys.rotation.push({ t, v: r4(s.r), ease: e });
    if (s.blur != null) blur.push({ t, v: s.blur, ease: e });
    top = Math.max(top, z);
  }
  if (keys.rotation.every((q) => !q.v)) delete keys.rotation;
  for (const p of Object.keys(keys)) if (keys[p].every((q) => q.v === keys[p][0].v)) keys[p].length = 1;
  if (blur.length) keys.blur = blur;
  // enlargement of source pixels: 1 = one source pixel per output pixel
  return { keys, dw: r4(dw), dh: r4(dh), upscale: Math.max(W / sw, H / sh) * top, zooms: S.map((s) => s.z * need) };
}

const TITLES = {
  title: { font: 'Anton', size: 168, uppercase: true, lineHeight: 1.0, y: 0.3, reveal: 'words', stagger: 0.07 },
  word: { font: 'Anton', size: 300, uppercase: true, lineHeight: 0.95, y: 0.5, reveal: 'pop', revealDur: 0.18 },
  line: { font: 'Inter', weight: '600', size: 62, lineHeight: 1.18, y: 0.74, maxWidth: 0.78, reveal: 'fade', revealDur: 0.35 },
  lower: { font: 'Inter', weight: '700', size: 50, lineHeight: 1.2, x: 0.1, y: 0.72, align: 'left', maxWidth: 0.6, reveal: 'mask', revealDur: 0.5 },
  credit: { font: 'Inter', weight: '500', size: 38, letterSpacing: 10, uppercase: true, y: 0.5, reveal: 'fade', revealDur: 0.7 },
};
const lighter = (h) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * 0.55 + 255 * 0.45).toString(16).padStart(2, '0')).join('');
export const TITLE_STYLES = Object.keys(TITLES);
export const fxOf = (shot) => (!shot.fx ? null : typeof shot.fx === 'string' ? { name: shot.fx } : shot.fx);

/* Compile shots (all of them, or one beat) into a scene that starts at 0. `media(shot)` gives {src, w, h, fps, cutout}. */
export function compile(film, items, media, { scale = 1, words } = {}) {
  const [W, H] = film.size, fps = film.fps || 30, base = items[0].f0, total = items.reduce((s, x) => s + x.n, 0), T = (f) => r4((f - base) / fps);
  const kit = film.kit || null, kc = kit && kit.colors, kf = (kit && kit.fonts) || {};
  const layers = [], looks = [], transitions = [], info = [], all = timeline(film), first = items[0].i === 0, last = items[items.length - 1].i === all.length - 1;
  const overlays = [];
  for (const x of items) {
    const s = x.shot, t0 = T(x.f0), t1 = T(x.f0 + x.n), dur = x.dur, pre = 'S' + x.id + '_';
    looks.push({ t: t0, end: t1, name: x.id, grade: gradeOf(film, s) });
    if (x.cut && x !== items[0]) transitions.push({ t: t0, dur: x.cut.dur, type: C.T_MAP[x.cut.type] || x.cut.type, dir: x.cut.dir, live: true, ...(x.cut.color ? { color: x.cut.color } : {}) });
    const titleLayer = (q, j) => { const { t = 0, dur: d, words: wd, style = 'title', behind: _b, ...rest } = q;
      const tint = kc && { balloon: [kc.accent, lighter(kc.accent)], neon: [kc.accent, kc.paper], brush: [kc.paper, kc.accent], comic: [kc.paper, kc.accent], candy: [kc.accent, kc.paper], slime: [lighter(kc.accent), kc.accent], holo: [kc.accent, kc.paper] }[style];
      if (C.LETTERING[style]) return { id: `${pre}t${_b ? 'b' : ''}${j}`, type: 'lettering', name: `${x.id} "${String(wd).slice(0, 24)}"`, start: r4(t0 + t), end: r4(d ? t0 + t + d : t1), props: { text: String(wd), style, size: 260, y: 0.24, exit: d || j ? 'burst' : 'none', shine: ['chrome', 'gold'].includes(style), ...(tint ? { color: tint[0], color2: tint[1] } : {}), ...(kf.lettering ? { font: kf.lettering } : {}), ...rest } };
      return { id: `${pre}t${_b ? 'b' : ''}${j}`, type: 'text', name: `${x.id} "${String(wd).slice(0, 24)}"`, start: r4(t0 + t), end: r4(d ? t0 + t + d : t1), props: { color: '#ffffff', shadow: 0.35, exit: 'fade', exitDur: 0.25, ...(TITLES[style] || TITLES.title), ...(kit ? (/^(title|word)$/.test(style) ? { font: kf.display || 'Anton', weight: '700' } : { font: kf.body || 'Inter' }) : {}), text: String(wd), ...rest } }; };
    const behind = (s.text || []).filter((q) => q.behind).map(titleLayer);
    const m = s.src ? media(s) : null, rec = { id: x.id, upscale: 0 };
    const ef = m && fxOf(s);
    if (ef) {
      const thumbs = film.shots.filter((q) => q.src === s.src).flatMap((q) => [0.3, 0.7].map((k) => r4(num(q.in, 0) + (num(q.out, 1) - num(q.in, 0)) * k)));
      layers.unshift({ id: pre + 'fx', type: 'fx', name: `${x.id} ${ef.name}`, start: t0, end: t1, props: { effect: ef.name, src: m.src, cut: m.cutout ? m.cutout.src : '', seqFps: (m.cutout && m.cutout.fps) || fps, offset: r4(num(s.in, 0)), speed: speedOf(s).mean, text: ef.text ? JSON.stringify([].concat(ef.text)) : '', accent: ef.accent || film.accent || (kc && kc.accent) || '#F43201', ...(kit ? { brand: JSON.stringify({ colors: kc, fonts: kf }) } : {}), thumbs: thumbs.slice(0, 24).join(), heads: m.heads || '', ...(C.EFFECTS[ef.name].hands && m.hands ? { hands: m.hands } : {}), ...(C.EFFECTS[ef.name].art && m.art ? { art: m.art } : {}), ...(C.EFFECTS[ef.name].plate && m.plates ? { plate: m.plates(num(s.out, 0)) } : {}), shake: num(s.shake, 0) }, keys: {} });
      for (const q of behind) layers.unshift(q);
    } else if (m) {
      const mo = moveOf(s), def = C.MOVES[mo.name] || C.MOVES.static, amt = num(mo.amount, 1), o = { hit: mo.hit != null ? clamp(mo.hit / dur, 0, 1) : undefined, fast: 0.2 / dur };
      const states = def.f(amt, o), lens = C.LENSES[s.lens || film.lens || 'none'] || C.LENSES.none;
      const shake = num(s.shake, def.shake ? def.shake * amt : 0), depth = m.cutout ? num(s.depth, lens.depth || 0) : 0, room = m.cutout ? num(s.room, (C.LIGHTS[s.light || film.light || 'none'] || {}).room ?? 1) : 1;
      const cut = m.cutout, split = cut && (def.bg != null || def.bgPan != null || def.bgZoom || def.needs === 'cutout' || depth > 0 || room < 1);
      const common = { states, zoom: framingZoom(s), W, H, sw: m.w, sh: m.h, subject: s.subject || m.subject || [0.5, 0.4], place: s.place || [0.5, H > W ? 0.36 : 0.4], t0, dur, shake };
      const { ramp, mean } = speedOf(s), speedKeys = ramp ? { speed: ramp.map(([a, v]) => ({ t: r4(t0 + a * dur), v, ease: 'linear' })) } : {};
      const main = framePicture({ ...common, blurKey: 'fgBlur' }), still = !!m.still;
      const props = (p, blur) => ({ fit: 'cover', w: p.dw, h: p.dh, x: p.keys.x[0].v, y: p.keys.y[0].v, scale: p.keys.scale[0].v, radius: 0, shake, blur, reveal: 'none', exit: 'none', motionBlur: false });
      const shakeKeys = def.shakeKeys ? { shake: def.shakeKeys(amt, o).map(([a, v]) => ({ t: r4(t0 + a * dur), v, ease: v ? 'linear' : 'expoOut' })) } : {};
      const clip = (id, name, src, p, blur, extra) => {
        const keys = { ...Object.fromEntries(Object.entries(p.keys).filter(([, v]) => v.length > 1)), ...speedKeys, ...shakeKeys };
        const l = { id: pre + id, type: still ? 'image' : 'video', name: `${x.id} ${name}`, start: t0, end: t1, props: { src, ...props(p, blur), ...(still ? { shadow: 0 } : { offset: r4(num(s.in, 0)), speed: ramp ? 1 : mean, volume: 0 }), ...extra }, keys };
        if (still) { delete l.keys.speed; }
        return l;
      };
      const st = setOf(s), world = cut && st && C.SETS[st.name];
      if (world) {
        const hits = [].concat(st.hits || []).map(Number), H2 = world.hit, zs = main.keys.scale, z0 = zs[0].v, tk = m.track, K = (arr) => arr.map((q) => ({ ease: 'linear', ...q })), cam = {};
        // the phone's own movement steers the virtual camera, so the place stays put while the person walks
        if (tk) { const a = Math.round(num(s.in, 0) * fps), n = Math.round(dur * fps * mean), o = tk[Math.min(tk.length - 1, a)], deg = 58 / 1920 * num(st.follow, 0.9); for (const [p, f] of [['yaw', (q) => (q.x - o.x) * deg], ['pitch', (q) => (st.pitch ?? world.pitch) + (q.y - o.y) * deg], ['roll', (q) => -(q.r - o.r) * 57.3 * num(st.follow, 0.9) + (st.roll || 0)]]) { const pre0 = x.cut ? -Math.round(x.cut.dur * fps / 2) : 0; cam[p] = []; for (let i = pre0; i <= n + 12; i += 2) { const w = [-3, -2, -1, 0, 1, 2, 3].map((j) => f(tk[clamp(a + i + j, 0, tk.length - 1)])); cam[p].push({ t: r4(t0 + i / fps / mean), v: r4(w.reduce((q, e) => q + e, 0) / 7 + (p === 'yaw' ? num(st.yaw, 0) : 0)), ease: 'linear' }); } } }
        const pulse = (base, top) => { const out = [{ t: t0, v: base }]; for (const h of hits) out.push({ t: r4(t0 + h - 0.001), v: base }, { t: r4(t0 + h), v: top }, { t: r4(t0 + h + H2.len * 0.25), v: base + (top - base) * 0.45 }, { t: r4(t0 + h + H2.len * 0.4), v: base + (top - base) * (st.name === 'storm' ? 0.85 : 0.4) }, { t: r4(t0 + h + H2.len), v: base }); return K(out); };
        const jolt = hits.length && H2 ? { shake: K([{ t: t0, v: shake }, ...hits.flatMap((h) => [{ t: r4(t0 + h - 0.001), v: shake }, { t: r4(t0 + h + 0.03), v: st.name === 'storm' ? 1.6 : 4.5 }, { t: r4(t0 + h + 0.8), v: shake, ease: 'expoOut' }])]) } : shakeKeys;
        const sub = { ...world.subject, ...(st.subject || {}) }, bgz = def.bgZoom ? def.bgZoom(amt) : null, dolly = st.dolly || [0, 0.35 * dur];
        const zoomKeys = bgz ? [{ t: t0, v: bgz[0] }, { t: t1, v: bgz[1], ease: 'cubic(0.37,0,0.63,1)' }] : zs.map((q) => ({ ...q, v: r4(1 + (q.v / z0 - 1) * (def.bg ?? 0.6)) }));
        const base = { events: hits.join(','), clock: num(st.clock, 0), shake, motionBlur: false }, focus = main.keys.blur ? states.map((q) => ({ t: r4(t0 + q.at * dur), v: q.bgBlur || 0, ease: q.ease || 'linear' })) : null;
        layers.unshift({ id: pre + 'set', type: 'set', name: `${x.id} ${st.name}`, start: t0, end: t1, props: { ...base, kind: st.name, pitch: st.pitch ?? world.pitch, yaw: num(st.yaw, 0), roll: num(st.roll, 0), power: num(st.power, 1), detail: num(st.detail, 0.6), blur: num(s.depth, num(st.blur, 1.5)) }, keys: { ...cam, ...jolt, dolly: K([{ t: t0, v: dolly[0] }, { t: t1, v: dolly[1] }]), ...(zoomKeys.length > 1 ? { zoom: zoomKeys } : {}), ...(focus ? { blur: focus } : {}) } });
        for (const q of behind) layers.unshift(q);
        const fg = clip('fg', 'subject', cut.src, main, 0, { seqFps: cut.fps || fps, ...sub }); Object.assign(fg.keys, jolt);
        if (hits.length && H2) { fg.keys.gain = pulse(sub.gain ?? 1, H2.gain); fg.keys.rim = pulse(sub.rim ?? 0, H2.rim); }
        if (s.vanish) { const q = Array.isArray(s.vanish) ? s.vanish : [0.3 * dur, dur]; fg.keys.dissolve = K([{ t: r4(t0 + q[0]), v: 0 }, { t: r4(t0 + q[1]), v: 1 }]); }
        layers.unshift(fg);
        for (const [kind, power] of st.front || world.front) layers.unshift({ id: pre + kind, type: 'set', name: `${x.id} ${kind}`, start: t0, end: t1, props: { ...base, kind, power, detail: kind === 'rain' ? 1 : 0.7 }, keys: cam.yaw ? { yaw: cam.yaw, roll: cam.roll } : {} });
        rec.upscale = main.upscale;
      } else if (split) {
        const bg = framePicture({ ...common, k: def.bg ?? 1, panK: def.bgPan ?? 1, zoomOverride: def.bgZoom ? def.bgZoom(amt) : null, blurKey: 'bgBlur' });
        layers.unshift(clip('bg', 'background', m.src, bg, depth, { cleanBehind: pre + 'fg', opacity: room }));
        for (const q of behind) layers.unshift(q);
        layers.unshift(clip('fg', 'subject', cut.src, main, 0, { seqFps: cut.fps || fps }));
        rec.upscale = Math.max(main.upscale, bg.upscale);
      } else { layers.unshift(clip('v', 'picture', m.src, main, 0)); rec.upscale = main.upscale; }
      rec.zooms = main.zooms; rec.split = !!split;
    } else layers.unshift({ id: pre + 'card', type: 'shape', name: `${x.id} card`, start: t0, end: t1, props: { kind: 'rect', color: s.card || (kc ? kc.ink : '#0a0a0c'), color2: '', radius: 0, w: 1.02, h: 1.02, x: 0.5, y: 0.5, reveal: 'none', exit: 'none', motionBlur: false } });
    if (s.logo && kit && kit.logo) overlays.push({ id: pre + 'logo', type: 'image', name: `${x.id} logo`, start: t0, end: t1, props: { src: kit.logo, fit: 'contain', w: 0.5, h: 0.3, x: 0.5, y: 0.5, radius: 0, shadow: 0, reveal: 'fade', exit: 'none', ...(typeof s.logo === 'object' ? s.logo : {}) }, keys: {} });
    info.push(rec);
    (s.text || []).filter((q) => !q.behind).forEach((q, j) => overlays.push(titleLayer(q, j)));
    (s.layers || []).forEach((l, j) => overlays.push({ ...l, id: pre + (l.id || 'x' + j), start: r4(t0 + num(l.start, 0)), end: l.end == null ? t1 : r4(t0 + l.end), keys: Object.fromEntries(Object.entries(l.keys || {}).map(([p, a]) => [p, a.map((q) => ({ ...q, t: r4(q.t + t0) }))])) }));
  }
  const spoken = words ? spokenWords(items, words, base, fps) : [];
  if (film.captions && spoken.length) {
    const st = typeof film.captions === 'object' ? film.captions : {};
    overlays.push({ id: 'captions', type: 'captions', name: 'Captions', start: 0, end: r4(total / fps), props: { style: 'plain', font: kf.body || 'Inter', weight: '700', uppercase: false, size: 60, stroke: '#000000', strokeWidth: 5, wordsPerLine: 4, y: 0.72, ...st, srt: '', words: JSON.stringify(spoken) } });
  }
  const g = { ...gradeOf(film), fadeIn: first ? num(film.fadeIn, 0) : 0, fadeOut: last ? num(film.fadeOut, 0) : 0 };
  for (const l of looks) { l.grade.fadeIn = g.fadeIn; l.grade.fadeOut = g.fadeOut; }
  const even = (v) => Math.round(v * scale / 2) * 2;
  return { scene: { version: 2, name: film.name || 'Film', width: even(W), height: even(H), fps, duration: r4(total / fps), background: { type: 'solid', color: '#000000' }, world: { floor: false }, grade: g, looks, transitions, motionBlur: { enabled: false }, fonts: film.fonts || [], markers: items.map((x) => ({ t: T(x.f0), label: x.id })), layers: [...overlays.reverse(), ...layers, { id: 'camera', type: 'camera', name: 'Camera' }] }, info };
}

/* Words from the recordings, moved onto the film's clock. */
export function spokenWords(items, words, base, fps) {
  const out = [];
  for (const x of items) {
    const w = x.shot.src && x.shot.audio !== false && !x.shot.ramp && x.shot.captions !== false && !(fxOf(x.shot) && (C.EFFECTS[fxOf(x.shot).name] || {}).page && x.shot.captions !== true) && words(x.shot); if (!w) continue;
    const a = num(x.shot.in, 0), k = num(x.shot.speed, 1), b = a + x.dur * k, t0 = (x.f0 - base) / fps;
    for (const [s, e, text] of w) { const mid = (s + e) / 2; if (mid >= a && mid < b) out.push({ w: text, s: r4(t0 + (Math.max(a, s) - a) / k), e: r4(t0 + (Math.min(b, e) - a) / k) }); }
  }
  return out;
}

/* Craft rules. `fail` stops a render; `warn` asks for a look. The numbers are house defaults, set in one place. */
export const RULES = { pushPerSecond: 0.035, moveMinShot: 1.5, straightCuts: 0.8, styledPer15s: 1, styledKinds: 2, jumpScale: 1.18, warnUpscale: 1.3, failUpscale: 1.75, minShot: 0.8, textMin: 1.2, textPerWord: 0.3, minBreath: 0.12 };
export function check(film, { media, words } = {}) {
  const P = [], fail = (id, m) => P.push({ level: 'fail', shot: id, m }), warn = (id, m) => P.push({ level: 'warn', shot: id, m });
  const pick = (id, what, v, bag) => { if (v != null && !(v in bag)) fail(id, `unknown ${what} "${v}". Use ${Object.keys(bag).join(', ')}.`); };
  if (!Array.isArray(film.size) || film.size.some((v) => !(v > 15))) { fail('film', 'size must be [width, height].'); return P; }
  if (film.kit) {
    const k = film.kit, hex = (v) => /^#[0-9a-f]{6}$/i.test(v || '');
    for (const n of ['accent', 'ink', 'paper']) if (!hex((k.colors || {})[n])) { fail('kit', `colors.${n} must look like #F43201.`); return P; }
    for (const v of k.colors.support || []) if (!hex(v)) { fail('kit', `support colour "${v}" must look like #F43201.`); return P; }
    for (const s of film.shots || []) { if (s.logo && !k.logo) fail(s.id || 'film', 'the kit has no logo yet.'); if (k.materials && k.materials.length) for (const q of s.text || []) if (C.LETTERING[q.style] && !k.materials.includes(q.style)) warn(s.id || 'film', `${q.style} lettering is outside the ${k.name || 'design'} kit. It allows ${k.materials.join(', ')}.`); }
  } else warn('film', 'no design kit ("kit"). Effects will each bring their own colours and type.');
  if (!Array.isArray(film.shots) || !film.shots.length) { fail('film', 'shots is empty.'); return P; }
  pick('film', 'look', film.look, C.LOOKS); pick('film', 'lens', film.lens, C.LENSES); pick('film', 'light', film.light, C.LIGHTS);
  const portrait = film.size[1] > film.size[0];
  if (portrait && film.letterbox) warn('film', 'letterbox bars on a vertical video shrink the picture. Leave them off.');
  const ids = new Set(); let bad = false;
  film.shots.forEach((s, i) => {
    const id = s.id || `s${String(i + 1).padStart(2, '0')}`;
    if (ids.has(id)) { fail(id, 'duplicate shot id.'); bad = true; } ids.add(id);
    if (!/^[\w-]+$/.test(id)) { fail(id, 'shot ids may use letters, digits, - and _.'); bad = true; }
    pick(id, 'move', moveOf(s).name, C.MOVES); pick(id, 'lens', s.lens, C.LENSES); pick(id, 'light', s.light, C.LIGHTS); pick(id, 'framing', s.framing, C.FRAMING); if (s.set) pick(id, 'set', setOf(s).name, C.SETS); if (s.fx) { pick(id, 'effect', fxOf(s).name, C.EFFECTS); if (s.set) fail(id, 'use fx or set in a shot, not both.'); } for (const q of s.text || []) if (q.style && !C.LETTERING[q.style] && !TITLES[q.style]) fail(id, `unknown text style "${q.style}". Use ${Object.keys(C.LETTERING).concat(TITLE_STYLES).join(', ')}.`);
    if (s.look) warn(id, 'a shot cannot change the look; one look per film. Use trim.');
    if (typeof s.ramp === 'string') pick(id, 'ramp', s.ramp, C.RAMPS);
    const c = cutOf(s); if (c) { pick(id, 'cut', c.type, C.TRANSITIONS); }
    if (s.src && !(num(s.out, 0) > num(s.in, 0))) { fail(id, 'out must be after in.'); bad = true; }
    if (!s.src && !s.dur) { fail(id, 'a card (no src) needs dur.'); bad = true; }
    if (!s.why) warn(id, 'no "why". Say what the shot is for, or cut it.');
  });
  if (bad || P.some((p) => p.level === 'fail')) return P;
  const tl = timeline(film), total = tl[tl.length - 1].t1, styled = tl.filter((x) => x.cut), joins = tl.length - 1;
  if (styled.length > Math.max(2, joins * (1 - RULES.straightCuts))) warn('film', `${styled.length} of ${joins} joins are effects. Keep at least ${RULES.straightCuts * 100}% straight cuts.`);
  if (new Set(styled.map((x) => x.cut.type)).size > RULES.styledKinds) warn('film', `more than ${RULES.styledKinds} kinds of transition. Pick a language and stay in it.`);
  for (const [name, m] of Object.entries(C.MOVES)) if (m.big && name !== 'punch_in') { const n = tl.filter((x) => moveOf(x.shot).name === name).length; if (n > 1) warn('film', `${name} is used ${n} times. It works once.`); }
  let info = [];
  if (media) info = compile(film, tl, media).info;
  tl.forEach((x, i) => {
    const s = x.shot, ef = fxOf(s), mo = moveOf(s), def = C.MOVES[mo.name], q = info[i] || {}, m = media && s.src ? media(s) : null;
    if (ef) { const e = C.EFFECTS[ef.name], k = x.dur / e.len; if (e.cut !== false && !(m && m.cutout)) fail(x.id, `${ef.name} needs the subject cut out. Run: film cutout film.json`); if (e.hands && m && !m.hands || e.art && m && !m.art) fail(x.id, `${ef.name} needs drawings or hand positions. Run: film cutout film.json`); if (k > 1.7 || k < 0.5) warn(x.id, `${ef.name} was timed for ${e.len} s; at ${x.dur.toFixed(1)} s it runs ${k > 1 ? 'slow' : 'rushed'}.`); if (tl[i - 1] && fxOf(tl[i - 1].shot) && fxOf(tl[i - 1].shot).name === ef.name) warn(x.id, `${ef.name} twice in a row.`); }
    if (!ef && x.dur < RULES.minShot && s.src) warn(x.id, `${x.dur.toFixed(2)} s is under ${RULES.minShot} s; the eye cannot settle.`);
    if (s.src && x.dur < RULES.moveMinShot && !['static', 'handheld', 'punch_in', 'crash_zoom', 'impact'].includes(mo.name)) warn(x.id, `${mo.name} on a ${x.dur.toFixed(1)} s shot reads as a jolt. Use static, or hold it past ${RULES.moveMinShot} s.`);
    if (q.zooms && !def.big && q.zooms.length === 2) { const rate = Math.abs(q.zooms[1] / q.zooms[0] - 1) / x.dur; if (rate > RULES.pushPerSecond) warn(x.id, `${mo.name} changes size ${(rate * 100).toFixed(1)}% a second (limit ${(RULES.pushPerSecond * 100).toFixed(1)}%). Lower amount or lengthen the shot.`); }
    if (m && s.set && !m.cutout) fail(x.id, 'a set needs the subject cut out. Run: film cutout film.json');
    else if (m && def.needs === 'cutout' && !m.cutout) fail(x.id, `${mo.name} needs the subject cut out. Run: film cutout film.json`);
    if (q.upscale > RULES.failUpscale) fail(x.id, `picture is enlarged ${q.upscale.toFixed(2)}x past its real pixels; it will look soft. Use a wider framing.`);
    else if (q.upscale > RULES.warnUpscale) warn(x.id, `picture is enlarged ${q.upscale.toFixed(2)}x. Shoot 4K for this framing.`);
    const prev = tl[i - 1];
    const place = (q) => (q.fx ? 'fx' + Math.random() : q.raw ? 'raw' : (setOf(q) || {}).name || '');
    if (prev && !x.cut && s.src && place(s) === place(prev.shot) && prev.shot.src === s.src && q.zooms && info[i - 1].zooms) {
      const a = info[i - 1].zooms.at(-1), b = q.zooms[0], ratio = Math.max(a / b, b / a), gap = Math.abs(num(s.in) - num(prev.shot.out));
      if (ratio < RULES.jumpScale && gap < 20) (gap < 0.02 ? warn : fail)(x.id, gap < 0.02 ? 'cuts to the same framing with no gap: this is not a cut, join the two shots.' : `jump cut: same angle as ${prev.id} and only ${((ratio - 1) * 100).toFixed(0)}% size change. Change framing by ${Math.round((RULES.jumpScale - 1) * 100)}% or more, cover it, or use a transition.`);
    }
    if (m && !m.still) {
      const end = num(s.out), h = (x.cut ? x.cut.dur : 0) / 2, nx = tl[i + 1], h2 = nx && nx.cut ? nx.cut.dur / 2 : 0;
      if (m.duration && end + h2 > m.duration + 0.05) fail(x.id, `needs footage to ${(end + h2).toFixed(2)} s but the clip ends at ${m.duration.toFixed(2)} s.`);
      if (h && num(s.in) < h) warn(x.id, `the ${x.cut.type} needs ${h.toFixed(2)} s of footage before "in".`);
      const w = words && s.audio !== false && words(s);
      if (w) {
        const lead = num((s.audio || {}).lead, 0), a = num(s.in) - lead, inside = (t) => w.find(([p, r]) => t > p + 0.06 && t < r - 0.06);
        const wa = inside(a), wb = inside(end + num((s.audio || {}).tail, 0));
        if (wa && !lead) warn(x.id, `starts in the middle of "${wa[2]}".`); if (wb) warn(x.id, `ends in the middle of "${wb[2]}".`);
      }
    }
    for (const q2 of s.text || []) {
      const n = String(q2.words || '').split(/\s+/).filter(Boolean).length, d = num(q2.dur, x.dur - num(q2.t, 0)), need = q2.style === 'word' ? 0.4 : Math.max(RULES.textMin, RULES.textPerWord * n);
      if (d < need - 0.01) warn(x.id, `"${String(q2.words).slice(0, 28)}" is up ${d.toFixed(1)} s; ${n} words need ${need.toFixed(1)} s.`);
      if (num(q2.t, 0) + d > x.dur + 0.02) warn(x.id, `"${String(q2.words).slice(0, 28)}" runs past the end of the shot.`);
      const y = num(q2.y, (TITLES[q2.style || 'title'] || {}).y); if (portrait && (y < 0.12 || y > 0.8)) warn(x.id, 'text sits under the phone app buttons. Keep y between 0.12 and 0.80.');
    }
  });
  { const st = tl.flatMap((x) => (x.shot.text || []).map((q) => [x.id, q.style || 'title'])); st.forEach(([id, k], i) => { if (i && st[i - 1][1] === k && k !== 'line' && k !== 'credit' && st[i - 1][0] !== id) warn(id, `${k} lettering twice in a row. Change the material.`); }); if (st.length > 2 && st.every(([, k]) => !C.LETTERING[k])) warn('film', `every title is plain type. Use a material: ${Object.keys(C.LETTERING).join(', ')}.`); }
  if (total > 20 && tl.every((x) => moveOf(x.shot).name === 'static')) warn('film', 'nothing moves. Give the turning point one move.');
  if (tl.length >= 4 && tl.every((x) => !x.shot.src || moveOf(x.shot).name !== 'static')) warn('film', 'everything moves. Stillness is what makes a move mean something.');
  return P;
}
