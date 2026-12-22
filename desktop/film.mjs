#!/usr/bin/env node
// Motion Foundry film tool: cut real footage from a shot list (film.json).
//   node desktop/film.mjs init <clip> [--dir folder]   new film.json: transcribes, drops dead air, one shot per phrase
//   node desktop/film.mjs cut <film.json>              rough cut page in the browser: click words out, reorder, save
//   node desktop/film.mjs check <film.json>            craft and footage problems (exit 1 on a fail)
//   node desktop/film.mjs rough <film.json>            fast small edit, no finishing, to judge pacing
//   node desktop/film.mjs cutout <film.json>           cut the subject out of the shots that need depth
//   node desktop/film.mjs storyboard <film.json>       one picture: start, middle and end of every shot
//   node desktop/film.mjs render <film.json> [--only id,id] [--force id,id] [--draft] [--out x.mp4]
//   node desktop/film.mjs sound <film.json>            new sound under the saved picture
//   node desktop/film.mjs open <film.json>             write the whole film as scene.json for the Motion Foundry window
//   node desktop/film.mjs live <film.json>             open Motion Foundry and watch the film change as film.json is edited
//   node desktop/film.mjs vocabulary                   every look, lens, light, move, transition and ramp
// Working files live in .film/ next to film.json. A shot is rendered again only when something it depends on changed.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { C, compile, timeline, beats, check, spokenWords, setOf, fxOf, moveOf, speedOf, cutOf, TITLE_STYLES } from './film/compile.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..');
const argv = process.argv.slice(2), cmd = argv[0], VALUED = ['--dir', '--only', '--force', '--out', '--look', '--port', '--size'];
const opt = (n) => { const i = argv.indexOf(n); return i > 0 ? argv[i + 1] : null; }, has = (n) => argv.includes(n);
const pos = argv.slice(1).filter((a, i, l) => !a.startsWith('--') && !VALUED.includes(l[i - 1]));
const die = (m, code = 1) => { console.error('film: ' + m); process.exit(code); };
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
const secs = (t0) => ((Date.now() - t0) / 1000).toFixed(1) + ' s';
const slash = (p) => p.replace(/\\/g, '/');

function ff(args, bin = 'ffmpeg') {
  const r = spawnSync(bin, bin === 'ffmpeg' ? ['-v', 'error', '-nostdin', '-y', ...args] : ['-v', 'error', ...args], { encoding: 'utf8', maxBuffer: 1 << 28, windowsHide: true });
  if (r.error) die(r.error.code === 'ENOENT' ? `${bin} is not on PATH. Install ffmpeg.` : r.error.message);
  if (r.status !== 0) throw new Error(`${bin}: ${(r.stderr || '').trim().split('\n').slice(-3).join(' | ')}`);
  return r.stdout;
}
function probe(file) {
  const j = JSON.parse(ff(['-show_streams', '-show_format', '-of', 'json', file], 'ffprobe')), v = j.streams.find((s) => s.codec_type === 'video'), a = j.streams.find((s) => s.codec_type === 'audio');
  if (!v) throw new Error(`${file} has no picture.`);
  const rot = Math.abs(+((v.side_data_list || []).find((d) => d.rotation != null) || {}).rotation || 0), turned = rot % 180 === 90;
  return { w: turned ? v.height : v.width, h: turned ? v.width : v.height, duration: +(v.duration || j.format.duration) || 0, frames: +v.nb_frames || 0, transfer: v.color_transfer || '', audio: !!a };
}

