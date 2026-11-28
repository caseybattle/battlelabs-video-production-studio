// Motion Foundry HTML layer capture.
// Renders an HTML composition (see desktop/html/mf-comp.js for the authoring contract) to RGBA PNG frames
// with real alpha, one frame at a time, from an offscreen Electron window.
//
//   const { captureHtml } = require('./htmlcap');
//   await captureHtml({ html, out, w: 1080, h: 1920, fps: 30, from: 0, to: 179 });
//
// The page must expose  window.__mf = { duration, fps, ready: Promise, seek(tSeconds) }.
// Frames are written as f_00000.png ... Must be called after app 'ready'. For device scale factor 1 the
// process has to start with --force-device-scale-factor=1, and for repeatable pixels with hardware acceleration
// off (main.js does both when --html is present). Every captured frame is checked to be exactly w x h.
const { BrowserWindow, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const withTimeout = (p, ms, what) => {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`Timed out after ${ms / 1000}s: ${what}`)), ms); })]).finally(() => clearTimeout(t));
};

// Runs inside the page. The browser only redraws what changed since the last painted frame, and the pixels of a
// partial redraw are not identical to a full one, so a frame would depend on the frame captured before it. Every
// frame is therefore drawn from the same starting point: paint an empty page, then seek and paint the frame in full.
// Each step waits two animation frames, the second confirming the first was committed.
const SEEK_AND_PAINT = `(t) => new Promise((resolve, reject) => {
  const root = document.documentElement;
  const twice = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));
  root.classList.add('mf-blank');
  twice(() => {
    root.classList.remove('mf-blank');
    try { window.__mf.seek(t); } catch (e) { return reject(e); }
    twice(() => resolve(true));
  });
})`;
const CAPTURE_CSS = `
  html.mf-blank, html.mf-blank *, html.mf-blank *::before, html.mf-blank *::after { visibility: hidden !important; }`;

