// Motion Foundry desktop shell.
//   Interactive:  "Motion Foundry.exe" [--scene path/to/scene.json]
//   Headless (never touch the live scene file):
//     --render   scene.json --out video.mp4 [--format mp4|webm] [--mbps 14] [--from s] [--to s] [--transparent] [--strict]
//                (--out x.gif [--gif-fps 15] [--gif-width 540] for a GIF; --out x.zip [--opaque] for a PNG-sequence zip)
//     --still    scene.json --out frame.png [--at 2.5] [--transparent] [--strict]
//     --sheet    scene.json --out sheet.png [--at 0.5,2,4]           (contact sheet; default 5 evenly spaced frames)
//     --frames   scene.json --out folder    [--from s] [--to s] [--opaque]   (PNG sequence, transparent by default)
//     --validate scene.json                                         (prints problems as JSON; exit 1 if any)
//     --schema   [--out schema.json]                                (the scene format, for authors and agents)
//     --unreal   scene.json --out folder                            (Unreal package: shot.glb, shot.json, mf_unreal_render.py)
//     --ue-attach scene.json --seq render-folder --out new.json [--bottom]
//                (Unreal return path: adds the rendered frame sequence as a layer, hides the 3D it replaces;
//                 --bottom puts an opaque full-frame plate under everything instead; automatic when the
//                 render's _done.txt says mode=plate)
//     --html     comp.html --out folder [--w 1080] [--h 1920] [--fps 30] [--from frame] [--to frame]
//                (HTML/GSAP layer: captures a composition that exposes window.__mf to RGBA PNGs f_00000.png ...
//                 with real alpha; --from/--to are frame numbers here. See desktop/html/mf-comp.js)
//     --blender  shot.json --out folder [--scale 0.67] [--samples 64] [--frames 0-179]
//                (Blender plate: hands the whole command line to desktop/blender.js)
//     --sound-search "words" [--license cc0] [--category sound_effect] [--duration shortest|short|medium|long] [--page-size 10]
//                (openly licensed audio through Openverse; prints results as JSON)
//     --sound-fetch <openverse id or url> --out <dir> [--role foley]   (download, 48 kHz WAV, CREDITS.json in <dir>)
//                (an https:// link must be the LAST argument: Electron refuses to start when anything follows a URL.
//                 An id, or the link without https://, can sit anywhere)
//     --sound-measure <file> [--start s] [--end s] [--full]            (earshot's meter readings as JSON)
//     --sound-render <recipe> --out <wav> [--seed n] [--dur s] [--apex s] [--pitch E5] [--peak dB]
//                (one sound of earshot's bank, e.g. riser/tension)
//     --sound-compare <a> --with <b> [--query "words"]                 (earshot A/B of two files)
//     --sound-kit [--source engine|uisfx|library] [--role hit] [--refresh] [--out kit.json]   (the sound catalogue)
//     --sound-mix <cues.json> --out <base>                             (mix + stems + report; desktop/sound/cue.mjs)
//     --batch    jobs.json     (stills and clips from one launch: [{kind: still|video, scene, base, at, mbps, out}])
//     --film <command> ...         (cut real footage from a film.json shot list: desktop/film.mjs, see AGENTS.md)
//     --finish ...                 (everything after it goes to desktop/finish.mjs, run with the system Node)
//     --studio <spec.yaml> --stage <stage> [--look id]   (looks/studio.mjs, run with the system Node, not Electron's)
//   Exit codes: 0 ok · 1 failed or problems · 2 bad arguments · 3 timed out.
// The interactive window mirrors its scene to Documents/Motion Foundry/scene.json (pretty-printed, only after real
// edits) and reloads whenever something else changes that file.
const { app, BrowserWindow, ipcMain, dialog, protocol, net, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { Readable } = require('node:stream');

const argv = process.argv.slice(app.isPackaged ? 1 : 2);
const has = (name) => argv.includes(name);
const arg = (name) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null; };
const KINDS = { '--render': 'render', '--still': 'still', '--sheet': 'sheet', '--frames': 'frames', '--validate': 'validate', '--schema': 'schema', '--unreal': 'unreal', '--ue-attach': 'ueattach', '--batch': 'batch' };
const jobFlag = Object.keys(KINDS).find(has);
const outPath = arg('--out');
const docsDir = path.join(app.getPath('documents'), 'Motion Foundry');
const sceneFile = path.resolve(arg('--scene') || path.join(docsDir, 'scene.json'));
const appDir = path.join(__dirname, 'app');