/* ---------- the film file ---------- */
function load(file) {
  if (!file) die('which film.json?', 2);
  const abs = path.resolve(file); let film;
  try { film = JSON.parse(fs.readFileSync(abs, 'utf8')); } catch (e) { die(`could not read ${file}: ${e.message}`, 2); }
  film.size = film.size || [1080, 1920]; film.fps = film.fps || 30; film.sources = film.sources || {};
  const dir = path.dirname(abs), work = path.join(dir, '.film');
  if (film.kit && typeof film.kit === 'string') {   // a name from film/kits, or a path beside the film
    const own = path.resolve(dir, film.kit), house = path.join(HERE, 'film', 'kits', path.basename(film.kit, '.json') + '.json'), f = fs.existsSync(own) ? own : house;
    try { film.kit = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { die(`could not read the design kit "${film.kit}": ${e.message}`, 2); }
    if (film.kit.logo) { const l = path.resolve(path.dirname(f), film.kit.logo); if (!fs.existsSync(l)) die(`the kit's logo is missing: ${l}`, 2); film.kit.logo = slash(path.relative(dir, l)); film.kit.logoStamp = stamp(l); }
  }
  for (const d of ['src', 'beats', 'jobs']) fs.mkdirSync(path.join(work, d), { recursive: true });
  return { film, abs, dir, work };
}
const isStill = (f) => /\.(jpe?g|png|webp)$/i.test(f);
const srcFile = (P, key) => { const s = P.film.sources[key]; return path.resolve(P.dir, s ? s.src || s : key); };
const stamp = (f) => { const s = fs.statSync(f); return `${path.basename(f)}:${s.size}:${Math.round(s.mtimeMs)}`; };

/* Phones record at a wandering frame rate and in HDR. Every clip is turned once into steady, upright, normal-range
   footage with a keyframe every half second, so seeking lands on the same frame each time. */
const memo = new Map();
function conform(P, key) {
  if (memo.has(key)) return memo.get(key);
  const file = srcFile(P, key), extra = P.film.sources[key] && typeof P.film.sources[key] === 'object' ? P.film.sources[key] : {};
  if (!fs.existsSync(file)) die(`footage not found: ${file}`);
  let m;
  if (isStill(file)) { const p = probe(file); m = { src: slash(path.relative(P.dir, file)), w: p.w, h: p.h, still: true, stamp: stamp(file) }; }
  else {
    const fps = P.film.fps, id = sha(stamp(file) + fps), base = path.join(P.work, 'src', id), out = base + '.mp4', meta = base + '.json';
    if (!fs.existsSync(meta)) {
      const t0 = Date.now(), p = probe(file), hdr = /arib-std-b67|smpte2084/.test(p.transfer);
      console.log(`preparing ${path.basename(file)} (${p.w}x${p.h}, ${p.duration.toFixed(1)} s${hdr ? ', HDR' : ''})`);
      const enc = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-g', String(Math.round(fps / 2)), '-bf', '0', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-movflags', '+faststart'];
      const pic = hdr
        ? ['-filter_complex', `[0:v]fps=${fps},split[x][y];[x]zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=mobius:desat=0,zscale=t=bt709:m=bt709:r=tv,format=gbrp[a];[y]zscale=m=bt709:r=tv,format=gbrp[b];[a][b]blend=all_mode=normal:all_opacity=0.35,eq=contrast=1.1:gamma=0.97,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]`, '-map', '[v]']
        : ['-vf', `fps=${fps}`, '-map', '0:v:0'];
      ff(['-i', file, ...pic, ...enc, ...(p.audio ? ['-map', '0:a:0', '-c:a', 'aac', '-b:a', '160k'] : []), base + '.part.mp4']); fs.renameSync(base + '.part.mp4', out);
      if (p.audio) ff(['-i', file, '-map', '0:a:0', '-af', 'aresample=48000:async=1:first_pts=0', '-ac', '2', '-c:a', 'pcm_s16le', base + '.wav']);
      const q = probe(out);
      fs.writeFileSync(meta, JSON.stringify({ w: q.w, h: q.h, duration: q.frames / fps, audio: p.audio }));
      console.log(`  ready in ${secs(t0)}`);
    }
    const j = JSON.parse(fs.readFileSync(meta, 'utf8'));
    m = { ...j, src: slash(path.relative(P.dir, out)), file: out, wav: j.audio ? base + '.wav' : null, base, stamp: id };
    const cutMeta = base + '_cut/cut.json';
    if (extra.cutout) m.cutout = { src: extra.cutout, fps: extra.cutoutFps || fps };
    else if (fs.existsSync(cutMeta)) { const c = JSON.parse(fs.readFileSync(cutMeta, 'utf8')); m.cutout = { src: slash(path.relative(P.dir, base + '_cut')) + '/p%05d.webp', fps, have: c.ranges, stamp: c.stamp }; m.subject = c.subject; if (fs.existsSync(base + '_cut/heads.json')) m.heads = slash(path.relative(P.dir, base + '_cut/heads.json')); const cd = base + '_cut', rel = (f) => slash(path.relative(P.dir, path.join(cd, f))); if (fs.existsSync(cd + '/hands.json')) m.hands = rel('hands.json'); if (fs.existsSync(cd + '/cel')) m.art = rel('*/p%05d.webp'); const pl = fs.readdirSync(cd).filter((f) => f.startsWith('plate_')); if (pl.length) m.plates = (t) => rel(pl.reduce((a, b) => (Math.abs(parseInt(b.slice(6)) - t * fps) < Math.abs(parseInt(a.slice(6)) - t * fps) ? b : a))); }
  }
  const trackFile = extra.track ? path.resolve(P.dir, extra.track) : m.base + '.track.json';
  if (!m.still && fs.existsSync(trackFile)) { m.track = JSON.parse(fs.readFileSync(trackFile, 'utf8')); m.stamp += stamp(trackFile); }
  if (extra.subject) m.subject = extra.subject;
  memo.set(key, m); return m;
}
const mediaOf = (P) => (shot) => conform(P, shot.src);
function python(script, args) {
  for (const bin of [process.env.MF_PYTHON, 'python3', 'python'].filter(Boolean)) {
    const r = spawnSync(bin, [path.join(HERE, 'film', script), ...args], { stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true });
    if (r.error && r.error.code === 'ENOENT') continue;
    if (r.status !== 0) throw new Error(`${script} stopped (see above).`);
    return;
  }
  die('Python 3 is needed for this step.');
}
function wordsOf(P, make = false) {
  return (shot) => {
    const s = P.film.sources[shot.src], given = s && s.words && path.resolve(P.dir, s.words), m = conform(P, shot.src); if (m.still || !m.wav) return null;
    const f = given || m.base + '.words.json';
    if (!fs.existsSync(f)) { if (!make) return null; console.log('listening to ' + shot.src); python('words.py', [m.wav, f]); }
    const j = JSON.parse(fs.readFileSync(f, 'utf8')), a = Array.isArray(j) ? j : j.words || [];
    return a.map((w) => (Array.isArray(w) ? w : [w.s ?? w.start, w.e ?? w.end, String(w.w ?? w.word).trim()]));
  };
}

