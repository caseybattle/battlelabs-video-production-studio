// Text boxes over time from a compiled HyperFrames project: the TEXTS(t) feed the readcheck rule needs, plus
// per-frame text coverage. Serves the project with the HyperFrames runtime injected (as `hyperframes snapshot` does),
// seeks with window.__player.renderSeek(t) and reads every visible text element's box from the DOM.
//   node qa/texts.mjs <project dir> [--step 0.1]   -> JSON { W, H, dur, samples: [{ t, texts: [{ id, text, x0, y0, x1, y1 }] }] }
// The caller takes the machine-wide render lock (a headless browser is a render-sized load on this machine).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const RUNTIME = path.join(ROOT, 'node_modules', 'hyperframes', 'dist', 'hyperframe.runtime.iife.js');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.json': 'application/json', '.woff2': 'font/woff2' };

// Newest chrome-headless-shell HyperFrames itself downloaded; ponytail: no download here, a missing browser is a "skipped".
export function findChrome() {
  const base = path.join(os.homedir(), '.cache', 'hyperframes', 'chrome', 'chrome-headless-shell');
  if (!fs.existsSync(base)) return null;
  const vers = fs.readdirSync(base).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).reverse();
  for (const v of vers) {
    const exe = path.join(base, v, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
    if (fs.existsSync(exe)) return exe;
  }
  return null;
}

function serve(dir) {
  const srv = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (url === '/__hf_runtime.js') { res.writeHead(200, { 'content-type': MIME['.js'] }); return res.end(fs.readFileSync(RUNTIME)); }
    const file = path.join(dir, url === '/' ? 'index.html' : url);
    if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    let body = fs.readFileSync(file);
    if (url === '/' || url === '/index.html') body = body.toString().replace('<head>', '<head>\n<script src="/__hf_runtime.js"></script>');
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(body);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

// Under load a seek now and then reads back a partial page (with a video in shot: 1 of ~10 texts, for one sample),
// which readcheck sees as a short "readable" run and flags. A read that falls to under half of a reference count of 3+
// (or to zero from any text) is re-read up to three times with growing waits; the fullest read wins. A text that
// really vanishes is re-read and still reported gone.
const dropped = (n, ref) => ref > 0 && (n === 0 || (ref >= 3 && n < ref / 2));
async function reread(read, t, ref, first) {
  let best = first || await read(t);
  for (const wait of [250, 600, 1200]) {
    if (!dropped(best.length, ref)) break;
    await new Promise((ok) => setTimeout(ok, wait));
    const again = await read(t);
    if (again.length > best.length) best = again;
  }
  return best;
}

export async function sampleTexts(projDir, { step = 0.1 } = {}) {
  const chrome = findChrome();
  if (!chrome) throw new Error('no chrome-headless-shell under ~/.cache/hyperframes (run any hyperframes render once)');
  const html = fs.readFileSync(path.join(projDir, 'index.html'), 'utf8');
  const W = +html.match(/data-width="(\d+)"/)[1], H = +html.match(/data-height="(\d+)"/)[1];
  const dur = +html.match(/data-composition-id="main"[^>]*data-duration="([\d.]+)"/)[1];
  const srv = await serve(path.resolve(projDir));
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox', '--disable-gpu', '--mute-audio'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
    // 'load', not 'networkidle0': video plates keep media requests open (this server has no Range support), so the
    // network never idles on a plate-heavy film and the old 60 s goto timed out. Text boxes do not need the media.
    await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction(() => window.__player && typeof window.__player.renderSeek === 'function', { timeout: 180000 });
    await page.evaluate(() => document.fonts && document.fonts.ready);
    const samples = [];
    const read = (t) => page.evaluate(async (t) => {
        window.__player.renderSeek(t, { exact: true });
        if (window.__hfWaitForSeekCompletion) await window.__hfWaitForSeekCompletion();
        const out = [];
        const visible = (el) => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.5) return false; } return true; };
        // one entry per element that directly holds text; the id is its element id (or its parent's), so a changed string is a new piece
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const seen = new Set();
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const el = n.parentElement;
          if (!el || seen.has(el) || !n.textContent.trim() || ['SCRIPT', 'STYLE', 'TEMPLATE'].includes(el.tagName)) continue;
          seen.add(el);
          if (!visible(el)) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) continue;
          // words or letters split into spans (kinetic-rise, letter-burst) report as the block that holds them, so the piece is the line
          // (a span climbs to its nearest ancestor with an id, short of the camera wrapper and the scene root)
          let host = el;
          if (el.tagName === 'SPAN') { let q = el.parentElement; while (q && !q.id) q = q.parentElement; if (q && !/-cam$/.test(q.id) && q.id !== 'root' && q.tagName !== 'BODY' && !q.hasAttribute('data-composition-id')) host = q; }
          if (host !== el) { if (seen.has(host)) continue; seen.add(host); }
          // the box is the union of the text-holding elements, not the host (a block wrapper can be full-frame)
          const leaves = host === el ? [el] : [...host.querySelectorAll('*')].filter((e) => [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) && visible(e));
          const rs = leaves.map((e) => e.getBoundingClientRect()).filter((r) => r.width >= 1 && r.height >= 1);
          if (!rs.length) continue;
          const b = { left: Math.min(...rs.map((r) => r.left)), top: Math.min(...rs.map((r) => r.top)), right: Math.max(...rs.map((r) => r.right)), bottom: Math.max(...rs.map((r) => r.bottom)) };
          // a rolling counter marks its number span data-final="<landed value>": the piece is read as its final text, so
          // the roll is one piece (timed from first sight) instead of one piece per intermediate number
          let tx = host.textContent;
          if (host.querySelector('[data-final]')) { const cl = host.cloneNode(true); cl.querySelectorAll('[data-final]').forEach((e) => { e.textContent = e.dataset.final; }); tx = cl.textContent; }
          out.push({ id: host.id || (host.parentElement && host.parentElement.id) || host.tagName, text: tx.replace(/\s+/g, ' ').trim(), x0: b.left, y0: b.top, x1: b.right, y1: b.bottom });
        }
        return out;
      }, t);
    for (let i = 0; i * step <= dur - 1e-6; i++) {
      const t = +(i * step).toFixed(3);
      samples.push({ t, texts: await reread(read, t, samples.at(-1)?.texts.length || 0) });
    }
    // second pass: a sample far below BOTH neighbours is a dip, not a cut (a cut keeps the new count on the next sample)
    for (let i = 1; i < samples.length - 1; i++) {
      const n = Math.min(samples[i - 1].texts.length, samples[i + 1].texts.length);
      if (dropped(samples[i].texts.length, n)) samples[i].texts = await reread(read, samples[i].t, n, samples[i].texts);
    }
    return { W, H, dur, step, samples };
  } finally {
    // a close that fails (Windows: "process could not be terminated") must not throw away a finished sample set
    await browser.close().catch(() => { try { browser.process()?.kill('SIGKILL'); } catch {} });
    srv.close();
  }
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const [dir, , step] = process.argv.slice(2);
  sampleTexts(dir, { step: step ? +step : 0.1 }).then((r) => console.log(JSON.stringify(r)), (e) => { console.error(`texts: ${e.message}`); process.exit(2); });
}
