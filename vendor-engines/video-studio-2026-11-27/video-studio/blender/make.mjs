// Blender asset pipeline: one recipe + params -> headless Blender render -> ffmpeg encode -> assets.json entry.
//   node blender/make.mjs <recipe> --id <asset-id> [--look word-pop-candy] [--ratio 9:16|16:9|1:1] [--seconds 4] [--fps 30]
//        [--quality draft|final] [--seed 1] [--move static|dolly-in-slow|push-in-emotional|crane-reveal|rack-focus|orbit]
//        [--depth] [--no-register] [--<recipe option> <value> ...]
//   node blender/make.mjs --list
// --seconds 0 on a plate recipe renders one still (pair it with --depth for parallax-3layer).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE);
const BLENDER = process.env.BLENDER_EXE || 'blender';
const RECIPES = path.join(HERE, 'recipes.py');

const die = (m) => { console.error(`make: ${m}`); process.exit(1); };
const run = (cmd, args, quiet = true) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 << 20, stdio: quiet ? 'pipe' : 'inherit' });
  if (r.status !== 0) die(`${path.basename(cmd)} failed (exit ${r.status})\n${(r.stdout || '').slice(-3000)}\n${(r.stderr || '').slice(-2000)}`);
  return r.stdout || '';
};
const blender = (...a) => run(BLENDER, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', RECIPES, '--', ...a]);

const argv = process.argv.slice(2);
if (argv[0] === '--list' || !argv.length) {
  const out = blender('--list');
  const list = JSON.parse(out.split('\n').find((l) => l.startsWith('{')));
  for (const [k, v] of Object.entries(list)) console.log(`${k.padEnd(18)} ${v.family.padEnd(8)} ${v.options}`);
  process.exit(0);
}

const recipe = argv[0];
const a = { look: 'word-pop-candy', ratio: '9:16', seconds: '4', fps: '30', quality: 'draft', seed: '1', move: 'static' };
const opts = {};
const CORE = new Set(['id', 'look', 'ratio', 'seconds', 'fps', 'quality', 'seed', 'move', 'depth', 'no-register', 'orbit-deg', 'samples', 'view']);
for (let i = 1; i < argv.length; i++) {
  const k = argv[i].replace(/^--/, '');
  const flag = k === 'depth' || k === 'no-register';
  const v = flag ? true : argv[++i];
  if (CORE.has(k)) a[k] = v; else opts[k] = v;
}
if (!a.id || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(a.id)) die('--id <asset-id> required (lowercase, digits, dashes)');
const look = JSON.parse(fs.readFileSync(path.join(ROOT, 'looks', `${a.look}.json`), 'utf8'));
const [rw, rh] = a.ratio.split(':').map(Number);
if (!rw || !rh) die(`bad --ratio ${a.ratio}`);
const final = a.quality === 'final';
const short = final ? 1080 : 540;
const even = (n) => Math.round(n / 2) * 2;
const res = rw >= rh ? [even((short * rw) / rh), short] : [short, even((short * rh) / rw)];
const fps = Number(a.fps);
const frames = Math.max(1, Math.round(Number(a.seconds) * fps));

const work = path.join(HERE, '.work', a.id);
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(work, { recursive: true });
const job = {
  recipe, look_id: look.id, palette: look.palette, res, tex_res: final ? [2048, 2048] : [1024, 1024], fps, frames,
  quality: a.quality, seed: Number(a.seed), move: a.move, orbit_deg: Number(a['orbit-deg'] ?? 60), depth: !!a.depth,
  samples: a.samples ? Number(a.samples) : null, view: a.view || 'AgX', opts, out: work,
};
fs.writeFileSync(path.join(work, 'job.json'), JSON.stringify(job, null, 2));
const t0 = Date.now();
console.log(`make: ${recipe} -> ${a.id} (${look.id}, ${res.join('x')}, ${frames} f, ${a.quality})`);
blender(path.join(work, 'job.json'));
const r = JSON.parse(fs.readFileSync(path.join(work, 'result.json'), 'utf8'));

// ---------- encode ----------
const outDir = path.join(ROOT, 'assets', 'blender');
fs.mkdirSync(outDir, { recursive: true });
const ff = (args) => run('ffmpeg', ['-y', '-v', 'error', ...args]);
const BT709 = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
const h264 = (input, file) => ff(['-framerate', String(fps), '-i', input, '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', final ? '14' : '17', '-tune', 'film', ...BT709, '-movflags', '+faststart', file]);
const files = [];
let main;
if (r.still) {
  main = path.join(outDir, `${a.id}.png`);
  ff(['-i', path.join(work, 'still.png'), '-pix_fmt', r.kind === 'hero' ? 'rgba' : 'rgb24', main]);
} else if (r.kind === 'hero') {
  // alpha: VP9 WebM with yuva420p, Chrome (HyperFrames) plays it transparent in <video>
  main = path.join(outDir, `${a.id}.webm`);
  ff(['-framerate', String(fps), '-i', path.join(work, 'frames', 'f_%04d.png'), '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p',
    '-crf', final ? '18' : '24', '-b:v', '0', '-row-mt', '1', '-auto-alt-ref', '0', main]);
} else {
  main = path.join(outDir, `${a.id}.mp4`);
  h264(path.join(work, 'frames', 'f_%04d.png'), main);
}
files.push([a.id, main]);
if (job.depth && r.depth_range) {
  const d = r.still ? path.join(outDir, `${a.id}-depth.png`) : path.join(outDir, `${a.id}-depth.mp4`);
  if (r.still) ff(['-i', path.join(work, 'depth.png'), '-pix_fmt', 'gray16be', d]);
  else h264(path.join(work, 'depth', 'd_%04d.png'), d);
  files.push([`${a.id}-depth`, d]);
}
const secs = ((Date.now() - t0) / 1000).toFixed(0);
console.log(`make: rendered in ${r.total_s} s (Blender), ${secs} s total; ${files.map((f) => path.relative(ROOT, f[1])).join(', ')}`);
fs.writeFileSync(path.join(work, 'timing.json'), JSON.stringify({ blender_s: r.total_s, total_s: Number(secs), res, frames, quality: a.quality }));

// ---------- register ----------
if (!a['no-register']) {
  const params = { look: look.id, ratio: a.ratio, seconds: Number(a.seconds), fps, quality: a.quality, seed: job.seed, move: a.move, ...opts };
  for (const [id, f] of files) {
    const kind = id.endsWith('-depth') ? 'depth (disparity, near = white)' : `${r.kind}${r.kind === 'overlay' ? ' (black ground, screen blend)' : r.kind === 'hero' ? ' (VP9 alpha)' : ''}`;
    run('node', [path.join(ROOT, 'assets.mjs'), 'add', id, f, '--source', `Blender 5.3 recipe ${recipe} + params ${JSON.stringify(params)}; ${kind}`,
      '--licence', 'own work', '--prompt', 'none (procedural Blender recipe)']);
  }
  console.log(`make: registered ${files.map((f) => f[0]).join(', ')}`);
}