/* ---------- running Motion Foundry ---------- */
let engineId = null;
const engine = () => engineId || (engineId = sha(fs.readFileSync(['engine.txt', 'index.html'].map((f) => path.join(HERE, 'app', f)).find((f) => fs.existsSync(f)))));
function runApp(jobs, P, onItem) {
  if (!fs.existsSync(path.join(HERE, 'app', 'index.html'))) die('the app is not built. Run: npm install && npm run build');
  const list = path.join(P.work, 'jobs', `batch-${process.pid}-${Math.random().toString(36).slice(2, 7)}.json`);
  fs.writeFileSync(list, JSON.stringify(jobs));
  let bin = process.env.MF_APP, args = ['--batch', list];
  if (!bin) { try { bin = createRequire(import.meta.url)('electron'); } catch { die('Electron is missing. Run npm install, or set MF_APP to "Motion Foundry.exe".'); } args = [ROOT, ...args]; }
  if (process.platform === 'linux') { if (process.getuid && process.getuid() === 0) args = [args[0], '--no-sandbox', ...args.slice(1)]; if (!process.env.DISPLAY) { args = ['-a', bin, ...args]; bin = 'xvfb-run'; } }
  return new Promise((res, rej) => {
    const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
    const c = spawn(bin, args, { env, windowsHide: true }); let buf = '', tail = [];
    const line = (l) => { if (l.startsWith('ITEM ')) { const it = JSON.parse(l.slice(5)); if (onItem) onItem(it); else for (const w of it.warnings) console.log('  problem: ' + w); } else if (l.trim() && !/^\[\d+%\]|GL Driver|ERROR:|^WARNING: *$/.test(l)) { tail.push(l); if (tail.length > 12) tail.shift(); } };
    const feed = (d) => { buf += d; const p = buf.split('\n'); buf = p.pop(); p.forEach(line); };
    c.stdout.on('data', feed); c.stderr.on('data', feed); c.on('error', rej);
    c.on('close', (code) => { fs.rmSync(list, { force: true }); code === 0 ? res() : rej(new Error('Motion Foundry stopped: ' + tail.join(' | '))); });
  });
}

/* ---------- checks ---------- */
function report(P, { stop = true } = {}) {
  const probs = check(P.film, { media: mediaOf(P), words: wordsOf(P) });
  for (const x of P.film.shots.map((s, i) => ({ s, id: s.id || `s${String(i + 1).padStart(2, '0')}` }))) {   // cutouts are made per range
    if (!x.s.src || probs.some((p) => p.level === 'fail')) continue;
    const m = conform(P, x.s.src);
    if (m.cutout && m.cutout.have && !m.cutout.have.some(([a, b]) => +x.s.in >= a - 0.02 && +x.s.out <= b + 0.02) && needsCutout(P.film, x.s)) probs.push({ level: 'fail', shot: x.id, m: 'its footage range has not been cut out yet. Run: film cutout film.json' });
  }
  for (const p of probs) console.log(`${p.level === 'fail' ? 'FAIL' : 'warn'}  ${p.shot.padEnd(8)} ${p.m}`);
  const f = probs.filter((p) => p.level === 'fail').length;
  console.log(f || probs.length ? `${f} to fix, ${probs.length - f} to look at.` : 'No problems.');
  if (f && stop) process.exit(1);
  return probs;
}
const needsCutout = (film, s) => {
  if (s.raw) return false;
  if (s.fx) return (C.EFFECTS[fxOf(s).name] || {}).cut !== false;
  if (s.set || (s.text || []).some((q) => q.behind)) return true;
  if ((s.room ?? (C.LIGHTS[s.light || film.light || 'none'] || {}).room ?? 1) < 1 && s.cutout !== false) return true;
  const d = C.MOVES[moveOf(s).name] || {}, l = C.LENSES[s.lens || film.lens || 'none'] || {}; return s.cutout !== false && (d.needs === 'cutout' || (s.depth ?? l.depth ?? 0) > 0); };
/* A lens with depth on a shot nobody cut out renders without the blur; a move that needs it fails the check. */
function mediaForRender(P) {
  return (shot) => {
    const m = conform(P, shot.src), ok = m.cutout && needsCutout(P.film, shot) && (!m.cutout.have || m.cutout.have.some(([a, b]) => +shot.in >= a - 0.02 && +shot.out <= b + 0.02));
    return ok ? m : { ...m, cutout: undefined };
  };
}

