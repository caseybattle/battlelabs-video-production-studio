// Spec compiler: node build.mjs <spec.yaml> --stage stills|preview|final [--look <look-id>]
// Validates the spec, resolves look / moves / blocks / asset ids, writes a HyperFrames project to
// <spec dir>/out/<look>/project, renders, then applies the look's post pass (LUT, texture, vignette, grain) with ffmpeg.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import YAML from 'yaml';
import Ajv from 'ajv';
import { loadLedger, resolveAsset } from './assets.mjs';
import { cues as captionCues, bandTop as captionTop } from './blocks/captions.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const HF = path.join(ROOT, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');
const SIZES = { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080], '4:5': [1080, 1350] };
const GSAP = 'https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js'; // same pin the HyperFrames init template uses
// Platform safe areas as insets [top, right, bottom, left], fractions of the frame. Source: HyperFrames 0.9.69 core
// safeAreas (node_modules/hyperframes/dist/chunk-3JXFI7JB.js: SOCIAL_SAFE_AREAS, plus "standard" = 80% title-safe),
// i.e. the zones `hyperframes check --safe-zone` tests in qa.mjs. TikTok has two clear bands (the lower one narrower);
// one box must clear both, so it takes the lower band's right edge.
const SAFE_INSETS = {
  shorts: [288 / 1920, 192 / 1080, 672 / 1920, 48 / 1080],
  tiktok: [160 / 1280, 200 / 720, 440 / 1280, 80 / 720],
  reels: [0.14, 0.06, 0.35, 0.06],
  standard: [0.1, 0.1, 0.1, 0.1],
};
// output -> the zone qa.mjs hands to `hyperframes check` (null: generic 9:16, where HyperFrames checks all three social zones)
export const safeZoneName = (o) => ({ shorts: 'shorts', tiktok: 'tiktok', reels: 'reels', 'meta-feed': 'standard', youtube: 'standard' }[o.platform] || (o.ratio === '9:16' ? null : 'standard'));
// The box blocks lay out in (px). Social zones only exist for 9:16; generic 9:16 clears all three (strictest inset per side).
export function safeBox(o, W, H) {
  const z = safeZoneName(o);
  const zones = o.ratio !== '9:16' ? ['standard'] : z ? [z] : ['tiktok', 'reels', 'shorts'];
  // edge rule: nothing within 6% of the left or right frame edge, whatever the zone allows (Shorts' left is 4.4%)
  const [t, r, b, l] = [0, 1, 2, 3].map((k) => Math.max(k % 2 ? 0.06 : 0, ...zones.map((n) => SAFE_INSETS[n][k])));
  const x = Math.ceil(l * W), y = Math.ceil(t * H);
  return { x, y, w: Math.floor((1 - r) * W) - x, h: Math.floor((1 - b) * H) - y };
}

const fail = (msg) => { console.error(`build: ${msg}`); process.exit(1); };
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const ids = (dir, ext) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Seeded PRNG, seeded per shot so a rebuild is identical. Written here from the public-domain mulberry32 algorithm
// (Tommy Ettinger, 2017): a Weyl-sequence state step, then xor-shift-multiply mixing down to a float in [0, 1).
function mulberry(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);

// ---------- load the library ----------
export async function loadLibrary() {
  const kitFile = path.join(ROOT, 'sfx', 'kit.json');
  const kit = fs.existsSync(kitFile) ? Object.fromEntries(readJson(kitFile).sounds.map((s) => [s.id, { ...s, abs: path.join(ROOT, 'sfx', s.file) }])) : {};
  const lib = { looks: {}, moves: {}, blocks: {}, kit, luts: ids('luts', '.cube'), tokens: readJson(path.join(ROOT, 'motion-tokens.json')) };
  for (const id of ids('looks', '.json')) lib.looks[id] = readJson(path.join(ROOT, 'looks', `${id}.json`));
  for (const kind of ['moves', 'blocks']) for (const id of ids(kind, '.mjs')) {
    lib[kind][id] = (await import(pathToFileURL(path.join(ROOT, kind, `${id}.mjs`)).href)).default;
  }
  return lib;
}

