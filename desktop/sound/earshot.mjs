// Motion Foundry sound: a thin wrapper around the earshot CLI (Leonxlnx/earshot, MIT), installed in its own venv.
//   measure(file, opts)             -> earshot's meter readings as JSON (LUFS, true peak, bands, attack, peak time ...)
//   render(recipe, opts, outWav)    -> renders one sound of earshot's shipped bank (e.g. "riser/tension") to a WAV
//   compare(a, b, opts)             -> earshot's A/B of two files (how B differs from A, in measured words)
// earshot measures; it makes no taste and no licence calls. Nothing here loads a model except compare().
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run } from './dsp.mjs';

export function earshotPython() {
  const home = process.env.EARSHOT_DIR || path.join(os.homedir(), 'earshot');
  const py = process.env.EARSHOT_PY || path.join(home, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  if (!fs.existsSync(py)) throw new Error(`earshot is not installed: ${py} is missing. Install it into ${home} (see desktop/sound/README.md) or set EARSHOT_PY.`);
  return py;
}

async function earshot(args, { threads } = {}) {
  const env = { ...process.env, EARSHOT_THREADS: String(threads || process.env.EARSHOT_THREADS || 2), PYTHONUTF8: '1' };
  const { stdout } = await run(earshotPython(), ['-I', '-m', 'earshot', ...args, '--json'], { env });
  const text = stdout.toString('utf8');
  try { return JSON.parse(text.slice(text.indexOf('{'))); } catch { throw new Error(`earshot ${args[0]} did not return JSON: ${text.slice(0, 300)}`); }
}

const need = (file) => { const f = path.resolve(file); if (!fs.existsSync(f)) throw new Error(`no such audio file: ${file}`); return f; };

/* opts: { light: skip onsets/pitch (default true: fast), start, end (seconds), music: also tempo and key } */
export function measure(file, opts = {}) {
  const a = ['measure', need(file)];
  if (opts.light !== false) a.push('--light');
  if (opts.music) a.push('--music');
  if (opts.start != null) a.push('--start', String(opts.start));
  if (opts.end != null) a.push('--end', String(opts.end));
  return earshot(a, opts);
}

/* opts: { seed, dur, apex, pitch, peak (dBFS, default -1), sr (default 48000) }. Writes a 24-bit WAV and, beside it,
   appends the recipe to RENDERS.json so the catalogue knows what the file is. */
export async function render(recipe, opts = {}, outWav) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(String(recipe))) throw new Error(`recipe must look like family/name (e.g. riser/tension), got "${recipe}"`);
  if (!outWav || !/\.wav$/i.test(outWav)) throw new Error('render needs an output path ending in .wav');
  const out = path.resolve(outWav);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const a = ['sfx', 'render', recipe, '-o', out, '--sr', String(opts.sr || 48000)];
  for (const k of ['seed', 'dur', 'apex', 'pitch', 'peak']) if (opts[k] != null) a.push(`--${k}`, String(opts[k]));
  const res = await earshot(a, opts);
  const note = {
    file: path.basename(out), recipe, opts: Object.fromEntries(['seed', 'dur', 'apex', 'pitch', 'peak'].filter((k) => opts[k] != null).map((k) => [k, opts[k]])),
    made: 'code', role: opts.role || roleOf(recipe),
    licence: 'own render of an earshot bank recipe (earshot code MIT, Leon Lin); the output is our own work',
    rendered: new Date().toISOString(),
  };
  const side = path.join(path.dirname(out), 'RENDERS.json');
  let list = [];
  try { list = JSON.parse(fs.readFileSync(side, 'utf8')); } catch {}
  list = list.filter((x) => x.file !== note.file).concat(note);
  fs.writeFileSync(side, JSON.stringify(list, null, 2) + '\n');
  return { ok: true, out, recipe, ...res };
}

export function roleOf(recipe) {
  const f = String(recipe).split('/')[0];
  if (/riser/.test(f)) return 'riser';
  if (/whoosh|swipe|swish/.test(f)) return 'whoosh';
  if (/hit|impact|thump|slam/.test(f)) return 'hit';
  if (/pop/.test(f)) return 'pop';
  if (/tap|click|tick|key/.test(f)) return 'click';
  if (/chime|bell/.test(f)) return 'chime';
  return 'sfx';
}

/* opts: { query: a description both should match, aStart, aEnd, bStart, bEnd }. Loads earshot's listening models
   (about a minute on this PC the first time in a process). */
export function compare(a, b, opts = {}) {
  const args = ['ab', need(a), need(b)];
  if (opts.query) args.push('--query', opts.query);
  for (const [k, f] of [['aStart', '--a-start'], ['aEnd', '--a-end'], ['bStart', '--b-start'], ['bEnd', '--b-end']]) if (opts[k] != null) args.push(f, String(opts[k]));
  return earshot(args, opts);
}

/* The bank's sounds, optionally one kind (riser, whoosh, hit ...). */
export function list(kind) {
  return earshot(['sfx', 'list', ...(kind ? ['--kind', kind] : [])]);
}