/* ---------- picture ---------- */
function plan(P, { draft }) {
  const media = mediaForRender(P), words = P.film.captions ? wordsOf(P, true) : null;
  return beats(P.film).map((items) => {
    const { scene } = compile(P.film, items, media, { scale: draft ? 0.5 : 1, words });
    const uses = [...new Set(items.filter((x) => x.shot.src).map((x) => { const m = media(x.shot); return m.stamp + (m.cutout ? m.cutout.stamp || m.cutout.src : ''); }))];
    const names = items.map((x) => x.id), hash = sha(JSON.stringify(scene) + uses.join() + engine());
    return { items, names, scene, frames: items.reduce((a, x) => a + x.n, 0), file: path.join(P.work, 'beats', `${names[0]}${names.length > 1 ? '-' + names.at(-1) : ''}_${draft ? 'draft_' : ''}${hash}.mp4`) };
  });
}
async function render(P) {
  const t0 = Date.now(), draft = has('--draft'), list = (n) => (opt(n) || '').split(',').filter(Boolean), force = list('--force'), only = list('--only');
  report(P);
  const all = plan(P, { draft }), todo = all.filter((b) => (!only.length || b.names.some((n) => only.includes(n))) && (!fs.existsSync(b.file) || b.names.some((n) => force.includes(n))));
  for (const n of [...force, ...only]) if (!all.some((b) => b.names.includes(n))) die(`no shot called ${n}.`, 2);
  console.log(`${all.length} beats, ${todo.length} to render, ${all.length - todo.length} saved.`);
  if (!only.length) await sound(P);   // a few seconds; a sound mistake should show before the long part, not after it
  const log = [];
  if (todo.length) {
    const jobs = todo.map((b) => ({ kind: 'video', scene: b.scene, base: P.dir, mbps: draft ? 8 : 26, out: b.file, label: b.names.join('+') }));
    await runApp(jobs, P, (it) => {
      const b = todo[it.i]; log.push({ beat: b.names.join('+'), frames: it.frames, secs: it.secs });
      console.log(`  ${b.names.join('+').padEnd(16)} ${it.frames} frames in ${it.secs} s`);
      for (const w of it.warnings) console.log('    problem: ' + w);
      if (it.frames !== b.frames) throw new Error(`${b.names}: expected ${b.frames} frames, got ${it.frames}.`);
    });
  }
  if (only.length) { console.log(`Rendered ${only.join(', ')} in ${secs(t0)}:`); for (const b of all) if (b.names.some((n) => only.includes(n))) console.log('  ' + b.file); return; }
  const out = path.resolve(opt('--out') || path.join(P.dir, `${(P.film.name || 'film').replace(/[^\w.-]+/g, '-')}${draft ? '-draft' : ''}.mp4`));
  await assemble(P, all, out);
  const keep = new Set([...all.map((b) => b.file), ...plan(P, { draft: !draft }).map((b) => b.file)]);
  const old = fs.readdirSync(path.join(P.work, 'beats')).map((f) => path.join(P.work, 'beats', f)).filter((f) => !keep.has(f)).map((f) => [fs.statSync(f).mtimeMs, f]).sort((a, b) => b[0] - a[0]);
  for (const [, f] of old.slice(40)) fs.rmSync(f, { force: true });   // keep recent versions so an undo is instant
  const total = (Date.now() - t0) / 1000;
  fs.appendFileSync(path.join(P.work, 'times.jsonl'), JSON.stringify({ at: new Date().toISOString(), draft, beats: all.length, rendered: todo.length, secs: +total.toFixed(1), log }) + '\n');
  console.log(`${path.basename(out)}  ${(all.reduce((a, b) => a + b.frames, 0) / P.film.fps).toFixed(2)} s of film, made in ${total.toFixed(0)} s`);
}
async function assemble(P, all, out) {
  for (const b of all) if (!fs.existsSync(b.file)) die(`beat ${b.names.join('+')} is not rendered yet. Run render first.`);
  const wav = await sound(P), txt = path.join(P.work, 'jobs', 'concat.txt'), tmp = out.replace(/\.mp4$/i, '') + '.part.mp4';
  fs.writeFileSync(txt, all.map((b) => `file '${slash(b.file).replace(/'/g, "'\\''")}'`).join('\n'));
  ff(['-f', 'concat', '-safe', '0', '-i', txt, ...(wav ? ['-i', wav, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '256k'] : ['-map', '0:v']), '-c:v', 'copy', '-movflags', '+faststart', tmp]);
  const want = all.reduce((a, b) => a + b.frames, 0), got = probe(tmp).frames;
  if (got !== want) throw new Error(`the joined film has ${got} frames, expected ${want}.`);
  fs.renameSync(tmp, out);
}

