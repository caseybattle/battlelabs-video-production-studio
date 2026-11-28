#!/usr/bin/env node
/* looks/studio.mjs: Motion Foundry's entry to the vendored video-studio engine (HyperFrames + GSAP).

   node looks/studio.mjs <spec.yaml> --stage stills|preview|final [--look <id>] [--assets <ledger.json>] [--no-sound]
   node looks/studio.mjs --list                  looks, blocks and moves the engine offers
   node looks/studio.mjs --plate <image-or-video> --id <asset-id> --ledger <ledger.json>
                                                 register a Blender plate (or any picture) so a spec can name it as content.plate

   A video is one spec.yaml naming a look, blocks, moves and asset ids. This wrapper does not change the engine's
   behaviour; it only supplies what is machine-specific, read from looks/studio.config.json:
     engine     where the vendored engine lives
     assets     extra asset ledgers merged over the engine's assets.json (VS_ASSETS)
     fontsDir   local woff2 files so no render fetches Google Fonts (VS_FONTS_DIR)
     blender    Blender executable for the engine's blender/make.mjs (BLENDER_EXE)
     sound      "auto" builds silent when the sfx kit or the mixer is not installed; "off" forces silence
   A ledger named assets.json or assets.local.json beside the spec is picked up automatically.
   Output lands beside the spec in out/<look>/ (stills/, contact.jpg, preview.mp4, final.mp4, project/).

   From Electron (desktop/main.js), one line:
     if (has('--studio')) return import(require('url').pathToFileURL(path.join(__dirname, '..', 'looks', 'studio.mjs')).href).then((m) => m.run(process.argv.slice(process.argv.indexOf('--studio') + 1))).then((code) => app.exit(code));
*/
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const abs = (p) => (path.isAbsolute(p) ? p : path.resolve(here, p));

export function loadConfig() {
  const cfg = JSON.parse(fs.readFileSync(path.join(here, 'studio.config.json'), 'utf8'));
  return { ...cfg, engine: abs(cfg.engine), assets: (cfg.assets || []).map(abs), fontsDir: cfg.fontsDir ? abs(cfg.fontsDir) : '', blender: cfg.blender || '' };
}

function probe(file) {
  const still = /\.(png|jpe?g|webp|gif|svg)$/i.test(file);
  if (still) return { kind: 'image', duration: null, fps: null };
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=avg_frame_rate:format=duration', '-of', 'json', file], { encoding: 'utf8' });
  const j = JSON.parse(r.stdout || '{}');
  const [n, d] = ((j.streams && j.streams[0] && j.streams[0].avg_frame_rate) || '0/1').split('/').map(Number);
  return { kind: 'video', duration: Number(j.format && j.format.duration) || null, fps: d ? Math.round((n / d) * 1000) / 1000 : null };
}

/** Add or replace one entry in a project ledger (same shape as the engine's assets.json; path relative to the ledger). */
export function registerPlate(file, id, ledgerFile, source) {
  if (!fs.existsSync(file)) throw new Error('file not found: ' + file);
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) throw new Error('asset id must be lowercase letters, digits and dashes: ' + id);
  const led = fs.existsSync(ledgerFile) ? JSON.parse(fs.readFileSync(ledgerFile, 'utf8')) : { assets: [] };
  const e = { id, path: path.relative(path.dirname(path.resolve(ledgerFile)), path.resolve(file)).split(path.sep).join('/'), ...probe(file), source: source || 'Motion Foundry Blender plate (desktop/blender)', prompt: 'none', licence: 'own work' };
  const i = led.assets.findIndex((x) => x.id === id);
  if (i >= 0) led.assets[i] = e; else led.assets.push(e);
  fs.mkdirSync(path.dirname(path.resolve(ledgerFile)), { recursive: true });
  fs.writeFileSync(ledgerFile, JSON.stringify(led, null, 1) + '\n');
  return e;
}

/** Run the engine. argv as on the command line. Resolves to the exit code. */
export async function run(argv) {
  argv = argv.slice();
  const cfg = loadConfig();
  const take = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv.splice(i, 2)[1] : undefined; };
  const flag = (k) => { const i = argv.indexOf(k); if (i < 0) return false; argv.splice(i, 1); return true; };
  if (!fs.existsSync(path.join(cfg.engine, 'build.mjs'))) { console.error('studio: engine not found at ' + cfg.engine + ' (see looks/studio.config.json)'); return 2; }
  if (!fs.existsSync(path.join(cfg.engine, 'node_modules', 'hyperframes'))) { console.error(`studio: engine dependencies are not installed. Run once:  npm install --prefix "${cfg.engine}"`); return 2; }

  if (flag('--list')) {
    const ids = (d, ext) => fs.readdirSync(path.join(cfg.engine, d)).filter((f) => f.endsWith(ext) && !f.startsWith('_')).map((f) => f.slice(0, -ext.length));
    console.log('looks:  ' + ids('looks', '.json').join(', '));
    console.log('blocks: ' + ids('blocks', '.mjs').join(', '));
    console.log('moves:  ' + ids('moves', '.mjs').join(', '));
    return 0;
  }
  const plate = take('--plate');
  if (plate) {
    const id = take('--id'), ledger = take('--ledger');
    if (!id || !ledger) { console.error('studio: --plate <file> needs --id <asset-id> and --ledger <ledger.json>'); return 2; }
    const e = registerPlate(plate, id, ledger);
    console.log(`studio: registered ${e.id} (${e.kind}) in ${ledger}`);
    return 0;
  }

  const extra = take('--assets');
  const noSound = flag('--no-sound') || cfg.sound === 'off';
  const spec = argv.find((a) => !a.startsWith('--') && /\.ya?ml$/i.test(a));
  if (!spec) { console.error('usage: node looks/studio.mjs <spec.yaml> --stage stills|preview|final [--look <id>] [--assets <ledger.json>] [--no-sound]'); return 2; }
  const specDir = path.dirname(path.resolve(spec));
  const ledgers = cfg.assets.filter((f) => fs.existsSync(f));
  for (const n of ['assets.json', 'assets.local.json']) { const f = path.join(specDir, n); if (fs.existsSync(f) && path.resolve(f) !== path.join(cfg.engine, 'assets.json')) ledgers.push(f); }
  if (extra) ledgers.push(path.resolve(extra));

  const env = { ...process.env, VS_ASSETS: ledgers.join(';') };
  if (cfg.fontsDir) env.VS_FONTS_DIR = cfg.fontsDir;
  if (cfg.blender && !env.BLENDER_EXE) env.BLENDER_EXE = cfg.blender;
  if (noSound) env.VS_NO_SOUND = '1';
  if (cfg.workers && !env.VS_WORKERS) env.VS_WORKERS = String(cfg.workers);
  // HyperFrames 0.9.69 needs Node >= 22 and the engine spawns it with its own process.execPath. Electron here embeds
  // Node 20, so from Electron (or an old Node) the build runs under the system Node instead (config "node", default "node").
  const major = +process.versions.node.split('.')[0];
  const nodeBin = process.versions.electron || major < 22 ? (cfg.node || 'node') : process.execPath;

  const args = [path.join(cfg.engine, 'build.mjs'), path.resolve(spec), ...argv.filter((a) => a !== spec)];
  const r = spawnSync(nodeBin, args, { stdio: 'inherit', env, cwd: cfg.engine });
  if (r.error) { console.error(`studio: could not start "${nodeBin}" (${r.error.message}). Set "node" in looks/studio.config.json to a Node >= 22 executable.`); return 2; }
  return r.status == null ? 1 : r.status;
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) run(process.argv.slice(2)).then((c) => process.exit(c));
