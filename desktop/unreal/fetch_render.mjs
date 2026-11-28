// Motion Foundry: Unreal return path, PC side.
//
//   node fetch_render.mjs <url-or-local.tar> <shot-name> [--sha256 <hex>] [--scene scene.json --out new.json [--bottom]]
//
// Downloads the tar that mf_return.sh produced (or takes a local one), checks its sha256 when given, unpacks it to
// Documents/Motion Foundry/unreal/<shot-name>/render/, checks the frames, and prints the folder and frame count as
// JSON. With --scene/--out it also runs the desktop app's --ue-attach job so the new scene has the render placed.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const [src, name] = args;
if (!src || !name || src.startsWith('--')) { console.error('usage: node fetch_render.mjs <url-or-tar> <shot-name> [--sha256 hex] [--scene s.json --out new.json [--bottom]]'); process.exit(2); }
const safe = name.replace(/[^\w.-]+/g, '-');
const docs = path.join(os.homedir(), 'Documents');
const oneDriveDocs = path.join(os.homedir(), 'OneDrive', 'Documents');
const root = path.join(fs.existsSync(path.join(oneDriveDocs, 'Motion Foundry')) ? oneDriveDocs : docs, 'Motion Foundry', 'unreal', safe);
const renderDir = path.join(root, 'render');
fs.mkdirSync(renderDir, { recursive: true });

let tar = src;
if (/^https?:\/\//i.test(src)) {
  tar = path.join(root, `${safe}.tar`);
  // curl (built into Windows 10+) rather than Node's fetch: fetch timed out connecting to the CDN on this PC
  // while curl reached it, and curl streams large shots straight to disk with retries.
  try { execFileSync('curl', ['-fsSL', '--retry', '3', '-o', tar, src], { stdio: 'inherit' }); }
  catch { console.error('download failed'); process.exit(1); }
}
const want = opt('--sha256');
if (want) {
  const got = crypto.createHash('sha256').update(fs.readFileSync(tar)).digest('hex');
  if (got !== want.toLowerCase()) { console.error(`sha256 mismatch: got ${got}`); process.exit(1); }
}
// Windows 10+ ships bsdtar as System32\tar.exe. Name it directly: a GNU tar earlier on PATH (Git Bash) reads
// "C:\..." as a remote host and fails.
const winTar = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : null;
execFileSync(winTar && fs.existsSync(winTar) ? winTar : 'tar', ['-xf', tar, '-C', renderDir]);
const frames = fs.readdirSync(renderDir).filter((f) => /^mf\.\d+\.png$/.test(f)).sort();
frames.forEach((f, i) => { if (f !== `mf.${String(i).padStart(4, '0')}.png`) { console.error(`gap in frames at ${i}: ${f}`); process.exit(1); } });
const doneFile = path.join(renderDir, '_done.txt');
const doneTxt = fs.existsSync(doneFile) ? fs.readFileSync(doneFile, 'utf8') : '';
const result = { folder: renderDir, frames: frames.length, done: /^ok/.test(doneTxt), mode: /mode=plate/.test(doneTxt) ? 'plate' : 'alpha',
  issues: [...doneTxt.matchAll(/^issue=(.*)$/gm)].map((m) => m[1]) };   // settings Unreal rejected or clamped

const scene = opt('--scene'), outScene = opt('--out');
if (scene && outScene) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const repo = path.resolve(here, '..', '..');
  const exe = path.join(repo, 'release', 'Motion Foundry-win32-x64', 'Motion Foundry.exe');
  const cmd = fs.existsSync(exe) ? [exe, []] : [path.join(repo, 'node_modules', '.bin', 'electron.cmd'), [path.join(repo, 'desktop')]];
  const jobArgs = [...cmd[1], '--ue-attach', scene, '--seq', renderDir, '--out', outScene, ...(args.includes('--bottom') ? ['--bottom'] : [])];
  execFileSync(cmd[0], jobArgs, { stdio: 'inherit', shell: cmd[0].endsWith('.cmd') });
  result.scene = path.resolve(outScene);
}
console.log(JSON.stringify(result));