/* ---------- sound: one continuous mix, never per beat ---------- */
const CUES = { whip: ['whoosh-fast', 'whoosh-soft'], match: ['whoosh-soft'], leak: ['whoosh-air', 'whoosh-soft'], flash: ['hit-cut'], dip: ['hit-deep'], focus: [], dissolve: [] };
async function sound(P) {
  const { film } = P, tl = timeline(film), total = tl.at(-1).t1, media = mediaOf(P);
  const kit = await import(pathToFileURL(path.join(HERE, 'sound', 'kit.mjs')).href), segs = [], cues = [];
  const known = async (id) => { try { await kit.resolve(id); return true; } catch { return false; } };
  tl.forEach((x, i) => {
    const s = x.shot, a = s.audio === false ? null : s.audio || {}, m = s.src ? media(s) : null; if (!a || !m || !m.wav || s.ramp) return;
    const k = speedOf(s).mean, nx = tl[i + 1], nLead = nx && nx.shot.audio ? +(nx.shot.audio.lead || 0) : 0, pv = tl[i - 1], pTail = pv && pv.shot.audio ? +(pv.shot.audio.tail || 0) : 0;
    const from = Math.max(0, x.t0 - (+a.lead || 0) + (a.lead ? 0 : pTail)), to = Math.min(total, x.t1 + (+a.tail || 0) - (a.tail ? 0 : nLead));
    segs.push({ wav: m.wav, from, to, src: Math.max(0, (+s.in || 0) + (from - x.t0) * k), k, db: +a.level_db || 0 });
  });
  for (const x of tl) {
    const auto = x.cut && x.shot.sfx !== false ? CUES[x.cut.type] || [] : [];
    for (const id of auto) if (await known(id)) { cues.push({ sound: id, at: x.t0, level_db: -13 }); break; }
    const ef = fxOf(x.shot), hit = ef && x.shot.sfx !== false && !x.cut ? { sticker: 'stamp-thump', newspaper: 'whoosh-fast', tear: 'whoosh-air', punch: 'hit-cut', impact: 'hit-bass', keycaps: 'tick-ui', texts: 'pop-ui', prompt: 'tick-ui', banknote: 'bills-flip', arcade: 'chime-success', contact_sheet: 'tick-soft', magazine: 'stamp-thump', neon_sign: 'tick-ui', spotlight: 'lock-clunk', cursor: 'pop-soft' }[ef.name] || 'whoosh-soft' : null; if (hit && await known(hit)) cues.push({ sound: hit, at: x.t0, level_db: -13 });
    const st = setOf(x.shot), world = st && C.SETS[st.name]; if (world && world.sfx && x.shot.sfx !== false) for (const h of [].concat(st.hits || [])) if (await known(world.sfx)) cues.push({ sound: world.sfx, at: +(x.t0 + h).toFixed(4), level_db: -7 });
    for (const q of x.shot.sfx || []) {
      const { at = 0, ...rest } = typeof q === 'string' ? { sound: q } : q;
      if (rest.file) rest.file = path.resolve(P.dir, rest.file); else if (!(await known(rest.sound))) die(`shot ${x.id}: no sound called "${rest.sound}". List them: npx electron . --sound-kit`);
      cues.push({ level_db: -10, ...rest, at: +(x.t0 + at).toFixed(4) });
    }
  }
  for (const q of cues) if (q.at < 0.3) q.anchor = q.anchor || 'start'; else if (q.at < 1.5 && !q.trim) q.trim = { before_peak_s: q.at - 0.02 };   // nothing can start before the film does
  if (film.music) { const q = typeof film.music === 'string' ? { file: film.music } : { ...film.music }; if (q.file) q.file = path.resolve(P.dir, q.file); cues.push({ at: 0, anchor: 'start', stem: 'bed', loop: true, level_db: -14, duck_db: [-10, -4], fade_in_ms: 200, ...q }); }
  if (!segs.length && !cues.length) return null;
  const base = path.join(P.work, 'mix'), sheet = { duration_s: +total.toFixed(4), target: { lufs: film.lufs ?? -14, true_peak_dbtp: -1 }, edges: { fade_in_ms: 10, fade_out_from_s: +Math.max(0, total - (film.fadeOut || 0.12)).toFixed(3), silent_by_s: +total.toFixed(3) }, cues };
  if (segs.length) {
    const files = [...new Set(segs.map((s) => s.wav))], count = files.map((f) => segs.filter((s) => s.wav === f).length), next = files.map(() => 0);
    const split = files.map((f, i) => `[${i}:a]asplit=${count[i]}${Array.from({ length: count[i] }, (_, j) => `[i${i}_${j}]`).join('')}`);
    const parts = segs.map((s, n) => { const i = files.indexOf(s.wav), j = next[i]++, d = s.to - s.from, len = d * s.k; return `[i${i}_${j}]atrim=start=${s.src.toFixed(4)}:duration=${len.toFixed(4)},asetpts=PTS-STARTPTS${s.k !== 1 ? `,atempo=${Math.max(0.5, Math.min(2, s.k))}` : ''},afade=t=in:d=0.012,afade=t=out:st=${Math.max(0, d - 0.018).toFixed(4)}:d=0.018,volume=${s.db}dB,adelay=${Math.round(s.from * 48000)}S:all=1[o${n}]`; });
    const script = path.join(P.work, 'jobs', 'voice.txt');
    fs.writeFileSync(script, [...split, ...parts, `${segs.map((_, n) => `[o${n}]`).join('')}amix=inputs=${segs.length}:normalize=0:dropout_transition=0,highpass=f=75,apad=whole_dur=${total.toFixed(4)}[out]`].join(';\n'));
    ff([...files.flatMap((f) => ['-i', f]), '-filter_complex_script', script, '-map', '[out]', '-t', total.toFixed(4), '-ar', '48000', '-c:a', 'pcm_s16le', '-fs', '500M', base + '_voice_in.wav']);
    sheet.voice = { file: base + '_voice_in.wav', at: 0, gain_db: 0 };
  }
  fs.writeFileSync(base + '_cues.json', JSON.stringify(sheet, null, 1));
  const { mix } = await import(pathToFileURL(path.join(HERE, 'sound', 'cue.mjs')).href);
  await mix(base + '_cues.json', base);
  return base + '.wav';
}

/* ---------- storyboard: every shot as start, middle, end ---------- */
async function storyboard(P) {
  const t0 = Date.now(); report(P, { stop: false });
  const media = mediaForRender(P), dir = path.join(P.work, 'board'), jobs = [], tl = timeline(P.film); fs.mkdirSync(dir, { recursive: true });
  const cells = [];
  for (const items of beats(P.film)) {
    const { scene } = compile(P.film, items, media, { scale: 0.5, words: P.film.captions ? wordsOf(P, true) : null }), h = sha(JSON.stringify(scene) + engine() + items.map((x) => (x.shot.src ? media(x.shot).stamp : '')).join());
    for (const x of items) ['a', 'b', 'c'].forEach((k, j) => {
      const inn = x === items[0] ? 0 : (x.cut ? x.cut.dur / 2 : 0), nx = tl[x.i + 1], outt = nx && nx.cut ? nx.cut.dur / 2 : 0, lt = (x.f0 - items[0].f0) / P.film.fps, span = x.dur - inn - outt;
      const at = lt + inn + Math.min(span - 0.05, [0.02, span / 2, span - 0.06][j]), out = path.join(dir, `${x.id}_${k}_${h}.png`);
      cells.push({ x, j, out }); if (!fs.existsSync(out)) jobs.push({ kind: 'still', scene, base: P.dir, at: Math.max(0, at), out });
    });
  }
  if (jobs.length) await runApp(jobs, P);
  // The board is itself a Motion Foundry scene, so it needs no other tool.
  const [W, H] = P.film.size, cols = W > H ? 2 : 3, tw = W > H ? 300 : 170, th = Math.round(tw * H / W), cw = tw * 3 + 8, rowH = th + 96, pad = 28, rows = Math.ceil(tl.length / cols), BW = Math.max(200, pad + cols * (cw + pad)), BH = pad + rows * (rowH + 14);
  const u = Math.min(BW, BH) / 1080, L = [];
  const text = (id, tx, x, y, size, color, weight, mw) => L.push({ id, type: 'text', props: { text: tx, font: 'Inter', weight, size: size / u, color, align: 'center', x: (x + mw / 2) / BW, y: y / BH, maxWidth: mw / BW, lineHeight: 1.25, reveal: 'none', exit: 'none' } });
  tl.forEach((x, i) => {
    const cx = pad + (i % cols) * (cw + pad), cy = pad + Math.floor(i / cols) * (rowH + 14), s = x.shot, mo = moveOf(s);
    cells.filter((q) => q.x.id === x.id).forEach((q) => L.push({ id: x.id + q.j, type: 'image', props: { src: slash(path.relative(P.dir, q.out)), fit: 'cover', radius: 0, shadow: 0, w: tw / BW, h: th / BH, x: (cx + q.j * (tw + 4) + tw / 2) / BW, y: (cy + th / 2) / BH, reveal: 'none', exit: 'none' } }));
    text(x.id + 'h', `${x.id}   ${x.t0.toFixed(1)}-${x.t1.toFixed(1)}s   ${s.src ? s.framing || 'WS' : 'card'}   ${mo.name}${x.cut ? '   in: ' + x.cut.type : ''}`, cx, cy + th + 22, 17, '#ffffff', '700', cw);
    if (s.why) text(x.id + 'w', s.why, cx, cy + th + 58, 15, '#a9adb8', '500', cw);
  });
  const out = path.resolve(opt('--out') || path.join(P.dir, 'storyboard.png'));
  await runApp([{ kind: 'still', base: P.dir, at: 0, out, scene: { version: 2, name: 'board', width: BW, height: BH, fps: 30, duration: 1, background: { type: 'solid', color: '#14151a' }, world: { floor: false }, grade: { vignette: 0, grain: 0 }, layers: L } }], P);
  console.log(`${path.basename(out)}  ${tl.length} shots, ${tl.at(-1).t1.toFixed(1)} s, made in ${secs(t0)}`);
}