// The HTML layer is captured at exactly 1 CSS px = 1 image px whatever the display scaling is. Only for --html, so
// nothing else changes.
if (has('--html')) {
  app.commandLine.appendSwitch('force-device-scale-factor', '1');
  app.commandLine.appendSwitch('disable-lcd-text');
  // Draw on the CPU. The GPU path re-uses glyphs and textures cached from earlier frames (and earlier windows), so
  // the same frame came out with different pixels depending on what was captured before it. Measured, not guessed.
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('force-color-profile', 'srgb');
}

protocol.registerSchemesAsPrivileged([{ scheme: 'mf', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

function log(...a) { try { process.stdout.write(a.join(' ') + '\n'); } catch {} }
function fail(code, msg) { log(msg); app.exit(code); }

let win = null;
let lastWritten = '';
let job = null;
let watchdog = null;
const kick = (secs = 120) => { clearTimeout(watchdog); watchdog = setTimeout(() => fail(3, `Timed out: no progress for ${secs}s.`), secs * 1000); };

app.whenReady().then(() => {
  // Jobs that never open the editor page. Checked first so they cannot be mistaken for a scene job.
  if (has('--html')) return runHtml();
  if (has('--blender')) return runBlender();
  const soundFlag = SOUND_FLAGS.find(has);
  if (soundFlag) return runSound(soundFlag);
  if (has('--finish')) return runNode('--finish', path.join(__dirname, 'finish.mjs'), 'the finishing tool (desktop/finish.mjs)');
  if (has('--film')) return runNode('--film', path.join(__dirname, 'film.mjs'), 'the film tool (desktop/film.mjs)');
  if (has('--studio')) return runNode('--studio', path.join(__dirname, '..', 'looks', 'studio.mjs'), 'the looks studio (looks/studio.mjs)');

  // mf://app/...  -> bundled app files;  mf://fs/C:/path/file.png -> any local file the scene references
  protocol.handle('mf', async (req) => {
    const u = new URL(req.url);
    const file = u.host === 'app' ? path.join(appDir, decodeURIComponent(u.pathname)) : decodeURIComponent(u.pathname).replace(/^\/([A-Za-z]:)/, '$1');
    // Video needs byte ranges: without them Chromium can only seek inside what it has already read, so a long clip
    // kept showing its first frames.
    const rg = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') || '');
    if (u.host !== 'app' && rg) {
      try {
        const size = fs.statSync(file).size, a = +rg[1], z = rg[2] ? Math.min(+rg[2], size - 1) : size - 1;
        const type = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4' }[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream';
        const h = { 'Access-Control-Allow-Origin': '*', 'Accept-Ranges': 'bytes', 'Content-Type': type };
        if (a >= size) return new Response('', { status: 416, headers: { ...h, 'Content-Range': `bytes */${size}` } });
        return new Response(Readable.toWeb(fs.createReadStream(file, { start: a, end: z })), { status: 206, headers: { ...h, 'Content-Range': `bytes ${a}-${z}/${size}`, 'Content-Length': String(z - a + 1) } });
      } catch { return new Response('Not found: ' + file, { status: 404, headers: { 'Access-Control-Allow-Origin': '*' } }); }
    }
    try {
      const res = await net.fetch(pathToFileURL(file).toString(), { headers: req.headers });
      const h = new Headers(res.headers);
      h.set('Access-Control-Allow-Origin', '*');
      if (/\.m?js$/.test(file)) h.set('Content-Type', 'text/javascript');
      if (/\.css$/.test(file)) h.set('Content-Type', 'text/css');
      return new Response(res.body, { status: res.status, headers: h });
    } catch { return new Response('Not found: ' + file, { status: 404, headers: { 'Access-Control-Allow-Origin': '*' } }); }
  });

  if (jobFlag) {
    const kind = KINDS[jobFlag];
    const input = arg(jobFlag);
    if (kind !== 'schema' && !input) return fail(2, `Missing scene file after ${jobFlag}`);
    if (['render', 'still', 'sheet', 'frames', 'unreal', 'ueattach'].includes(kind) && !outPath) return fail(2, 'Missing --out');
    let seq = null;
    if (kind === 'ueattach') { try { seq = findSequence(arg('--seq'), path.dirname(path.resolve(outPath))); } catch (e) { return fail(2, e.message); } }
    let scene = null;
    if (kind === 'batch') {
      let items;
      try { items = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8')); } catch (e) { return fail(2, `Could not read batch ${input}: ${e.message}`); }
      job = { kind, items }; kick(240);
    }
    if (kind !== 'schema' && kind !== 'batch') {
      try { scene = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8')); }
      catch (e) { return fail(2, `Could not read scene ${input}: ${e.message}`); }
    }
    const num = (n) => (arg(n) != null ? +arg(n) : null);
    if (kind !== 'batch') job = {
      kind, scene, base: input ? path.dirname(path.resolve(input)) : '',
      format: arg('--format') || (outPath && /\.(webm|gif|zip)$/i.test(outPath) ? outPath.split('.').pop().toLowerCase() : 'mp4'), mbps: num('--mbps') || 14,
      gifFps: num('--gif-fps'), gifWidth: num('--gif-width'), opaque: has('--opaque'),
      from: num('--from'), to: num('--to'), strict: has('--strict'),
      transparent: has('--transparent') || (kind === 'frames' && !has('--opaque')),
      times: (arg('--at') || '').split(',').map((s) => parseFloat(s)).filter((v) => isFinite(v)),
      pattern: seq && seq.pattern, frames: seq && seq.frames, bottom: has('--bottom') || !!(seq && seq.plate),
    };
    if (kind === 'frames' || kind === 'unreal') fs.mkdirSync(path.resolve(outPath), { recursive: true });
    kick(180);
  }

  win = new BrowserWindow({
    width: 1500, height: 940, minWidth: 900, minHeight: 600,
    show: !job, backgroundColor: '#f4f3ef', title: 'Motion Foundry',
    icon: path.join(__dirname, 'icon.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, contextIsolation: true },
  });
  win.setMenuBarVisibility(false);
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('console-message', (_e, level, msg) => { if (job && level >= 2 && !/Security Warning/.test(msg)) log('[page]', msg); });
  win.webContents.on('render-process-gone', (_e, d) => { if (job) fail(1, 'Renderer crashed: ' + d.reason); });
  win.webContents.on('did-fail-load', (_e, code, desc) => { if (job) fail(1, `Page failed to load: ${desc} (${code})`); });
  win.loadURL('mf://app/index.html');

  if (!job) watchScene();
});

/* --html: capture an HTML/GSAP composition to RGBA PNG frames (desktop/htmlcap.js). */
async function runHtml() {
  const input = arg('--html');
  if (!input) return fail(2, 'Missing composition file after --html');
  if (!outPath) return fail(2, 'Missing --out');
  if (!fs.existsSync(path.resolve(input))) return fail(2, `Could not read composition ${input}`);
  const num = (n) => (arg(n) != null && isFinite(+arg(n)) ? +arg(n) : null);
  kick(180);
  try {
    const { captureHtml } = require('./htmlcap');
    let last = -1;
    const res = await captureHtml({
      html: input, out: outPath, w: num('--w') || 1080, h: num('--h') || 1920, fps: num('--fps'), from: num('--from'), to: num('--to'),
      log,
      onProgress: (done, total, f) => { kick(120); const pct = Math.floor((done / total) * 10); if (pct !== last) { last = pct; log(`[${Math.round((done / total) * 100)}%] frame ${f}`); } },
    });
    clearTimeout(watchdog);
    const { warnings, ...info } = res;
    log(JSON.stringify(info));
    for (const w of warnings) log('WARNING: ' + w);
    app.exit(0);
  } catch (e) { clearTimeout(watchdog); fail(1, 'Failed: ' + (e && e.message || e)); }
}

/* --blender: the Blender plate engine lives in desktop/blender.js and parses the command line itself. */
async function runBlender() {
  let mod;
  try { mod = require('./blender'); }
  catch (e) {
    if (e && e.code === 'MODULE_NOT_FOUND' && String(e.message).startsWith("Cannot find module './blender'")) return fail(1, 'Blender engine is not installed: desktop/blender.js is missing.');
    return fail(1, 'desktop/blender.js failed to load: ' + (e && e.stack || e));
  }
  if (!mod || typeof mod.run !== 'function') return fail(1, 'desktop/blender.js does not export run(argv).');
  try {
    const res = await mod.run(process.argv);
    const code = typeof res === 'number' ? res : res && typeof res.code === 'number' ? res.code : res && res.ok === false ? 1 : 0;
    app.exit(code);
  } catch (e) { fail(1, 'Blender job failed: ' + (e && e.stack || e)); }
}

/* --sound-*: the sound module (desktop/sound/). Search, fetch, measure, render, catalogue and mix; each prints JSON. */
const SOUND_FLAGS = ['--sound-search', '--sound-fetch', '--sound-measure', '--sound-render', '--sound-compare', '--sound-kit', '--sound-mix'];
async function runSound(flag) {
  const num = (n) => (arg(n) != null && isFinite(+arg(n)) ? +arg(n) : null);
  const mod = (name) => import(pathToFileURL(path.join(__dirname, 'sound', name)).href);
  const value = arg(flag);
  if (flag !== '--sound-kit' && !value) return fail(2, `Missing value after ${flag}`);
  if (['--sound-fetch', '--sound-render', '--sound-mix'].includes(flag) && !outPath) return fail(2, 'Missing --out');
  const alive = setInterval(() => {}, 1000);                    // nothing else keeps the process busy while a tool runs
  try {
    let res;
    if (flag === '--sound-search') {
      res = await (await mod('openverse.mjs')).search({ q: value, license: arg('--license') || 'cc0', category: arg('--category'), duration: arg('--duration'), pageSize: num('--page-size') || 10 });
    } else if (flag === '--sound-fetch') {
      const ov = await mod('openverse.mjs');
      res = await ov.fetch(await ov.resolve(value), outPath, { role: arg('--role') || 'foley', ...(num('--max-mb') ? { maxBytes: num('--max-mb') * 1048576 } : {}) });
    } else if (flag === '--sound-measure') {
      res = await (await mod('earshot.mjs')).measure(value, { light: !has('--full'), start: num('--start'), end: num('--end') });
    } else if (flag === '--sound-render') {
      res = await (await mod('earshot.mjs')).render(value, { seed: num('--seed'), dur: num('--dur'), apex: num('--apex'), pitch: arg('--pitch'), peak: num('--peak'), role: arg('--role') }, outPath);
    } else if (flag === '--sound-compare') {
      if (!arg('--with')) return fail(2, 'Missing --with <second file>');
      res = await (await mod('earshot.mjs')).compare(value, arg('--with'), { query: arg('--query') });
    } else if (flag === '--sound-kit') {
      res = await (await mod('kit.mjs')).catalogue({ source: arg('--source'), role: arg('--role'), refresh: has('--refresh') });
      if (outPath) { fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true }); fs.writeFileSync(path.resolve(outPath), JSON.stringify(res, null, 2) + '\n'); res ={ ok: true, out: path.resolve(outPath), counts: res.counts }; }
    } else {
      res = await (await mod('cue.mjs')).mix(value, outPath);
    }
    clearInterval(alive);
    // Wait for the pipe to take the text before leaving: the catalogue is several hundred KB.
    process.stdout.write(JSON.stringify(res, null, 2) + '\n', () => app.exit(0));
  } catch (e) { clearInterval(alive); fail(1, 'Failed: ' + (e && e.message || e)); }
}

/* --finish / --studio: thin pass-throughs. Everything after the flag goes to the tool, which runs under the system
   Node (set MF_NODE to choose another): HyperFrames needs Node 22 or newer and Electron embeds Node 20. */
function runNode(flag, script, what) {
  if (!fs.existsSync(script)) return fail(1, `${flag}: ${what} is not installed: ${script} is missing.`);
  const rest = process.argv.slice(process.argv.indexOf(flag) + 1);
  if (!rest.length) return fail(2, `Missing arguments after ${flag}`);
  const nodeBin = process.env.MF_NODE || 'node';
  const child = require('node:child_process').spawn(nodeBin, [script, ...rest], { windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined } });
  child.stdout.on('data', (d) => { try { process.stdout.write(d); } catch {} });
  child.stderr.on('data', (d) => { try { process.stderr.write(d); } catch {} });
  child.on('error', (e) => fail(1, e.code === 'ENOENT' ? `${flag}: could not start "${nodeBin}". Install Node 22 or newer, or set MF_NODE to its path.` : `${flag}: ${e.message}`));
  child.on('close', (code) => app.exit(code == null ? 1 : code));
}

/* Finds the numbered frames in a folder (mf.0000.png ...) and returns a pattern relative to the scene that will
   use it (absolute when the folder is elsewhere), plus the frame count. Gaps in the numbering are an error. */
function findSequence(dir, sceneDir) {
  if (!dir) throw new Error('Missing --seq folder (the rendered frames)');
  const abs = path.resolve(dir);
  let names;
  try { names = fs.readdirSync(abs); } catch (e) { throw new Error(`Could not read frames folder ${dir}: ${e.message}`); }
  const groups = new Map();
  for (const n of names) {
    const m = /^(.*?)(\d+)\.(png|jpe?g|exr)$/i.exec(n);
    if (!m) continue;
    const key = `${m[1]}|${m[2].length}|${m[3]}`;
    if (!groups.has(key)) groups.set(key, { prefix: m[1], width: m[2].length, ext: m[3], nums: [] });
    groups.get(key).nums.push(+m[2]);
  }
  const g = [...groups.values()].sort((a, b) => b.nums.length - a.nums.length)[0];
  if (!g) throw new Error(`No numbered frames (like mf.0000.png) in ${dir}`);
  g.nums.sort((a, b) => a - b);
  if (g.nums[0] !== 0) throw new Error(`Frames in ${dir} start at ${g.nums[0]}, expected 0`);
  const missing = g.nums.findIndex((n, i) => n !== i);
  if (missing >= 0) throw new Error(`Frame ${missing} is missing in ${dir}`);
  const rel = path.relative(sceneDir, abs);
  const folder = rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel.split(path.sep).join('/') + '/' : (rel ? abs.split(path.sep).join('/') + '/' : '');
  // The Unreal script writes "mode=plate" into _done.txt for opaque full-frame renders; those go under everything.
  let plate = false;
  try { plate = /mode=plate/.test(fs.readFileSync(path.join(abs, '_done.txt'), 'utf8')); } catch {}
  return { pattern: `${folder}${g.prefix}%0${g.width}d.${g.ext}`, frames: g.nums.length, plate };
}

function watchScene() {
  fs.mkdirSync(path.dirname(sceneFile), { recursive: true });
  let timer = null;
  const check = () => {
    let txt;
    try { txt = fs.readFileSync(sceneFile, 'utf8'); } catch { return; }
    if (!txt.trim() || txt === lastWritten) return;
    try { JSON.parse(txt); } catch { return; } // ignore half-written files
    lastWritten = txt;
    if (win && !win.isDestroyed()) win.webContents.send('scene', txt, path.dirname(sceneFile));
  };
  try { fs.watch(path.dirname(sceneFile), (_ev, name) => { if (!name || path.basename(name) === path.basename(sceneFile)) { clearTimeout(timer); timer = setTimeout(check, 150); } }); } catch (e) { log('watch failed', e.message); }
}

ipcMain.handle('initial-scene', () => {
  try { const t = fs.readFileSync(sceneFile, 'utf8'); lastWritten = t; return { json: t, base: path.dirname(sceneFile) }; } catch { return null; }
});
ipcMain.handle('autosave', (_e, json) => {
  if (job || json === lastWritten) return;     // headless jobs never write the live scene file
  lastWritten = json;
  try { fs.mkdirSync(path.dirname(sceneFile), { recursive: true }); fs.writeFileSync(sceneFile, json); } catch (e) { log('autosave failed', e.message); }
});
ipcMain.handle('scene-path', () => sceneFile);
ipcMain.handle('save-file', async (_e, name, bytes) => {
  const ext = path.extname(name).slice(1);
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath(ext === 'json' ? 'documents' : 'videos'), name), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, Buffer.from(bytes));
  return r.filePath;
});
ipcMain.handle('render-job', () => job);
ipcMain.handle('render-progress', (_e, f, msg) => { if (job) { kick(120); log(`[${Math.round(f * 100)}%] ${msg}`); } });
ipcMain.handle('write-frame', (_e, n, bytes) => {
  kick(120);
  fs.writeFileSync(path.join(path.resolve(outPath), `frame_${String(n).padStart(5, '0')}.png`), Buffer.from(bytes));
});
ipcMain.handle('write-out', (_e, name, bytes) => {
  kick(120);
  fs.writeFileSync(path.join(path.resolve(outPath), path.basename(name)), Buffer.from(bytes));
});
ipcMain.handle('write-item', (_e, i, bytes, info) => {
  kick(240);
  const it = job.items[i], out = path.resolve(it.out), tmp = out + '.part';
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(tmp, Buffer.from(bytes)); fs.renameSync(tmp, out);
  log('ITEM ' + JSON.stringify({ i, out, ...info }));
});
// Interactive Unreal export: Documents/Motion Foundry/unreal/<name>/, then show it in Explorer.
ipcMain.handle('write-bundle', (_e, name, files) => {
  const dir = path.join(docsDir, 'unreal', String(name).replace(/[^\w.-]+/g, '-') || 'shot');
  fs.mkdirSync(dir, { recursive: true });
  for (const [f, bytes] of Object.entries(files)) fs.writeFileSync(path.join(dir, path.basename(f)), Buffer.from(bytes));
  shell.showItemInFolder(path.join(dir, 'mf_unreal_render.py'));
  return dir;
});
ipcMain.handle('job-done', (_e, res) => {
  clearTimeout(watchdog);
  if (!res.ok && !res.soft) return fail(1, 'Failed: ' + res.error);
  if (res.text != null) {
    if (outPath) fs.writeFileSync(path.resolve(outPath), res.text); else log(res.text);
    return app.exit(res.ok ? 0 : 1);
  }
  let out = null;
  if (res.bytes) { out = path.resolve(outPath); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.from(res.bytes)); }
  const warnings = (res.info && res.info.warnings) || [];
  log(JSON.stringify({ ok: true, out: out || (outPath && path.resolve(outPath)), bytes: res.bytes ? res.bytes.length : undefined, ...res.info }));
  for (const w of warnings) log('WARNING: ' + w);
  app.exit(0);
});

app.on('window-all-closed', () => app.quit());
