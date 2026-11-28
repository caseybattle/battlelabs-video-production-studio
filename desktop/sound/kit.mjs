// Motion Foundry sound: one catalogue of every sound the app can place.
//   catalogue({ source, role, refresh })  -> { sounds: [{ id, source, role, licence, file, available, peak_s, ... }] }
//   resolve(id)                           -> one entry (throws when it is unknown or its file is missing)
// Sources:
//   engine   the video-studio kit (vendor-engines/.../sfx/kit.json)            ids: hit-deep, riser-tension ...
//   uisfx    the CC0 UI pack bundled with the real-sfx skill (synthesised)     ids: uisfx:soft/select ...
//   library  anything fetched (CREDITS.json) or rendered (RENDERS.json) under desktop/sound/library/
//                                                                              ids: library:<file name without .wav>
// Every file is measured here (dsp.mjs: peak time = loudest 20 ms window, peak dBFS, RMS, LUFS where the meter can
// read it) and the numbers are cached in desktop/sound/.kit-cache.json, keyed by path, size and modified time.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { measureFile } from './dsp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ENGINE_KIT = process.env.MF_ENGINE_SFX || path.join(HERE, '..', '..', 'vendor-engines', 'video-studio-2026-11-27', 'video-studio', 'sfx');
export const UISFX = process.env.MF_UISFX || path.join(os.homedir(), '.claude', 'skills', 'real-sfx-full', 'vendor', 'node_modules', 'uisfx');
export const LIBRARY = path.join(HERE, 'library');
const CACHE = path.join(HERE, '.kit-cache.json');