/* ---------- rough edit: cuts and voice only ---------- */
function rough(P) {
  const t0 = Date.now(), [W, H] = P.film.size, k = 540 / Math.min(W, H), w = Math.round(W * k / 2) * 2, h = Math.round(H * k / 2) * 2, fps = P.film.fps, tl = timeline(P.film), inputs = [], parts = [], join = [];
  tl.forEach((x, n) => {
    const s = x.shot, m = s.src ? conform(P, s.src) : null, z = C.FRAMING[s.framing] || s.zoom || 1, sub = s.subject || (m && m.subject) || [0.5, 0.4], sp = speedOf(s).mean;
    if (!m) { inputs.push('-f', 'lavfi', '-t', String(x.dur), '-i', `color=c=0x101014:s=${w}x${h}:r=${fps}`); parts.push(`[${n}:v]setsar=1[v${n}]`); }
    else if (m.still) { inputs.push('-loop', '1', '-t', String(x.dur), '-i', path.join(P.dir, m.src)); parts.push(`[${n}:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},fps=${fps},setsar=1[v${n}]`); }
    else { inputs.push('-ss', String(s.in || 0), '-t', String(x.dur * sp), '-i', m.file); parts.push(`[${n}:v]setpts=(PTS-STARTPTS)/${sp},scale=${Math.round(w * z)}:${Math.round(h * z)}:force_original_aspect_ratio=increase,crop=${w}:${h}:(iw-${w})*${sub[0]}:(ih-${h})*${sub[1]},fps=${fps},setsar=1,tpad=stop_mode=clone:stop_duration=1,trim=end_frame=${x.n}[v${n}]`); }
    const wav = m && m.wav && s.audio !== false && !s.ramp;
    parts.push(wav ? `amovie='${slash(m.wav).replace(/:/g, '\\:')}':sp=${s.in || 0},asetpts=PTS-STARTPTS,atempo=${sp},apad=whole_dur=${x.dur},atrim=duration=${x.dur},aresample=48000[a${n}]` : `anullsrc=r=48000:cl=stereo,atrim=duration=${x.dur}[a${n}]`);
    join.push(`[v${n}][a${n}]`);
  });
  const script = path.join(P.work, 'jobs', 'rough.txt'), out = path.resolve(opt('--out') || path.join(P.dir, 'rough.mp4'));
  fs.writeFileSync(script, parts.join(';\n') + `;\n${join.join('')}concat=n=${tl.length}:v=1:a=1[v][a]`);
  ff([...inputs, '-filter_complex_script', script, '-map', '[v]', '-map', '[a]', '-t', String(tl.at(-1).t1), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '25', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', out]);
  console.log(`${path.basename(out)}  ${tl.at(-1).t1.toFixed(1)} s, made in ${secs(t0)}`);
}

/* ---------- cutouts, only for the seconds that need one ---------- */
function cutout(P) {
  const need = new Map();
  for (const x of timeline(P.film)) {
    const s = x.shot; if (!s.src || !needsCutout(P.film, s)) continue;
    const m = conform(P, s.src); if (m.still || (m.cutout && !m.cutout.have)) continue;
    const nx = P.film.shots[x.i + 1], h = Math.max((cutOf(s) || { dur: 0 }).dur, (nx && cutOf(nx) || { dur: 0 }).dur) / 2;
    need.set(s.src, [...(need.get(s.src) || []), [Math.max(0, +s.in - h), Math.min(m.duration, +s.out + h)]]);
  }
  if (!need.size) console.log('No shot needs a new cutout.');
  for (const [key, ranges] of need) { const m = conform(P, key), t0 = Date.now(); python('cutout.py', [m.file, m.base + '_cut', String(P.film.fps), JSON.stringify(ranges)]); if (P.film.shots.some((s) => s.src === key && s.set) && !m.track) python('track.py', [m.file, m.base + '_cut', m.base + '.track.json']); console.log(`${key}: cut out in ${secs(t0)}. Look at ${path.relative(P.dir, m.base + '_cut/check.jpg')}`); }
  for (const [flag, mode] of [['art', 'art'], ['hands', 'hands'], ['plate', 'plate']]) {   // extra material some effects are drawn from
    const by = new Map(); for (const s of P.film.shots) { const e = fxOf(s) && C.EFFECTS[fxOf(s).name]; if (e && e[flag] && s.src) by.set(s.src, [...(by.get(s.src) || []), flag === 'plate' ? [+s.out, +s.out] : [+s.in, +s.out]]); }
    for (const [key, r] of by) { const m = conform(P, key), t0 = Date.now(); if (!m.still) { python('draw.py', [mode, m.file, m.base + '_cut', String(P.film.fps), JSON.stringify(r)]); console.log(`${key}: ${mode} ready in ${secs(t0)}`); } }
  }
}

/* ---------- start a film from a clip ---------- */
function phrases(words, duration, gap = 0.55) {
  if (!words.length) return [[0, duration]];
  const out = []; let a = words[0][0], b = words[0][1];
  for (const w of words.slice(1)) { if (w[0] - b > gap || (/[.!?]$/.test(words[words.indexOf(w) - 1][2]) && b - a > 2.5)) { out.push([a, b]); a = w[0]; } b = Math.max(b, w[1]); }
  out.push([a, b]);
  return out.map(([x, y], i, l) => [Math.max(i ? (l[i - 1][1] + x) / 2 : 0, x - 0.1), Math.min(i < l.length - 1 ? (y + l[i + 1][0]) / 2 : duration, y + 0.16)].map((v) => +v.toFixed(2)));
}
function init(clip) {
  if (!clip) die('which clip?', 2);
  const file = path.resolve(clip), dir = path.resolve(opt('--dir') || path.dirname(file)), out = path.join(dir, 'film.json');
  if (fs.existsSync(out)) die(`${out} already exists.`);
  fs.mkdirSync(dir, { recursive: true });
  const p = probe(file), size = opt('--size') ? opt('--size').split('x').map(Number) : p.h >= p.w ? [1080, 1920] : [1920, 1080];
  const film = { name: path.basename(file).replace(/\.\w+$/, ''), size, fps: 30, look: opt('--look') || 'neutral', lens: 'none', light: 'none', captions: false, sources: { main: { src: slash(path.relative(dir, file)) } }, shots: [{ id: 's01', src: 'main', in: 0, out: 1 }] };
  fs.writeFileSync(out, JSON.stringify(film, null, 2));
  let P, m, w;
  try { P = load(out); m = conform(P, 'main'); w = m.wav ? wordsOf(P, true)({ src: 'main' }) || [] : []; } catch (e) { fs.rmSync(out, { force: true }); throw e; }
  film.shots = phrases(w, m.duration).map(([a, b], i) => ({ id: `s${String(i + 1).padStart(2, '0')}`, src: 'main', in: a, out: b, framing: i % 2 ? 'MS' : 'WS', move: 'static', says: w.filter((q) => (q[0] + q[1]) / 2 >= a && (q[0] + q[1]) / 2 < b).map((q) => q[2]).join(' '), why: '' }));
  fs.writeFileSync(out, JSON.stringify(film, null, 2));
  const t = timeline(film).at(-1).t1;
  console.log(`${out}\n${film.shots.length} shots, ${t.toFixed(1)} s from ${m.duration.toFixed(1)} s. Next: film cut (choose the words), then look, moves and why for each shot.`);
}

/* ---------- rough cut page ---------- */
function cutPage(P) {
  const tpl = fs.readFileSync(path.join(HERE, 'film', 'cut.html'), 'utf8'), W = wordsOf(P, true), src = {};
  for (const s of P.film.shots) if (s.src && !src[s.src]) { const m = conform(P, s.src); if (!m.still) src[s.src] = { url: m.src, duration: m.duration, words: W(s) || [], wav: m.wav && slash(path.relative(P.dir, m.wav)) }; }
  const page = tpl.replace('/*DATA*/null', () => JSON.stringify({ film: P.film, src }).replace(/</g, '\\u003c'));
  if (has('--no-serve')) { const f = path.join(P.dir, 'cut.html'); fs.writeFileSync(f, page); return console.log(f); }
  const root = P.dir + path.sep, types = { mp4: 'video/mp4', wav: 'audio/wav', jpg: 'image/jpeg', png: 'image/png' };
  const srv = http.createServer((q, r) => {
    const local = /^(127\.0\.0\.1|localhost):\d+$/.test(q.headers.host || '');
    if (!local) { r.writeHead(403); return r.end(); }
    if (q.method === 'POST' && q.url === '/save') {
      if (q.headers['x-film'] !== '1') { r.writeHead(403); return r.end(); }
      let b = ''; q.on('data', (d) => { b += d; if (b.length > 5e6) q.destroy(); }); q.on('end', () => {
        try { const shots = JSON.parse(b).shots; if (!Array.isArray(shots) || !shots.length) throw new Error('nothing to save'); const f = JSON.parse(fs.readFileSync(P.abs, 'utf8')); fs.copyFileSync(P.abs, path.join(P.work, 'film.before-cut.json')); f.shots = shots; fs.writeFileSync(P.abs, JSON.stringify(f, null, 2)); console.log(`saved ${shots.length} shots to ${path.basename(P.abs)}`); r.end('ok'); } catch (e) { r.writeHead(400); r.end(e.message); }
      }); return;
    }
    const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return r.end(page); }
    const f = path.resolve(P.dir, '.' + u); if (!f.startsWith(root) || !fs.existsSync(f) || !types[f.split('.').pop()]) { r.writeHead(404); return r.end(); }
    const size = fs.statSync(f).size, m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), a = m ? +m[1] : 0, z = m && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    if (a >= size) { r.writeHead(416, { 'content-range': `bytes */${size}` }); return r.end(); }
    r.writeHead(m ? 206 : 200, { 'content-type': types[f.split('.').pop()], 'accept-ranges': 'bytes', 'content-length': z - a + 1, ...(m ? { 'content-range': `bytes ${a}-${z}/${size}` } : {}) }); fs.createReadStream(f, { start: a, end: z }).pipe(r);
  });
  srv.listen(+(opt('--port') || 0), '127.0.0.1', () => {
    const url = `http://127.0.0.1:${srv.address().port}/`; console.log(`Rough cut page: ${url}   (Ctrl+C to close)`);
    if (!has('--no-open')) { const [b, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]; spawn(b, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); }
  });
}

