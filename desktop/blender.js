// Motion Foundry: Blender plate engine wrapper.
//
//   node desktop/blender.js <shot.json> --out <dir> [--scale 0.6667 --samples 64 --frames 0-179 --still N]
//   require('./blender').run(argv)   // argv = the args after --blender, or a full argv containing --blender
//
// Finds blender.exe (env MF_BLENDER overrides), runs desktop/blender/mf_blender.py headless,
// streams progress lines and resolves with the exit code.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const os = require('os');

// Default install places, newest version first: ~/tools/blender-*, Program Files, macOS app, then PATH.
function listDir(dir, re) {
  try { return fs.readdirSync(dir).filter((n) => re.test(n)).sort().reverse().map((n) => path.join(dir, n)); } catch { return []; }
}
function defaultCandidates() {
  const exe = process.platform === 'win32' ? 'blender.exe' : 'blender';
  const out = listDir(path.join(os.homedir(), 'tools'), /^blender-/).map((d) => path.join(d, exe));
  out.push(...listDir('C:/Program Files/Blender Foundation', /^Blender/).map((d) => path.join(d, 'blender.exe')));
  out.push('/Applications/Blender.app/Contents/MacOS/Blender');
  for (const d of (process.env.PATH || '').split(path.delimiter)) if (d) out.push(path.join(d, exe));
  return out;
}
const DEFAULT_BLENDER = 'MF_BLENDER, ~/tools/blender-*/, Program Files/Blender Foundation, or PATH';

function findBlender() {
  const candidates = [process.env.MF_BLENDER, ...defaultCandidates()].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return null;
}

function scriptPath() {
  // inside a packaged app the .py lives outside the asar archive
  return path.join(__dirname, 'blender', 'mf_blender.py').replace('app.asar', 'app.asar.unpacked');
}

function run(argv, opts = {}) {
  let args = Array.isArray(argv) ? argv.slice() : [];
  const i = args.indexOf('--blender');
  if (i >= 0) args = args.slice(i + 1);
  const log = opts.log || ((s) => process.stdout.write(s + '\n'));
  return new Promise((resolve) => {
    const exe = findBlender();
    if (!exe) {
      log('[blender] Blender not found. Looked in ' + DEFAULT_BLENDER + '. Set MF_BLENDER to the blender executable.');
      return resolve(2);
    }
    if (!args.length || args[0].startsWith('--')) {
      log('[blender] usage: --blender <shot.json> --out <dir> [--scale 0.6667 --samples 64 --frames 0-179 --still N]');
      return resolve(2);
    }
    args[0] = path.resolve(args[0]);
    const o = args.indexOf('--out');
    if (o >= 0 && args[o + 1]) args[o + 1] = path.resolve(args[o + 1]);
    const child = spawn(exe, ['-b', '--factory-startup', '-noaudio', '-P', scriptPath(), '--', ...args],
      { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let buf = '';
    let errTail = '';
    let finished = false;
    const outDir = o >= 0 && args[o + 1] ? args[o + 1] : path.join(path.dirname(args[0]), 'frames');
    const opt = (k) => { const j = args.indexOf(k); return j >= 0 ? String(args[j + 1]) : null; };
    const missing = () => {
      // Blender can exit 0 after a failed script: trust the files, not the exit code
      const pad = (n, w) => String(n).padStart(w, '0');
      let want = [];
      if (opt('--still')) want = opt('--still').split(',').map((n) => 'still_' + pad(+n, 4) + '.png');
      else if (opt('--frames')) {
        const [a, b] = opt('--frames').split('-').map(Number);
        for (let f = a; f <= (Number.isFinite(b) ? b : a); f++) want.push('f_' + pad(f, 5) + '.png');
      } else want = ['f_00000.png'];
      return want.filter((n) => { try { return fs.statSync(path.join(outDir, n)).size < 1000; } catch (e) { return true; } });
    };
    const onData = (d) => {
      buf += d.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const line of lines) {
        // Blender is chatty: pass our own progress lines and anything that looks like a failure
        if (line.startsWith('[mf] finished')) finished = true;
        if (line.startsWith('[mf]') || /Error|Traceback|^\s+File "/.test(line)) log(line);
        if (opts.verbose && !line.startsWith('[mf]')) log(line);
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', (d) => { errTail = (errTail + d.toString()).slice(-4000); onData(d); });
    child.on('error', (e) => { log('[blender] failed to start: ' + e.message); resolve(1); });
    child.on('close', (code) => {
      if (code !== 0 && errTail) log(errTail);
      code = code == null ? 1 : code;
      if (code === 0) {
        const miss = missing();
        if (!finished) { log('[blender] the script did not finish (no "[mf] finished" line)'); code = 1; }
        else if (miss.length) { log('[blender] missing output: ' + miss.slice(0, 5).join(', ') + (miss.length > 5 ? ' ...' : '') + ' in ' + outDir); code = 1; }
      }
      log('[blender] exit ' + code);
      resolve(code);
    });
  });
}

module.exports = { run, findBlender, DEFAULT_BLENDER };

if (require.main === module) {
  run(process.argv.slice(2)).then((code) => process.exit(code));
}
