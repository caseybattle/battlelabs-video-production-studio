// Asset ledger helper. The ledger (assets.json) is the only place a file path lives; specs name the id.
//   node assets.mjs add <id> <file> --source "<where it came from>" --licence "<licence>" [--prompt "<prompt>"]
//                       [--gameplay yes --build "<shipped build>" --level "<level id>"]   (gameplay capture: policy-gate needs both)
//   node assets.mjs list
// duration and fps are filled from ffprobe (null for a still image). Re-adding an id replaces its entry.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(fileURLToPath(import.meta.url));
export const LEDGER = path.join(ROOT, 'assets.json');
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const IMAGE = /\.(png|jpe?g|webp|gif|svg)$/i;

export const loadLedger = () => {
  const led = JSON.parse(fs.readFileSync(LEDGER, 'utf8'));
  // [MF patch 1] VS_ASSETS: extra ledger file(s), ';' separated, merged over assets.json for this run (an id in an extra
  // ledger wins). Paths inside an extra ledger are relative to that ledger file, so a project outside this folder
  // (Motion Foundry productions, Blender plates) brings its own assets without editing assets.json.
  for (const f of (process.env.VS_ASSETS || '').split(';').filter(Boolean)) {
    for (const a of JSON.parse(fs.readFileSync(f, 'utf8')).assets || []) {
      const e = { ...a, path: path.resolve(path.dirname(path.resolve(f)), a.path) };
      const i = led.assets.findIndex((x) => x.id === a.id);
      if (i >= 0) led.assets[i] = e; else led.assets.push(e);
    }
  }
  return led;
};

// Resolve an id to its entry with an absolute path; throws a clear message on an unknown id or a missing file.
export function resolveAsset(id, ledger = loadLedger()) {
  const a = ledger.assets.find((x) => x.id === id);
  if (!a) throw new Error(`unknown asset id "${id}" (not in assets.json; register it with: node assets.mjs add ${id} <file> ...)`);
  const abs = path.resolve(ROOT, a.path);
  if (!fs.existsSync(abs)) throw new Error(`asset "${id}" points to a missing file: ${abs}`);
  return { ...a, abs };
}

export function probe(file) {
  if (/\.json$/i.test(file)) return { kind: 'data', duration: null, fps: null }; // e.g. a VO's word timestamps
  const out = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8' }));
  const v = out.streams.find((s) => s.codec_type === 'video');
  const a = out.streams.find((s) => s.codec_type === 'audio');
  const still = IMAGE.test(file);
  const [n, d] = (v?.avg_frame_rate || '0/1').split('/').map(Number);
  return {
    kind: still ? 'image' : v ? 'video' : a ? 'audio' : 'other',
    duration: still ? null : Number(out.format.duration) || null,
    fps: still || !v || !d ? null : Math.round((n / d) * 1000) / 1000,
  };
}

function add(id, file, opts) {
  if (!ID.test(id)) throw new Error(`bad id "${id}": lowercase letters, digits and dashes only`);
  if (!opts.source || !opts.licence) throw new Error('--source and --licence are required');
  const abs = path.resolve(file);
  if (!fs.existsSync(abs)) throw new Error(`no such file: ${abs}`);
  const rel = path.relative(ROOT, abs);
  const stored = (rel.startsWith('..') || path.isAbsolute(rel) ? abs : rel).split(path.sep).join('/');
  const entry = { id, path: stored, ...probe(abs), source: opts.source, prompt: opts.prompt ?? null, licence: opts.licence };
  // gameplay footage must say which shipped build and level it was captured from (qa.mjs policy-gate, P0)
  if (opts.gameplay) Object.assign(entry, { gameplay: opts.gameplay === 'yes', build: opts.build ?? null, level: opts.level ?? null });
  const ledger = fs.existsSync(LEDGER) ? loadLedger() : { assets: [] };
  ledger.assets = ledger.assets.filter((x) => x.id !== id).concat(entry);
  fs.writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + '\n');
  return entry;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, id, file, ...rest] = process.argv.slice(2);
  const opts = {};
  for (let i = 0; i < rest.length; i += 2) opts[rest[i].replace(/^--/, '')] = rest[i + 1];
  try {
    if (cmd === 'add') console.log(JSON.stringify(add(id, file, opts), null, 2));
    else if (cmd === 'list') for (const a of loadLedger().assets) console.log(`${a.id}\t${a.kind}\t${a.duration ?? '-'}s\t${a.fps ?? '-'}fps\t${a.path}`);
    else throw new Error('usage: node assets.mjs add <id> <file> --source S --licence L [--prompt P] [--gameplay yes|no --build B --level L] | node assets.mjs list');
  } catch (e) {
    console.error(`assets: ${e.message}`);
    process.exit(1);
  }
}