/* ---------- watch it being made: the app window follows film.json ---------- */
function live(P0) {
  const scene = path.join(P0.dir, 'scene.json');
  const write = () => { try { memo.clear(); const P = load(P0.abs), probs = check(P.film, { media: mediaForRender(P), words: wordsOf(P) }).filter((p) => p.level === 'fail'); probs.forEach((p) => console.log(`FAIL  ${p.shot}  ${p.m}`)); const { scene: s } = compile(P.film, timeline(P.film), mediaForRender(P), { words: P.film.captions ? wordsOf(P) : null }); fs.writeFileSync(scene, JSON.stringify(s, null, 1)); console.log(`${new Date().toLocaleTimeString()}  ${P.film.shots.length} shots, ${s.duration.toFixed(1)} s shown`); } catch (e) { console.log('waiting: ' + e.message); } };
  write();
  let bin = process.env.MF_APP, args = ['--scene', scene];
  if (!bin) { try { bin = createRequire(import.meta.url)('electron'); } catch { die('Electron is missing. Run npm install, or set MF_APP to "Motion Foundry.exe".'); } args = [ROOT, ...args]; }
  if (process.platform === 'linux' && process.getuid && process.getuid() === 0) args = [args[0], '--no-sandbox', ...args.slice(1)];
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  if (!has('--no-open')) spawn(bin, args, { env, stdio: 'ignore' }).on('exit', () => process.exit(0)).on('error', (e) => die(e.message));
  let was = fs.statSync(P0.abs).mtimeMs; setInterval(() => { try { const now = fs.statSync(P0.abs).mtimeMs; if (now !== was) { was = now; write(); } } catch {} }, 400);
  console.log('Motion Foundry is following ' + path.basename(P0.abs) + '. Close the window to stop.');
}