async function captureHtml(opts) {
  const file = path.resolve(String(opts.html || ''));
  if (!opts.html || !fs.existsSync(file)) throw new Error(`Composition not found: ${opts.html}`);
  if (!opts.out) throw new Error('Missing out folder');
  const out = path.resolve(opts.out);
  const w = Math.round(opts.w || 1080), h = Math.round(opts.h || 1920);
  const log = opts.log || (() => {});
  const onProgress = opts.onProgress || (() => {});
  fs.mkdirSync(out, { recursive: true });

  // Own in-memory session: no cache carried between runs, and no network at all.
  const ses = session.fromPartition('mf-htmlcap');
  const blocked = [];
  ses.webRequest.onBeforeRequest((d, cb) => {
    if (/^(file|data|blob|devtools|chrome):/i.test(d.url)) return cb({});
    blocked.push(d.url);
    cb({ cancel: true });
  });

  const win = new BrowserWindow({
    width: w, height: h, show: false, frame: false, transparent: true, backgroundColor: '#00000000',
    useContentSize: true, enableLargerThanScreen: true, skipTaskbar: true, focusable: false,
    webPreferences: { offscreen: true, session: ses, backgroundThrottling: false, contextIsolation: true, sandbox: true, nodeIntegration: false, zoomFactor: 1 },
  });
  const wc = win.webContents;
  const pageErrors = [];
  wc.on('console-message', (_e, level, msg, line, src) => { if (level >= 2 && !/Security Warning/.test(msg)) { pageErrors.push(msg); log(`[page] ${msg} (${path.basename(String(src || ''))}:${line})`); } });
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e) => e.preventDefault());
  let crashed = null;
  wc.on('render-process-gone', (_e, d) => { crashed = d.reason; });
  const js = (code) => wc.executeJavaScript(code, true);

  try {
    wc.setFrameRate(60);
    win.setContentSize(w, h);
    const url = pathToFileURL(file);
    url.searchParams.set('mfcapture', '1');
    await withTimeout(wc.loadURL(url.toString()), 30000, 'loading ' + file);
    wc.setZoomFactor(1);
    // The rule SEEK_AND_PAINT uses to paint an empty page before each frame.
    await wc.insertCSS(CAPTURE_CSS, { cssOrigin: 'user' });

    // Wait for the composition to announce itself, then for its own ready promise and every font face
    // it declares (document.fonts.ready alone misses faces first used later in the timeline).
    const info = await withTimeout(js(`(async () => {
      const t0 = performance.now();
      while (!(window.__mf && typeof window.__mf.seek === 'function')) {
        if (performance.now() - t0 > 15000) throw new Error('window.__mf was not defined within 15 s (expected { duration, fps, ready, seek })');
        await new Promise((r) => setTimeout(r, 25));
      }
      await window.__mf.ready;
      const faces = [...document.fonts];
      const res = await Promise.all(faces.map((f) => f.load().then(() => null, (e) => f.family + ' ' + f.weight + ' ' + f.style + ': ' + (e && e.message || e))));
      await document.fonts.ready;
      try { window.__mf.seek(0); } catch (e) {}
      return {
        duration: +window.__mf.duration, fps: +window.__mf.fps, dpr: window.devicePixelRatio,
        iw: window.innerWidth, ih: window.innerHeight,
        fonts: faces.length, fontErrors: res.filter(Boolean),
        bodyBg: getComputedStyle(document.body).backgroundColor, htmlBg: getComputedStyle(document.documentElement).backgroundColor,
      };
    })()`), 45000, 'waiting for window.__mf.ready and fonts');

    if (!(info.duration > 0)) throw new Error('window.__mf.duration must be a positive number of seconds');
    const fps = +opts.fps || info.fps || 30;
    const total = Math.max(1, Math.round(info.duration * fps));
    const from = opts.from != null ? Math.max(0, Math.round(opts.from)) : 0;
    const to = opts.to != null ? Math.round(opts.to) : total - 1;
    if (to < from) throw new Error(`--to (${to}) is before --from (${from})`);
    const warnings = [];
    if (info.dpr !== 1) throw new Error(`Device scale factor is ${info.dpr}, expected 1 (start Electron with --force-device-scale-factor=1)`);
    if (info.iw !== w || info.ih !== h) throw new Error(`Viewport is ${info.iw}x${info.ih}, expected ${w}x${h}`);
    if (to > total - 1) warnings.push(`--to ${to} is past the last frame of the composition (${total - 1}); later frames hold the end state`);
    if (opts.fps && info.fps && +opts.fps !== info.fps) warnings.push(`capturing at ${fps} fps but the composition declares ${info.fps} fps`);
    for (const e of info.fontErrors) warnings.push('font failed to load: ' + e);
    const opaque = (c) => c && !/rgba\(.*,\s*0\)$|transparent/.test(c);
    if (opaque(info.bodyBg) || opaque(info.htmlBg)) warnings.push(`page background is not transparent (html ${info.htmlBg}, body ${info.bodyBg}); the layer will have no alpha`);

    const t0 = Date.now();
    let bytes = 0;
    for (let f = from; f <= to; f++) {
      if (crashed) throw new Error('Renderer crashed: ' + crashed);
      await withTimeout(js(`(${SEEK_AND_PAINT})(${f / fps})`), 20000, `painting frame ${f} (no animation frame arrived)`);
      const img = await withTimeout(wc.capturePage(), 20000, `capturing frame ${f}`);
      const size = img.getSize();
      if (size.width !== w || size.height !== h) throw new Error(`Frame ${f} came back ${size.width}x${size.height}, expected ${w}x${h}`);
      const png = img.toPNG();
      fs.writeFileSync(path.join(out, `f_${String(f).padStart(5, '0')}.png`), png);
      bytes += png.length;
      onProgress(f - from + 1, to - from + 1, f);
    }
    const secs = (Date.now() - t0) / 1000;
    const n = to - from + 1;
    for (const u of [...new Set(blocked)]) warnings.push('blocked network request: ' + u);
    return { ok: true, out, frames: n, from, to, w, h, fps, duration: info.duration, seconds: +secs.toFixed(2), secondsPerFrame: +(secs / n).toFixed(4), bytes, fonts: info.fonts, pageErrors: pageErrors.length, warnings };
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

module.exports = { captureHtml };