// ---------- validate ----------
export function validate(spec, lib, ledger) {
  const schema = readJson(path.join(ROOT, 'spec.schema.json'));
  const known = { lookId: Object.keys(lib.looks), lutId: lib.luts, moveId: Object.keys(lib.moves), blockId: Object.keys(lib.blocks), assetId: ledger.assets.map((a) => a.id) };
  for (const [def, list] of Object.entries(known)) schema.definitions[def] = { allOf: [{ $ref: '#/definitions/id' }], enum: list };
  const ajv = new Ajv({ allErrors: true, strict: false, verbose: true });
  const errors = [];
  if (!ajv.validate(schema, spec)) {
    const defOf = (e) => e.keyword === 'enum' && Object.keys(known).find((d) => e.schema === schema.definitions[d].enum);
    const enumPaths = new Set(ajv.errors.filter(defOf).map((e) => e.instancePath));
    const textPaths = new Set(ajv.errors.filter((e) => e.schemaPath.includes('/definitions/text/')).map((e) => e.instancePath));
    for (const e of ajv.errors) {
      const where = e.instancePath || '(root)';
      const def = defOf(e);
      if (def) errors.push(`${where}: unknown ${def.replace('Id', '')} "${pointer(spec, e.instancePath)}" (known: ${known[def].join(', ') || 'none'})`);
      else if (enumPaths.has(e.instancePath)) continue; // the unknown-id message already covers it
      else if (textPaths.has(e.instancePath)) { if (e.schemaPath.includes('/definitions/text/')) errors.push(`${where}: text must not contain code or file paths ("${pointer(spec, e.instancePath)}")`); }
      else if (!['allOf', 'anyOf'].includes(e.keyword)) errors.push(`${where}: ${e.message}${e.params?.additionalProperty ? ` ("${e.params.additionalProperty}")` : ''}`);
    }
  }
  if (errors.length) return errors;

  // semantic checks the schema can't express
  let t = 0;
  spec.shots.forEach((s, i) => {
    const at = `/shots/${i} (${s.id})`;
    if (Math.abs(s.t[0] - t) > 1e-6) errors.push(`${at}: starts at ${s.t[0]}s but the previous shot ends at ${t}s (shots must tile the timeline)`);
    if (s.t[1] <= s.t[0]) errors.push(`${at}: t end must be after t start`);
    t = s.t[1];
    if (s.camera && lib.moves[s.camera].kind !== 'camera') errors.push(`${at}: camera "${s.camera}" is a ${lib.moves[s.camera].kind}, not a camera move`);
    if (s.exit && lib.moves[s.exit].kind !== 'transition') errors.push(`${at}: exit "${s.exit}" is a ${lib.moves[s.exit].kind}, not a transition`);
    if (s.content.block) errors.push(...checkVars(lib.blocks[s.content.block], s.content.vars || {}, `${at} content`, known.assetId));
    else if (s.content.vars) errors.push(`${at}: content.vars given without a block`);
    if (s.text) errors.push(...checkVars(lib.blocks[s.text.style], { ...(s.text.vars || {}), say: s.text.say }, `${at} text`, known.assetId));
    (s.extras || []).forEach((x, k) => errors.push(...checkVars(lib.blocks[x.block], x.vars || {}, `${at} extras/${k}`, known.assetId)));
    for (const b of [s.content.block, s.text?.style, ...(s.extras || []).map((x) => x.block)]) if (b && lib.blocks[b].compilerOnly) errors.push(`${at}: block "${b}" is fed by the compiler and cannot be named in a spec`);
    for (const cue of s.sound || []) {
      const [sid, off] = cue.split('@');
      if (!lib.kit[sid]) errors.push(`${at}: unknown sound "${sid}" (kit: ${Object.keys(lib.kit).join(', ') || 'none, run node sfx/kit.mjs'})`);
      else if (+off > s.t[1] - s.t[0] + 1e-6) errors.push(`${at}: sound "${cue}" lands after the shot ends`);
      else if (!lib.kit[sid].loop && s.t[0] + +off - lib.kit[sid].peak_s < -1e-6) errors.push(`${at}: sound "${cue}" would start before the film (its peak is ${lib.kit[sid].peak_s}s in; land it at ${(lib.kit[sid].peak_s - s.t[0]).toFixed(2)} or later)`);
    }
    // picture layers: the schema checks ids; their kinds are checked here
    const k = (id) => ledger.assets.find((a) => a.id === id)?.kind;
    if (s.content.plate && !['image', 'video'].includes(k(s.content.plate))) errors.push(`${at}: plate "${s.content.plate}" is ${k(s.content.plate)}, not an image or video`);
    if (s.content.depth && (k(s.content.plate) !== 'image' || k(s.content.depth) !== 'image')) errors.push(`${at}: depth needs a still plate and a depth image (plate "${s.content.plate}" is ${k(s.content.plate)}, depth "${s.content.depth}" is ${k(s.content.depth)})`);
    for (const [what, id] of [['hero', s.content.hero], ...(s.overlays || []).map((o, j) => [`overlays/${j}`, o.asset])]) if (id && !['image', 'video'].includes(k(id))) errors.push(`${at}: ${what} "${id}" is ${k(id)}, not an image or video`);
    for (const f of s.brand || []) if (!spec.brand?.forms?.includes(f)) errors.push(`${at}: brand form "${f}" is not in brand.forms`);
    for (const c of s.claims || []) if (!(spec.claims || []).some((x) => x.id === c)) errors.push(`${at}: claim "${c}" is not in the claims list`);
  });
  const kindOf = (id) => ledger.assets.find((a) => a.id === id)?.kind;
  for (const [k, want] of [['music', 'audio'], ['vo', 'audio']]) {
    const id = spec.audio?.[k]?.asset;
    if (id && !['audio', 'video'].includes(kindOf(id))) errors.push(`audio.${k}: asset "${id}" is ${kindOf(id)}, not ${want}`);
  }
  if (spec.audio?.vo?.words && kindOf(spec.audio.vo.words) !== 'data') errors.push(`audio.vo.words: asset "${spec.audio.vo.words}" is not a word-timestamp JSON`);
  if (spec.shots.filter((s, i, a) => a.findIndex((x) => x.id === s.id) !== i).length) errors.push('shots: duplicate shot id');
  if (Math.abs(t - spec.output.length_s) > 1e-6) errors.push(`shots end at ${t}s but output.length_s is ${spec.output.length_s}s`);
  return errors;
}

function checkVars(block, vars, at, assetIds = []) {
  const errs = [];
  for (const k of Object.keys(vars)) if (!block.vars[k]) errs.push(`${at}: block "${block.id}" has no var "${k}" (vars: ${Object.keys(block.vars).join(', ')})`);
  for (const [k, d] of Object.entries(block.vars)) {
    const v = vars[k];
    if (v === undefined) { if (d.required) errs.push(`${at}: block "${block.id}" needs var "${k}"`); continue; }
    const type = d.type === 'enum' || d.type === 'asset' ? 'string' : d.type;
    if (typeof v !== type) errs.push(`${at}: var "${k}" must be a ${d.type}`);
    else if (d.type === 'asset' && !assetIds.includes(v)) errs.push(`${at}: var "${k}": unknown asset "${v}" (known: ${assetIds.join(', ') || 'none'})`);
    else if (d.options && !d.options.includes(v)) errs.push(`${at}: var "${k}" must be one of ${d.options.join(', ')}`);
    else if (d.maxLength && v.length > d.maxLength) errs.push(`${at}: var "${k}" is ${v.length} chars, max ${d.maxLength}`);
  }
  return errs;
}

const pointer = (obj, ptr) => ptr.split('/').slice(1).reduce((o, k) => o?.[k], obj);
const withDefaults = (block, vars) => Object.fromEntries(Object.entries(block.vars).map(([k, d]) => [k, vars[k] ?? d.default]));
// Copy a ledger asset into the project's assets/ and return the URL a composition uses for it (the same route plates take).
function assetUrl(id, ledger, projDir) {
  const a = resolveAsset(id, ledger);
  const name = `${a.id}${path.extname(a.abs)}`;
  fs.copyFileSync(a.abs, path.join(projDir, 'assets', name));
  return { asset: a, url: `assets/${name}` };
}
// Block vars of type "asset" arrive in ctx.vars as a ready URL string; an unknown id fails the build.
const blockVars = (block, vars, ledger, projDir) => {
  const v = withDefaults(block, vars);
  for (const [k, d] of Object.entries(block.vars)) if (d.type === 'asset' && v[k] !== undefined) {
    try { v[k] = assetUrl(v[k], ledger, projDir).url; } catch (e) { fail(`block "${block.id}" var "${k}": ${e.message}`); }
  }
  return v;
};

// "curves.ease-out-expo" -> the token's GSAP ease; "durations.hero" -> seconds
export function resolveMotion(look, tokens) {
  const m = {};
  for (const [k, ref] of Object.entries(look.motion)) {
    const [group, name] = ref.split('.');
    const tok = tokens[group]?.[name];
    if (tok === undefined) fail(`look "${look.id}" motion.${k} refers to unknown token "${ref}"`);
    m[k] = typeof tok === 'object' ? tok.gsap : tok;
  }
  return m;
}