let cache = null;
const loadCache = () => { if (!cache) { try { cache = JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch { cache = {}; } } return cache; };
let dirty = false;

async function measured(file, refresh) {
  const st = fs.statSync(file); const key = path.resolve(file); const c = loadCache();
  const hit = c[key];
  if (!refresh && hit && hit.size === st.size && hit.mtime === st.mtimeMs) return hit.m;
  const m = await measureFile(file);
  c[key] = { size: st.size, mtime: st.mtimeMs, m }; dirty = true;
  return m;
}

// uisfx cue category -> the mixer role it plays
const UI_ROLE = { input: 'click', selection: 'pop', feedback: 'chime', reward: 'chime' };

function walk(dir, out = []) {
  let names = [];
  try { names = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const d of names) { const p = path.join(dir, d.name); if (d.isDirectory()) walk(p, out); else out.push(p); }
  return out;
}

function engineEntries() {
  let kit;
  try { kit = JSON.parse(fs.readFileSync(path.join(ENGINE_KIT, 'kit.json'), 'utf8')); } catch { return []; }
  return kit.sounds.map((s) => {
    const file = path.join(ENGINE_KIT, s.file);
    const available = fs.existsSync(file);
    return {
      id: s.id, source: 'engine', role: s.role, made: s.made, licence: s.licence, file, available,
      ...(available ? {} : { unavailable_reason: 'the file is not in this copy of the engine kit (a Pixabay-licensed file that may not be redistributed)' }),
      ...(s.loop ? { loop: true } : {}), origin: s.source, note: s.note,
      kit: { duration_s: s.duration_s, peak_s: s.peak_s, peak_dbfs: s.peak_dbfs },
    };
  });
}

function uisfxEntries() {
  let man;
  try { man = JSON.parse(fs.readFileSync(path.join(UISFX, 'manifest.json'), 'utf8')); } catch { return []; }
  const lic = `CC0-1.0 (uisfx ${man.version} LICENSE-AUDIO; code MIT)`;
  return man.assets.filter((a) => a.files && a.files.mp3).map((a) => {
    const file = path.join(UISFX, a.files.mp3.path);
    return {
      id: `uisfx:${a.pack}/${a.cue}`, source: 'uisfx', role: UI_ROLE[a.category] || 'ui', made: 'code', licence: lic, file,
      available: fs.existsSync(file), ...(a.loop ? { loop: true } : {}), origin: `uisfx ${man.version} ${a.files.mp3.path}`, note: `${a.pack} pack, ${a.category} cue (synthesised)`,
    };
  });
}

function libraryEntries() {
  const files = walk(LIBRARY); const out = []; const seen = new Set();
  const add = (e) => { if (!seen.has(e.file)) { seen.add(e.file); out.push(e); } };
  for (const f of files.filter((p) => path.basename(p) === 'CREDITS.json')) {
    let list = []; try { list = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
    for (const c of list) {
      const file = path.join(path.dirname(f), c.file);
      add({
        id: c.id || `library:${path.basename(file, '.wav')}`, source: 'library', role: c.role || 'foley', made: 'recorded', licence: c.licence, file, available: fs.existsSync(file),
        origin: `${c.landing_url} (${c.creator}, "${c.title}"; via Openverse ${c.openverse_id})`, licence_url: c.licence_url, landing_url: c.landing_url,
        creator: c.creator, title: c.title, ...(c.attribution_required ? { attribution: c.attribution } : {}), credits: f,
      });
    }
  }
  for (const f of files.filter((p) => path.basename(p) === 'RENDERS.json')) {
    let list = []; try { list = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
    for (const r of list) {
      const file = path.join(path.dirname(f), r.file);
      add({ id: `library:${path.basename(file, '.wav')}`, source: 'library', role: r.role || 'sfx', made: 'code', licence: r.licence, file, available: fs.existsSync(file), origin: `earshot sfx render ${r.recipe}${Object.keys(r.opts || {}).length ? ' ' + JSON.stringify(r.opts) : ''}` });
    }
  }
  for (const file of files.filter((p) => /\.wav$/i.test(p))) {
    add({ id: `library:${path.basename(file, '.wav')}`, source: 'library', role: 'sfx', made: 'unknown', licence: 'unknown: no CREDITS.json or RENDERS.json entry names this file, so do not ship it', file, available: true });
  }
  return out;
}

export async function catalogue({ source, role, refresh = false, measure = true } = {}) {
  let list = [...engineEntries(), ...libraryEntries(), ...uisfxEntries()];
  if (source) list = list.filter((s) => s.source === source);
  if (role) list = list.filter((s) => s.role === role);
  if (measure) {
    for (const s of list) {
      if (!s.available) { s.peak_s = null; s.loudness = null; continue; }
      try {
        const m = await measured(s.file, refresh);
        s.duration_s = m.duration_s; s.peak_s = m.peak_s;
        s.loudness = { lufs: m.lufs, rms_dbfs: m.rms_dbfs, peak_dbfs: m.peak_dbfs, true_peak_dbtp: m.true_peak_dbtp };
      } catch (e) { s.available = false; s.unavailable_reason = `could not be decoded: ${e.message}`; }
    }
    if (dirty) { fs.writeFileSync(CACHE, JSON.stringify(cache)); dirty = false; }
  }
  const count = (k) => list.filter((s) => s.source === k).length;
  return {
    _doc: 'Motion Foundry sound catalogue. peak_s = centre of the loudest 20 ms window, the point the mixer puts on the cue time. loudness.lufs is null for clips too short for the R128 meter (use rms_dbfs and peak_dbfs).',
    counts: { engine: count('engine'), library: count('library'), uisfx: count('uisfx'), unavailable: list.filter((s) => !s.available).length },
    sounds: list,
  };
}

/* One sound by id. Only the sound asked for is measured, so this is fast. */
export async function resolve(id) {
  const all = String(id).startsWith('uisfx:') ? uisfxEntries() : String(id).startsWith('library:') ? libraryEntries() : engineEntries();
  const s = all.find((x) => x.id === id);
  if (!s) throw new Error(`unknown sound "${id}" (see --sound-kit for the catalogue)`);
  if (!s.available) throw new Error(`sound "${id}" is unavailable: ${s.unavailable_reason || 'file missing'}`);
  return s;
}