function vocabulary() {
  const show = (t, bag, f) => { console.log('\n' + t); for (const [k, v] of Object.entries(bag)) console.log('  ' + k.padEnd(20) + f(v)); };
  show('LOOKS (film.look, one per film)', C.LOOKS, (v) => v.about); show('LENSES (film.lens or shot.lens)', C.LENSES, (v) => v.about + (v.depth ? ' Blurs the background when the subject is cut out.' : ''));
  show('LIGHT (film.light or shot.light)', C.LIGHTS, (v) => v.about + (v.room ? ' [needs cutout]' : '')); show('SETS (shot.set: name or {name, hits, yaw, pitch, dolly, power}) [needs cutout]', C.SETS, (v) => v.about); show('EFFECTS (shot.fx: name or {name, text: [words], accent}) best length', C.EFFECTS, (v) => `${v.len}s  ${v.about}${v.words.length ? '  text: ' + v.words.join(' | ') : ''}`); show('LETTERING (shot.text[].style)', C.LETTERING, (v) => v); show('FRAMING (shot.framing)', C.FRAMING, (v) => v + 'x');
  show('MOVES (shot.move: name or {name, amount, hit})', C.MOVES, (v) => `${v.about} ${v.feel}${v.needs ? ' [needs cutout]' : ''}`); show('CUTS (shot.cut: into this shot)', C.TRANSITIONS, (v) => v);
  show('SPEED RAMPS (shot.ramp)', C.RAMPS, (v) => v.map((x) => x.join(':')).join('  ')); console.log('\nTEXT STYLES (shot.text[].style)\n  ' + TITLE_STYLES.join(', ')); console.log('\n3D CAMERA MOVES (MF.cameraMove in the app)\n  ' + Object.keys(C.RIGS).join(', ')); console.log('\n3D LIGHT RIGS (MF.lightRig in the app)\n  ' + Object.keys(C.LIGHT_RIGS).join(', '));
}

try {
  if (cmd === 'init') init(pos[0]);
  else if (cmd === 'cut') cutPage(load(pos[0]));
  else if (cmd === 'check') report(load(pos[0]));
  else if (cmd === 'rough') rough(load(pos[0]));
  else if (cmd === 'cutout') cutout(load(pos[0]));
  else if (cmd === 'storyboard') await storyboard(load(pos[0]));
  else if (cmd === 'render') await render(load(pos[0]));
  else if (cmd === 'sound') { const P = load(pos[0]); await assemble(P, plan(P, { draft: has('--draft') }), path.resolve(opt('--out') || path.join(P.dir, `${(P.film.name || 'film').replace(/[^\w.-]+/g, '-')}.mp4`))); console.log('new sound is in.'); }
  else if (cmd === 'open') { const P = load(pos[0]), out = path.resolve(opt('--out') || path.join(P.dir, 'scene.json')); const { scene } = compile(P.film, timeline(P.film), mediaForRender(P), { words: P.film.captions ? wordsOf(P, true) : null }); fs.writeFileSync(out, JSON.stringify(scene, null, 1)); console.log(`${out}\nOpen it with: npx electron . --scene "${out}"`); }
  else if (cmd === 'live') live(load(pos[0]));
  else if (cmd === 'vocabulary') vocabulary();
  else { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 15).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); process.exit(cmd && cmd !== 'help' ? 2 : 0); }
} catch (e) { die(e.message); }