// ---------- compile ----------
export function compile(spec, lib, ledger, projDir) {
  const look = lib.looks[spec.look.preset];
  const [W, H] = SIZES[spec.output.ratio];
  const u = Math.min(W, H) / 1080;
  const fps = spec.output.fps;
  const m = resolveMotion(look, lib.tokens);
  const sb = safeBox(spec.output, W, H);
  // Fonts a look marks `google` (OFL families HyperFrames does not bundle) get a Google Fonts <link> in every composition:
  // HyperFrames' lint accepts a family only when its own file declares it, and its compiler then embeds the faces at
  // render time (needs network on the first render; cached under ~/.cache/hyperframes/fonts). No such font -> no link.
  const gf = Object.values(look.fonts).filter((f) => f.google).map((f) => `family=${f.google}`);
  let fontLink = gf.length ? `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${gf.join('&')}&display=swap" />\n` : '';
  // [MF patch 2] VS_FONTS_DIR: a folder of local woff2 files named <family-slug>-<weight>-<style>.woff2. When every `google`
  // font of the look is there, the faces are copied into the project and declared with @font-face instead of the
  // Google Fonts link, so a render needs no network.
  if (gf.length && process.env.VS_FONTS_DIR) {
    const want = Object.values(look.fonts).filter((f) => f.google).map((f) => ({ f, file: `${f.family.toLowerCase().replace(/\s+/g, '-')}-${f.weight || 400}-${f.style || 'normal'}.woff2` }));
    const missing = want.filter((x) => !fs.existsSync(path.join(process.env.VS_FONTS_DIR, x.file)));
    if (!missing.length) {
      fs.mkdirSync(path.join(projDir, 'assets', 'fonts'), { recursive: true });
      for (const x of want) fs.copyFileSync(path.join(process.env.VS_FONTS_DIR, x.file), path.join(projDir, 'assets', 'fonts', x.file));
      fontLink = `<style>${want.map((x) => `@font-face{font-family:"${x.f.family}";src:url("assets/fonts/${x.file}") format("woff2");font-weight:${x.f.weight || 400};font-style:${x.f.style || 'normal'};font-display:block}`).join('')}</style>\n`;
    } else console.warn(`build: VS_FONTS_DIR lacks ${missing.map((x) => x.file).join(', ')}; using the Google Fonts link`);
  }
  // burnt-in captions own the bottom of the clear band: a shot's box ends above them while a caption is on screen in
  // that shot; shots with no caption keep the whole clear band (blocks sit lower and fill the frame)
  const capCues = spec.audio?.vo?.words ? captionCues(loadWords(resolveAsset(spec.audio.vo.words, ledger).abs).map((w) => ({ ...w, start: w.start + (spec.audio.vo.at_s || 0), end: w.end + (spec.audio.vo.at_s || 0) })), spec.output.length_s, spec.shots.slice(1).map((s) => s.t[0])) : [];
  const sbFull = sb, sbCap = { ...sb, h: Math.min(sb.h, captionTop(look, W, H, u) - sb.y) };
  fs.rmSync(projDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(projDir, 'compositions'), { recursive: true });
  fs.mkdirSync(path.join(projDir, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(projDir, 'hyperframes.json'), JSON.stringify({ paths: { blocks: 'compositions', components: 'compositions/components', assets: 'assets' }, media: { autoProxy: true } }, null, 2));

  const hosts = [], held = [];
  spec.shots.forEach((shot, i) => {
    const dur = +(shot.t[1] - shot.t[0]).toFixed(4);
    // shake: a wrapper around the camera for transition jolts (impact-frame), so they stack on the camera move's own
    // x / rotation instead of fighting it on one element (2026-11-29: lint overlapping_gsap_tweens on s04-cam)
    const id = shot.id, cam = `#${id}-cam`, shake = `#${id}-shake`;
    const rng = mulberry(hash(id));
    const sb = capCues.some((c) => c.t0 < shot.t[1] && c.t1 > shot.t[0]) ? sbCap : sbFull;
    const ctx = (p, extra = {}) => ({ p, look, m, tokens: lib.tokens, W, H, u, fps, dur, shot, rng, esc, cam, shake, sb, ...extra });
    const parts = []; // {html, css, js, outside, safe}

    parts.push(backdrop(id, look, W, H, rng));
    if (shot.content.plate) parts.push(plate(id, resolveAsset(shot.content.plate, ledger), projDir, dur, shot.content.depth && resolveAsset(shot.content.depth, ledger)));
    // hero: alpha clip or image above the plate, contained, at its own depth so camera moves parallax it against the plate
    if (shot.content.hero) parts.push({ html: layer(`${id}-hero`, resolveAsset(shot.content.hero, ledger), projDir, dur, { depth: HERO_DEPTH, box: 'inset:0', fit: 'contain' }) });
    // overlays: above plate and hero, below blocks; above_text ones go after the blocks (still under captions and transitions,
    // which are later in paint order). No data-depth: they ride the camera's scale but never slide off an edge.
    (shot.overlays || []).forEach((o, k) => parts.push({ top: !!o.above_text, html: layer(`${id}-ov${k}`, resolveAsset(o.asset, ledger), projDir, dur, { box: 'inset:0', fit: 'cover', wrap: `mix-blend-mode:${o.blend || 'screen'};opacity:${o.opacity ?? 1}` }) }));
    // content and text blocks lay out inside the platform safe box: W/H are the box, u stays the full canvas's
    const box = { W: sb.w, H: sb.h };
    // a block that returns fixed: true is locked to the frame: its own safe box sits outside the camera wrapper (above
    // it, under the transitions), so camera moves and motion cuts never push it across the frame edge
    const placed = (r) => (r.fixed ? { ...r, fixed: true } : { ...r, safe: true });
    // A block that sets camSafe: true lays out in the part of the safe box that stays inside it through this shot's
    // camera move (its end scale about the frame centre, plus rise and drift): the box shrinks by those margins and the
    // block's html sits in a wrapper inset by them. Blocks without the flag keep the whole box.
    const mv0 = shot.camera && lib.moves[shot.camera], cp = mv0?.params || {};
    const cs = Math.max(1, cp.scale_to ?? 1, cp.scale_from ?? 1), rise = ((cp.rise_pct || 0) / 100) * H, drift = ((cp.drift_pct || 0) / 100) * W + (cp.roll_deg ? 4 * u : 0);
    const fcx = W / 2 - sb.x, fcy = H / 2 - sb.y;
    const cm = cs === 1 && !drift && !rise ? [0, 0, 0, 0] : [fcy - (fcy - rise) / cs, sb.w - fcx - (sb.w - fcx - drift) / cs, sb.h - fcy - (sb.h - fcy + rise) / cs, fcx - (fcx - drift) / cs].map((v) => Math.max(0, Math.ceil(v)));
    // Blocks run on a sub-timeline that opens `lead` s in (first shot, and shots entered by a transition with lead_s; see
    // below), so their own clock runs to dur + lead: give them that length, or their idle motion ends `lead` s before the
    // cut (2026-11-23). Clips keep the shot's own length (their data-duration is film time).
    const prev = spec.shots[i - 1];
    const lead = i === 0 ? +(0.1 + 0.25 * m.enter_s).toFixed(3) : +(lib.moves[prev?.exit]?.lead_s || 0); // 0.3 s on candy: further in and hook-check loses its first-0.5 s motion
    const bdur = +(dur + lead).toFixed(4);
    const clipFix = (r) => (lead && r.html ? { ...r, html: r.html.split(`data-duration="${bdur}"`).join(`data-duration="${dur}"`) } : r);
    const render = (b, p, extra) => {
      if (!b.camSafe || !cm.some(Boolean)) return clipFix(b.render(ctx(p, { ...box, dur: bdur, lead, ...extra })));
      const r = clipFix(b.render(ctx(p, { ...box, dur: bdur, lead, ...extra, W: sb.w - cm[1] - cm[3], H: sb.h - cm[0] - cm[2] })));
      return { ...r, html: `<div style="position:absolute;top:${cm[0]}px;right:${cm[1]}px;bottom:${cm[2]}px;left:${cm[3]}px">${r.html || ''}</div>` };
    };
    if (shot.content.block) {
      const b = lib.blocks[shot.content.block];
      const hold = +(shot.content.hold_s || 0);
      const r = render(b, `${id}-c`, { ...(hold ? { dur: +(dur + hold).toFixed(4) } : {}), vars: blockVars(b, shot.content.vars || {}, ledger, projDir) });
      // opt-in (v4) content.hold_s: a fixed block outlives its shot on its own composition/track, across the cut
      if (hold) {
        if (!r.fixed) fail(`shot ${id}: content.hold_s needs a block locked to the frame (fixed: true)`);
        if (i === 0) fail(`shot ${id}: content.hold_s is not supported on the first shot`);
        if (shot.t[1] + hold > spec.output.length_s + 1e-6) fail(`shot ${id}: content.hold_s runs past the end of the film`);
        held.push({ id: `${id}-hold`, t0: shot.t[0], dur: +(dur + hold).toFixed(4), r });
      } else parts.push(placed(r));
    }
    if (shot.text) {
      const b = lib.blocks[shot.text.style];
      parts.push(placed(render(b, `${id}-t`, { vars: blockVars(b, { ...(shot.text.vars || {}), say: shot.text.say }, ledger, projDir) })));
    }
    // extra blocks (a mascot, a chip row, a note beside the main block): same safe box and rules, prefix <shot>-e<k>
    (shot.extras || []).forEach((x, k) => {
      const b = lib.blocks[x.block];
      parts.push(placed(render(b, `${id}-e${k}`, { vars: blockVars(b, x.vars || {}, ledger, projDir) })));
    });
    if (shot.camera) { const mv = lib.moves[shot.camera]; parts.push({ js: mv.camera.call(mv, ctx(`${id}-cam`)) }); }
    if (prev?.exit) { const mv = lib.moves[prev.exit]; parts.push({ ...mv.in.call(mv, ctx(`${id}-xi`)), outside: true }); }
    if (shot.exit) { const mv = lib.moves[shot.exit]; parts.push({ ...mv.out.call(mv, ctx(`${id}-xo`)), outside: true }); }

    const inside = parts.filter((x) => !x.outside && !x.safe && !x.top && !x.fixed), safe = parts.filter((x) => x.safe), fixed = parts.filter((x) => x.fixed);
    const outside = [...(fixed.length ? [{ html: `<div id="${id}-fsafe" style="position:absolute;left:${sb.x}px;top:${sb.y}px;width:${sb.w}px;height:${sb.h}px">\n${fixed.map((x) => x.html || '').join('\n')}\n</div>` }] : []), ...parts.filter((x) => x.outside)];
    // no data-depth on the safe box: camera moves reach the blocks' own [data-depth] wrappers through it
    if (safe.length) inside.push({ html: `<div id="${id}-safe" style="position:absolute;left:${sb.x}px;top:${sb.y}px;width:${sb.w}px;height:${sb.h}px">\n${safe.map((x) => x.html || '').join('\n')}\n</div>` });
    inside.push(...parts.filter((x) => x.top));
    // Frame 0 is the platform thumbnail, so the first shot opens part-way through its blocks' entrance: their tweens run
    // on a paused sub-timeline whose playhead starts `lead` s in (mostly arrived at t=0, still settling after). Camera,
    // transitions, sound cues, captions and later shots keep their times. (A negative tl position won't do: GSAP re-zeroes it.)
    // a shot entered by a transition that sets lead_s (blur-zoom) also opens part-way in, so its hero is there on the cut
    const blockJs = [...safe, ...fixed].map((x) => x.js || '').join('\n');
    const js = parts.filter((x) => !(lead && (x.safe || x.fixed))).map((x) => x.js || '').join('\n')
      + (lead && blockJs ? `\n{ const sub = ((tl) => {\n${blockJs}\nreturn tl;\n})(gsap.timeline({ paused: true }));\ntl.add(sub.tweenFromTo(Math.min(${lead}, sub.duration()), sub.duration()), 0); }` : '');
    if (/ease\s*:\s*["'](none|linear)["']/.test(js)) fail(`shot ${id}: linear easing is banned (library bug in a block or move)`);
    fs.writeFileSync(path.join(projDir, 'compositions', `${id}.html`), `<template>
${fontLink}<style>
#root{position:absolute;inset:0;overflow:hidden;background:${look.palette.bg}}
#${id}-shake,#${id}-cam{position:absolute;inset:0}
${parts.map((x) => x.css || '').join('\n')}
</style>
<div id="root" data-composition-id="${id}" data-width="${W}" data-height="${H}">
<div id="${id}-shake"><div id="${id}-cam">
${inside.map((x) => x.html || '').join('\n')}
</div></div>
${outside.map((x) => x.html || '').join('\n')}
</div>
<script>
(function(){
const tl = gsap.timeline({ paused: true });
${js}
window.__timelines["${id}"] = tl;
})();
</script>
</template>
`);
    hosts.push(`<div id="${id}" data-composition-id="${id}" data-composition-src="compositions/${id}.html" data-start="${shot.t[0]}" data-duration="${dur}" data-track-index="1" data-track-kind="graphics" data-width="${W}" data-height="${H}"></div>`);
  });

  // held blocks (content.hold_s): one composition each, each on its own track (3, 4, ...: held lines may overlap), same safe box;
  // z-index 60 keeps a held line above the transitions (theirs is 50), so an occluder wipe cannot blank it mid-hold
  held.forEach(({ id, t0, dur, r }, k) => {
    const js = r.js || '';
    if (/ease\s*:\s*["'](none|linear)["']/.test(js)) fail(`${id}: linear easing is banned (library bug in a block)`);
    fs.writeFileSync(path.join(projDir, 'compositions', `${id}.html`), `<template>
${fontLink}<style>
#root{position:absolute;inset:0;overflow:hidden}
${r.css || ''}
</style>
<div id="root" data-composition-id="${id}" data-width="${W}" data-height="${H}">
<div id="${id}-fsafe" style="position:absolute;left:${sb.x}px;top:${sb.y}px;width:${sb.w}px;height:${sb.h}px">
${r.html || ''}
</div>
</div>
<script>
(function(){
const tl = gsap.timeline({ paused: true });
${js}
window.__timelines["${id}"] = tl;
})();
</script>
</template>
`);
    hosts.push(`<div id="${id}" data-composition-id="${id}" data-composition-src="compositions/${id}.html" data-start="${t0}" data-duration="${dur}" data-track-index="${3 + k}" data-track-kind="graphics" data-width="${W}" data-height="${H}" style="z-index:60"></div>`);
  });

  // Captions: one composition over the whole film on its own track, timed from the VO's word timestamps.
  let captions = [];
  if (spec.audio?.vo?.words) {
    const L = spec.output.length_s;
    captions = capCues;
    const cap = lib.blocks.captions;
    const part = cap.render({ p: 'cap', look, m, tokens: lib.tokens, W, H, u, fps, dur: L, esc, captions, keywords: spec.audio.vo.keywords || [], centre: spec.output.ratio === '9:16' && ['reels', 'shorts'].includes(spec.output.platform) });
    if (/ease\s*:\s*["'](none|linear)["']/.test(part.js)) fail('captions: linear easing is banned (library bug in blocks/captions.mjs)');
    fs.writeFileSync(path.join(projDir, 'compositions', 'captions.html'), `<template>
<style>
#root{position:absolute;inset:0;overflow:hidden}
${part.css}
</style>
<div id="root" data-composition-id="captions" data-width="${W}" data-height="${H}">
${part.html}
</div>
<script>
(function(){
const tl = gsap.timeline({ paused: true });
${part.js}
window.__timelines["captions"] = tl;
})();
</script>
</template>
`);
    hosts.push(`<div id="captions" data-composition-id="captions" data-composition-src="compositions/captions.html" data-start="0" data-duration="${L}" data-track-index="2" data-track-kind="captions" data-width="${W}" data-height="${H}"></div>`);
  }

  const families = [...new Set(Object.values(look.fonts).map((f) => f.family))];
  fs.writeFileSync(path.join(projDir, 'index.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${W}, height=${H}" />
<!-- compiled by video-studio/build.mjs from a spec; edit the spec, not this file. look: ${look.id}; fonts: ${families.join(', ')} -->
<script src="${GSAP}"></script>
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:${look.palette.bg}}
#root{position:relative;width:100%;height:100%}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${spec.output.length_s}" data-width="${W}" data-height="${H}" data-fps="${fps}">
${hosts.join('\n')}
</div>
<script>
const tl = gsap.timeline({ paused: true });
window.__timelines["main"] = tl;
tl.seek(0);
</script>
</body>
</html>
`);
  return { look, W, H, fps, m, captions };
}

// Word timestamps in any of the shapes the local tools write: qa/audio.py words {words:[{w,start,end}]},
// hyperframes transcribe [{text,start,end}], per-line word maps {lineId:[[w,start,end]]}. -> [{ w, start, end }]
function loadWords(file) {
  const j = readJson(file);
  const list = Array.isArray(j) ? j : Array.isArray(j.words) ? j.words : Object.values(j).flat();
  const words = list.map((x) => Array.isArray(x) ? { w: x[0], start: x[1], end: x[2] } : { w: x.w ?? x.word ?? x.text, start: x.start, end: x.end });
  if (!words.length || words.some((w) => typeof w.w !== 'string' || !(w.end >= w.start))) fail(`word timestamps ${file} are empty or malformed`);
  return words;
}

// Full-bleed gradient plus three soft palette blobs at different depths, so camera moves always have parallax to work with.
function backdrop(id, look, W, H, rng) {
  const b = look.backdrop;
  const blobs = b.blobs.map((col, i) => {
    const d = Math.round((0.55 + rng() * 0.4) * Math.max(W, H) * 0.6);
    const x = Math.round(rng() * W - d / 2), y = Math.round(((i + 0.5) / b.blobs.length) * H - d / 2 + (rng() - 0.5) * H * 0.2);
    return `<div id="${id}-blob${i}" data-depth="${[0.35, 0.55, 0.75][i] ?? 0.5}" style="position:absolute;left:${x}px;top:${y}px;width:${d}px;height:${d}px;border-radius:50%;background:radial-gradient(circle, ${col} 0%, transparent 68%);opacity:${b.blob_opacity ?? 0.55}"></div>`;
  });
  // optional faint dot grid (look.backdrop.dots), just above the gradient so the glows tint it
  const g = b.dots, dots = g ? `\n<div id="${id}-dots" data-depth="0.15" style="position:absolute;inset:-8%;opacity:${g.opacity};background-image:radial-gradient(circle, ${g.color} ${(g.size / 2).toFixed(2)}px, transparent ${(g.size / 2 + 0.8).toFixed(2)}px);background-size:${g.gap}px ${g.gap}px"></div>` : '';
  // optional extra corner glow (look.backdrop.corner_glow: { color, opacity, at: 'top right' | 'bottom left' | ... })
  const cg = b.corner_glow;
  if (cg) blobs.push(`<div id="${id}-glow" data-depth="0.3" style="position:absolute;inset:-8%;opacity:${cg.opacity};background:radial-gradient(circle at ${cg.at || 'top right'}, ${cg.color} 0%, transparent 55%)"></div>`);
  return { html: `<div id="${id}-bd" data-depth="0.1" style="position:absolute;inset:-8%;background:linear-gradient(160deg, ${b.from}, ${b.to})"></div>${dots}\n${blobs.join('\n')}` };
}

// One picture layer: an image or a muted timed <video> filling `box` (CSS) with object-fit `fit`, wrapped at `depth`.
// `wrap` adds wrapper styles (blend, opacity). Video shorter than the shot loops (see media()).
function layer(el, asset, projDir, dur, { depth, box, fit, wrap = '' }) {
  const m = media(asset, projDir, dur);
  const d = depth === undefined ? '' : ` data-depth="${depth}"`;
  const fill = `position:absolute;left:0;top:0;width:100%;height:100%;object-fit:${fit}`;
  const inner = asset.kind === 'image' ? `<img id="${el}" src="${m.src}" alt="" style="${fill}" />`
    : `<video id="${el}" class="clip" data-start="0" data-duration="${dur}" src="${m.src}"${m.loop ? ' loop' : ''} muted playsinline style="${fill}"></video>`;
  return `<div id="${el}-wrap"${d} style="position:absolute;${box};${wrap}">${inner}</div>`;
}
const HERO_DEPTH = 0.6; // between the plate layers (0.2-0.7) and text blocks (~0.8-1)
const PLATE_BOX = 'inset:-6%'; // oversized so camera moves never show an edge

function plate(id, asset, projDir, dur, depthAsset) {
  if (!['image', 'video'].includes(asset.kind)) fail(`asset "${asset.id}" is ${asset.kind}; a plate must be an image or video`);
  if (!depthAsset) return { html: layer(`${id}-plate`, asset, projDir, dur, { depth: 0.2, box: PLATE_BOX, fit: 'cover' }) };
  const names = depthLayers(asset, depthAsset, projDir);
  return { html: names.map((n, k) => `<div id="${id}-plate${k}" data-depth="${DEPTH_LAYERS[k]}" style="position:absolute;${PLATE_BOX}"><img src="assets/${n}" alt="" style="position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover" /></div>`).join('\n') };
}

// HyperFrames 0.9.69 on <video>: without `loop` a clip past its source end holds its last frame (media time is clamped);
// with `loop` media time wraps modulo the source length, in preview and in render (frame index % frame count).
// So a clip shorter than its shot gets `loop`. A closed Blender loop (frame N+1 = frame 1) wraps cleanly as it is; a clip
// whose wrap (last frame -> first) is a bigger jump than an ordinary frame step (PSNR more than 3 dB lower, measured; the
// steam, light-leak and hero samples are not loops) is rebuilt here as a ping-pong (forward, then reversed without the end
// frames) so the wrap never jumps. ponytail: ping-pong reverses the motion; a tail-to-head crossfade would keep its
// direction but ghosts solid alpha heroes. Add it per role if reversed steam ever reads wrong.
function media(asset, projDir, dur) {
  const ext = path.extname(asset.abs), name = `${asset.id}${ext}`, dst = path.join(projDir, 'assets', name);
  const short = asset.kind === 'video' && asset.duration && asset.duration < dur - 1e-3;
  const n = Math.round(asset.duration * asset.fps);
  if (!short || psnr(asset.abs, n - 1, 0) >= Math.min(40, psnr(asset.abs, 0, 1) - 3, psnr(asset.abs, n - 2, n - 1) - 3)) {
    if (!fs.existsSync(dst)) fs.copyFileSync(asset.abs, dst);
    return { src: `assets/${name}`, loop: short };
  }
  const pp = `${asset.id}-pingpong${ext}`, out = path.join(projDir, 'assets', pp);
  if (!fs.existsSync(out)) {
    const webm = ext === '.webm';
    const dec = webm ? ['-c:v', 'libvpx-vp9'] : []; // libvpx decodes the alpha plane; ffmpeg's native vp9 drops it
    const enc = webm ? ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', '18', '-b:v', '0', '-auto-alt-ref', '0'] : ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '14', '-g', String(Math.round(asset.fps))];
    run('ffmpeg', ['-v', 'error', '-y', ...dec, '-i', asset.abs, '-filter_complex', `[0:v]split[a][b];[b]trim=start_frame=1:end_frame=${n - 1},reverse[r];[a][r]concat=n=2:v=1:a=0[out]`, '-map', '[out]', '-an', ...enc, '-threads', '1', '-fflags', '+bitexact', out]); // bitexact: no random WebM segment UID
  }
  return { src: `assets/${pp}`, loop: true };
}
export function psnr(file, a, b) { // PSNR (dB) between frames a and b of one clip
  const r = spawnSync('ffmpeg', ['-v', 'info', '-i', file, '-i', file, '-filter_complex', `[0:v]select='eq(n\,${a})',setpts=PTS-STARTPTS[a];[1:v]select='eq(n\,${b})',setpts=PTS-STARTPTS[b];[a][b]psnr`, '-f', 'null', '-'], { encoding: 'utf8' });
  const v = /average:([0-9.]+|inf)/.exec(r.stderr || '')?.[1];
  return v === 'inf' ? Infinity : Number(v) || 0;
}

// Still plate + depth image -> far / mid / near RGBA layers. The depth runs near = white (blender/README.md: 16-bit
// disparity; checked on bl-still-shafts-depth: floor by the lens white, far window black). Cuts sit at the depth's
// natural breaks (3-class Otsu on its histogram). A layer's alpha ramps across a band of +-R depth levels around its cut
// (then 1 px grow, feather): at an object edge depth jumps, so the edge stays crisp; on a smooth surface (the shafts floor)
// the ramp is tens of px wide, so two layers cross-fade there instead of tearing along a line. Each layer's hole, where
// the next nearer layer is fully opaque (grown ~short/90 px to swallow DOF halos and edge fringe), is filled by a
// normalised gaussian blur of the pixels around it, so a nearer layer sliding away shows background, not a copy of itself.
// At rest the stack composites back to the plate. ponytail: one blur radius (short side / 8); a hole much wider than ~3x
// that fills dark. Add a second, wider pass then.
export const DEPTH_LAYERS = [0.2, 0.45, 0.7];
export function depthLayers(plateA, depthA, projDir) {
  const [w, h] = run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', plateA.abs], { capture: true }).trim().split(',').map(Number);
  const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', depthA.abs, '-vf', `scale=${w}:${h},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 }).stdout;
  if (!raw || raw.length !== w * h) fail(`depth "${depthA.id}": could not read it at ${w}x${h}`);
  const hist = new Array(256).fill(0);
  for (const v of raw) hist[v]++;
  const [t1, t2] = otsu3(hist);
  const R = Math.max(1, Math.min(16, Math.floor((t2 - t1) / 2)));
  const short = Math.min(w, h), S = Math.round(short / 8), grow = 'dilation,'.repeat(Math.max(3, Math.round(short / 90))), soft = Math.max(1, short / 270).toFixed(1);
  const step = (T) => { const e = `'if(gte(val,${T * 257}),65535,0)'`; return `lut=c0=${e}:c1=${e}:c2=${e}`; };
  const ramp = (T) => `lut=c0='clip((val-${(T - R) * 257})*65535/${2 * R * 257},0,65535)'`;
  return [[0, t1], [t1, t2], [t2, null]].map(([lo, next], k) => {
    const name = `${plateA.id}-z${k}.png`;
    // ponytail: inputs are opened twice instead of split: with split, alphamerge here came out fully transparent
    // (ffmpeg 8.0.1, still images, -frames:v 1)
    const sc = `scale=${w}:${h}:flags=bicubic,format=gbrp16le`;
    let g = '';
    if (next === null) g += '[0:v]format=rgb24[rgb];';
    else g += `[3:v]${sc},${step(Math.min(255, next + R))},${grow}split[h1][h2];[h1]negate,split[k1][k2];[0:v]format=gbrp16le[i1];[2:v]format=gbrp16le[i2];`
      + `[i1][k1]blend=all_expr='A*B/65535'[pm];[pm]gblur=sigma=${S}[pmb];[k2]gblur=sigma=${S}[kb];`
      + `[pmb][kb]blend=all_expr='if(gt(B\,0)\,min(65535\,A*65535/B)\,0)'[fl];[i2][fl][h2]maskedmerge,format=rgb24[rgb];`;
    g += `[1:v]${sc},extractplanes=g,${lo === 0 ? 'lut=c0=65535' : `${ramp(lo)},dilation,gblur=sigma=${soft}`},format=gray[a];[rgb][a]alphamerge[out]`;
    const ins = [plateA.abs, depthA.abs, plateA.abs, depthA.abs].slice(0, next === null ? 2 : 4).flatMap((f) => ['-i', f]);
    run('ffmpeg', ['-v', 'error', '-y', ...ins, '-filter_complex', g, '-map', '[out]', '-frames:v', '1', path.join(projDir, 'assets', name)]);
    return name;
  });
}
// Two thresholds that maximise between-class variance over a 256-bin histogram (multi-level Otsu). Returns [t1, t2]:
// classes are [0, t1), [t1, t2), [t2, 255].
export function otsu3(hist) {
  const P = [0], M = [0];
  hist.forEach((c, i) => { P.push(P[i] + c); M.push(M[i] + c * i); });
  const cls = (a, b) => { const p = P[b] - P[a]; return p ? (M[b] - M[a]) ** 2 / p : 0; };
  let best = [-1, 85, 170];
  for (let a = 1; a < 255; a++) for (let b = a + 1; b < 256; b++) {
    const v = cls(0, a) + cls(a, b) + cls(b, 256);
    if (v > best[0]) best = [v, a, b];
  }
  return best.slice(1);
}

// ---------- render + post ----------
const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { stdio: opts.capture ? 'pipe' : 'inherit', encoding: 'utf8', cwd: opts.cwd || ROOT, maxBuffer: 64 << 20 });
  if (r.status !== 0) fail(`${path.basename(cmd)} ${args.slice(0, 3).join(' ')} failed (exit ${r.status})${opts.capture ? `\n${(r.stdout || '').slice(-2000)}${(r.stderr || '').slice(-2000)}` : ''}`);
  return r.stdout;
};
// ponytail: one machine-wide lock so two builds never run HyperFrames at once (low RAM). Held until this process exits.
// Ceiling: a lock older than 30 min is treated as dead and taken over; raise that if a single build ever runs longer.
const LOCK = path.join(os.tmpdir(), 'video-studio-render.lock');
let locked = false;
export const lock = () => {
  if (locked) return;
  for (let said = false; ; ) {
    try { fs.mkdirSync(LOCK); break; } catch {
      try { if (Date.now() - fs.statSync(LOCK).mtimeMs > 30 * 60e3) { fs.rmdirSync(LOCK); continue; } } catch { continue; }
      if (!said) { console.error('build: another build is rendering, waiting for it to finish...'); said = true; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000);
    }
  }
  locked = true;
  process.on('exit', () => { try { fs.rmdirSync(LOCK); } catch {} });
};
const hf = (args, opts) => { lock(); return run(process.execPath, [HF, ...args], opts); };

// Route chosen for LUT/grain/vignette: one ffmpeg post pass on the rendered pixels (rule 11 says no CSS filters for grades).
// LUT first, then texture (halation = blurred screen blend; paper = static luma noise), vignette, temporal grain last.
// ffmpeg's noise filter has a fixed default seed, so the grain is deterministic.
export function postFilter(look, lutId, short, scaleH) {
  // packed rgb24 into lut3d: on planar gbrp input this ffmpeg build writes garbage into the right-most columns
  const f = [`[0:v]format=rgb24,lut3d=file=luts/${lutId}.cube`];
  const tex = look.texture || { type: 'none' };
  let chain;
  if (tex.type === 'halation') {
    // blend in planar RGB: if ffmpeg negotiates YUV here, screen mode also brightens chroma and tints everything magenta
    f[0] += `,format=gbrp,split[a][b];[b]gblur=sigma=${Math.round(short * 0.014)}[bl];[a][bl]blend=all_mode=screen:all_opacity=${tex.strength_pct / 100}`;
  }
  chain = ',format=yuv420p';
  if (tex.type === 'paper') chain += `,noise=c0s=${tex.strength_pct}:c0f=u`;
  if (look.vignette_pct > 0) chain += `,vignette=angle=${((look.vignette_pct / 100) * (Math.PI / 2)).toFixed(4)}`;
  if (look.grain_pct > 0) chain += `,noise=c0s=${look.grain_pct}:c0f=t+u`;
  if (scaleH) chain += `,scale=-2:${scaleH}:flags=lanczos`;
  return f[0] + chain + '[out]';
}

function post(input, output, look, lutId, short, { scaleH, still } = {}) {
  const enc = still ? ['-frames:v', '1'] : ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', scaleH ? '23' : '14', '-preset', scaleH ? 'veryfast' : 'slow', '-an'];
  run('ffmpeg', ['-v', 'error', '-y', '-i', input, '-filter_complex', postFilter(look, lutId, short, scaleH), '-map', '[out]', ...enc, output]);
}

// ---------- audio ----------
// The mix is real-sfx's mix.py (house rule: the installed media tools place and level sounds): it puts each kit
// sound's measured peak on its cue time (anchor "peak"), ducks music under the VO, gains the master toward the
// spec's loudness target and holds the true-peak ceiling after the AAC encode.
const MIX = path.join(process.env.REAL_SFX_DIR || path.join(os.homedir(), '.claude', 'skills', 'real-sfx-full'), 'scripts', 'mix.py');
const MUSIC_DB = -6; // default music trim under VO and SFX; a spec overrides it with audio.music.gain_db

// Sound cues as film times: id@offset -> the sound's peak lands at shot start + offset. Exported for qa.mjs.
export function soundCues(spec, lib) {
  return spec.shots.flatMap((s) => (s.sound || []).map((cue) => {
    const [id, off, gain] = cue.split('@'), k = lib.kit[id], t = +(s.t[0] + +off).toFixed(4);
    return { shot: s.id, id, t, file: k.abs, peak_s: k.peak_s, role: k.role, ...(gain ? { gain_db: +gain } : {}), ...(k.loop ? { loop: true, loop_to: +(s.t[1] - t).toFixed(3) } : {}) };
  }));
}

function mixAudio(spec, lib, ledger, outDir, stage, video, out) {
  const cues = soundCues(spec, lib), a = spec.audio || {};
  if (!cues.length && !a.music && !a.vo) return null;
  // [MF patch 3] no mixer or no kit on this machine: leave the export silent rather than fail after the render
  if (process.env.VS_NO_SOUND === '1' || !fs.existsSync(MIX) || !Object.keys(lib.kit).length) { console.warn('build: audio skipped (VS_NO_SOUND=1, or real-sfx mix.py / the sfx kit is not installed): the export is silent'); return null; }
  const work = path.join(outDir, `audio-${stage}`);
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const stage_ = (id, name) => { const x = resolveAsset(id, ledger), f = path.join(work, name + path.extname(x.abs)); fs.copyFileSync(x.abs, f); return f; };
  const base = [];
  if (a.music) base.push({ file: stage_(a.music.asset, 'music'), gain_db: a.music.gain_db ?? MUSIC_DB });
  if (a.vo) base.push({ file: stage_(a.vo.asset, 'voice'), offset: a.vo.at_s || 0 }); // mix.py keys ducking on "voice" in the name
  const sheet = cues.map((c) => ({ t: c.t, label: `${c.shot} ${c.id}`, file: c.file, role: c.role, ...(c.gain_db != null ? { gain_db: c.gain_db } : {}), ...(c.loop ? { anchor: 'start', loop_to: c.loop_to } : { anchor: 'peak' }) }));
  // ponytail: mix.py refuses an empty cue sheet, so a film with only music/VO gets one silent placeholder cue
  if (!sheet.length) sheet.push({ t: 0, label: 'placeholder (no sound cues)', file: Object.values(lib.kit)[0].abs, role: 'ui', anchor: 'start', gain_db: -120 });
  const cuesFile = path.join(work, 'cues.json');
  fs.writeFileSync(cuesFile, JSON.stringify({ video, base_audio: base, cues: sheet }, null, 2));
  const L = a.loudness || {};
  const args = [MIX, cuesFile, '--out', path.join(work, 'mix.mp4'), '--target-lufs', String(L.lufs ?? -14), '--ceiling-db', String(L.true_peak ?? -1), '--no-match-layer', '--no-tonal-fit'];
  if (a.vo) args.push('--voice-safe');
  // opt-in (v3 remix): how hard the SFX duck under speech, and one trim for every SFX cue (mix.py --voice-depth / --sfx-trim-db)
  if (a.vo && a.sfx?.voice_depth) args.push('--voice-depth', a.sfx.voice_depth);
  if (a.sfx?.trim_db) args.push('--sfx-trim-db', String(a.sfx.trim_db));
  if (a.vo && a.music) args.push('--duck-music');
  run('python', args, { capture: true });
  fs.copyFileSync(path.join(work, 'mix.mp4'), out);
  return work;
}

// ---------- main ----------
async function main() {
  const argv = process.argv.slice(2);
  const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv.splice(i, 2)[1] : undefined; };
  const stage = opt('--stage'), lookOverride = opt('--look');
  const specPath = argv[0];
  if (!specPath || !['stills', 'preview', 'final'].includes(stage)) fail('usage: node build.mjs <spec.yaml> --stage stills|preview|final [--look <look-id>]');
  let spec;
  try { spec = YAML.parse(fs.readFileSync(specPath, 'utf8')); } catch (e) { fail(`cannot read spec ${specPath}: ${e.message}`); }
  if (lookOverride) spec.look = { preset: lookOverride };

  const lib = await loadLibrary();
  const ledger = loadLedger();
  // [MF patch 3] no sound kit on this machine (sfx/ missing) or VS_NO_SOUND=1: drop the spec's sound cues instead of
  // rejecting the spec; the picture builds and the export is silent.
  if (process.env.VS_NO_SOUND === '1' || !Object.keys(lib.kit).length) {
    const n = spec.shots.reduce((k, s) => k + (s.sound || []).length, 0);
    for (const s of spec.shots) delete s.sound;
    if (n) console.warn(`build: no sound kit (sfx/kit.json missing or VS_NO_SOUND=1): ${n} sound cue(s) ignored`);
  }
  const errors = validate(spec, lib, ledger);
  if (errors.length) fail(`spec rejected (${errors.length}):\n  - ${errors.join('\n  - ')}`);

  const outDir = path.join(path.dirname(path.resolve(specPath)), 'out', spec.look.preset);
  const projDir = path.join(outDir, 'project');
  const { look, W, H, fps, captions } = compile(spec, lib, ledger, projDir);
  const lutId = spec.look.lut || look.lut;
  const short = Math.min(W, H);
  console.log(`compiled ${spec.shots.length} shots -> ${projDir} (look ${look.id}, LUT ${lutId}, ${W}x${H})`);
  // what was built, for qa.mjs: caption timing and resolved sound cues (film seconds)
  fs.writeFileSync(path.join(outDir, 'timeline.json'), JSON.stringify({
    look: look.id, W, H, fps, length_s: spec.output.length_s,
    shots: spec.shots.map((s) => ({ id: s.id, t: s.t })),
    captions, sounds: soundCues(spec, lib).map(({ file, ...c }) => ({ ...c, file: path.relative(ROOT, file).split(path.sep).join('/') })),
    vo: spec.audio?.vo ? { asset: spec.audio.vo.asset, at_s: spec.audio.vo.at_s || 0 } : null,
  }, null, 2));

  const lint = JSON.parse(hf(['lint', projDir, '--json'], { capture: true }) || '{}');
  const findings = lint.findings || lint.results || [];
  const lintErrors = findings.filter((x) => x.severity === 'error');
  for (const x of findings) console.log(`  lint ${x.severity}: ${x.code || x.rule} ${x.message || ''}`.slice(0, 220));
  if (lintErrors.length) fail(`HyperFrames lint found ${lintErrors.length} error(s) in the compiled project`);

  if (stage === 'stills') {
    const raw = path.join(outDir, 'stills-raw'), stills = path.join(outDir, 'stills');
    fs.rmSync(stills, { recursive: true, force: true });
    fs.mkdirSync(stills, { recursive: true });
    const times = spec.shots.map((s) => +(s.t[0] + (s.t[1] - s.t[0]) * 0.6).toFixed(3));
    hf(['snapshot', projDir, '--at', times.join(','), '--no-end', '-o', raw], { capture: true });
    const pngs = fs.readdirSync(raw).filter((f) => f.endsWith('.png'));
    const files = spec.shots.map((s, i) => {
      const src = pngs.find((f) => f.endsWith(`at-${times[i]}s.png`));
      if (!src) fail(`snapshot produced no still for ${s.id} at ${times[i]}s`);
      const out = path.join(stills, `${s.id}.png`);
      post(path.join(raw, src), out, look, lutId, short, { still: true });
      return out;
    });
    const sheet = path.join(outDir, 'contact.jpg');
    const scaled = files.map((_, i) => `[${i}:v]scale=360:-2[v${i}]`).join(';');
    const stack = files.length > 1 ? `;${files.map((_, i) => `[v${i}]`).join('')}hstack=inputs=${files.length}[out]` : ';[v0]null[out]';
    run('ffmpeg', ['-v', 'error', '-y', ...files.flatMap((f) => ['-i', f]), '-filter_complex', scaled + stack, '-map', '[out]', '-frames:v', '1', sheet]);
    console.log(`stills: ${stills}\ncontact sheet: ${sheet}`);
  } else {
    const raw = path.join(outDir, `${stage}-raw.mp4`);
    // VS_WORKERS=<n> caps HyperFrames' capture workers (default: its own auto count); 1 = sequential, for a loaded machine
    hf(['render', projDir, '-o', raw, '--quality', stage === 'preview' ? 'draft' : 'delivery', '--quiet', ...(process.env.VS_WORKERS ? ['--workers', process.env.VS_WORKERS] : [])]);
    const out = path.join(outDir, `${stage}.mp4`), silent = path.join(outDir, `${stage}-video.mp4`);
    post(raw, silent, look, lutId, short, { scaleH: stage === 'preview' ? Math.round(H / 2 / 2) * 2 : undefined });
    const work = mixAudio(spec, lib, ledger, outDir, stage, silent, out);
    if (work) console.log(`audio: mixed by real-sfx mix.py (${work})`);
    else fs.copyFileSync(silent, out);
    console.log(`${stage}: ${out}`);
  }
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) main();
