// Bundles src/ into:
//   dist/studio.html        -> the Claude Artifact page (CDN libraries + Google Fonts, no doctype: the Artifact tool wraps it)
//   desktop/app/index.html  -> the desktop app page (libraries and fonts vendored locally, full document, works offline)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const jsDir = path.join(root, 'src/js');
const js = '// ---- desktop/film/cinema.js ----\n' + rd('desktop/film/cinema.js') + '\n' + fs.readdirSync(jsDir).filter((f) => f.endsWith('.js')).sort().map((f) => `// ---- ${f} ----\n` + fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
const typeface = JSON.stringify(JSON.parse(fs.readFileSync(path.join(root, 'node_modules/three/examples/fonts/helvetiker_bold.typeface.json'), 'utf8')));
const unrealScript = JSON.stringify(rd('desktop/unreal/mf_unreal_render.py')).replace(/</g, '\\u003c');
const page = rd('src/index.html').replace('/*STYLE*/', () => rd('src/styles.css')).replace('/*SCRIPT*/', () => js.replace('/*TYPEFACE_JSON*/null', () => typeface.replace(/</g, '\\u003c')).replace("/*UNREAL_SCRIPT*/''", () => unrealScript));

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/studio.html'), page);

// ---- desktop: vendored libraries ----
const appDir = path.join(root, 'desktop/app');
const vend = path.join(appDir, 'vendor');
fs.rmSync(vend, { recursive: true, force: true });
const copy = (from, to) => fs.cpSync(path.join(root, 'node_modules', from), path.join(vend, to), { recursive: true });
copy('three/build/three.module.js', 'three/build/three.module.js');
copy('three/examples/jsm', 'three/examples/jsm');
copy('mp4-muxer/build/mp4-muxer.mjs', 'mp4-muxer.mjs');
copy('webm-muxer/build/webm-muxer.mjs', 'webm-muxer.mjs');
copy('gifenc/dist/gifenc.esm.js', 'gifenc.esm.js');
copy('fflate/esm/browser.js', 'fflate.js');

// ---- desktop/html: GSAP and plugins for HTML layers, from the gsap npm package ----
const htmlVend = path.join(root, 'desktop/html/vendor');
fs.mkdirSync(htmlVend, { recursive: true });
for (const f of ['gsap', 'CustomBounce', 'CustomEase', 'CustomWiggle', 'DrawSVGPlugin', 'EasePack', 'Flip', 'MorphSVGPlugin',
  'MotionPathPlugin', 'Physics2DPlugin', 'ScrambleTextPlugin', 'SplitText', 'TextPlugin']) {
  fs.copyFileSync(path.join(root, 'node_modules/gsap/dist', f + '.min.js'), path.join(htmlVend, f + '.min.js'));
}

// ---- desktop: vendored fonts (Latin subsets), cached by stylesheet URL ----
const fontUrl = page.match(/id="gfonts" href="([^"]+)"/)[1].replace(/&amp;/g, '&');
const fontDir = path.join(appDir, 'fonts');
const stamp = path.join(fontDir, '.source');
if (!fs.existsSync(stamp) || fs.readFileSync(stamp, 'utf8') !== fontUrl) {
  fs.rmSync(fontDir, { recursive: true, force: true });
  fs.mkdirSync(fontDir, { recursive: true });
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
  const css = await (await fetch(fontUrl, { headers: { 'User-Agent': UA } })).text();
  const blocks = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*\{[^}]*\})/g)].filter((m) => m[1] === 'latin' || m[1] === 'latin-ext');
  let out = '', n = 0;
  const done = new Map();
  for (const [, subset, face] of blocks) {
    const url = face.match(/url\((https:[^)]+)\)/)[1];
    if (!done.has(url)) {
      const file = `f${String(n++).padStart(3, '0')}-${subset}.woff2`;
      fs.writeFileSync(path.join(fontDir, file), Buffer.from(await (await fetch(url)).arrayBuffer()));
      done.set(url, file);
    }
    out += `/* ${subset} */\n` + face.replace(url, done.get(url)) + '\n';
  }
  fs.writeFileSync(path.join(fontDir, 'fonts.css'), out);
  fs.writeFileSync(stamp, fontUrl);
  console.log('vendored %d font files', done.size);
}

const desk = page
  .replace(/<link rel="preconnect"[^>]*>\n?/, '')
  .replace(/<link rel="stylesheet" id="gfonts"[^>]*>/, '<link rel="stylesheet" href="./fonts/fonts.css">')
  .replace('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js', './vendor/three/build/three.module.js')
  .replace('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/', './vendor/three/examples/jsm/')
  .replace('https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/build/mp4-muxer.mjs', './vendor/mp4-muxer.mjs')
  .replace('https://cdn.jsdelivr.net/npm/webm-muxer@5.1.3/build/webm-muxer.mjs', './vendor/webm-muxer.mjs')
  .replace('https://cdn.jsdelivr.net/npm/gifenc@1.0.3/dist/gifenc.esm.js', './vendor/gifenc.esm.js')
  .replace('https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js', './vendor/fflate.js');
if (/cdn\.jsdelivr|fonts\.googleapis/.test(desk)) throw new Error('desktop page still references the network');
const doc = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}[hidden]{display:none!important}</style></head><body>${desk}</body></html>`;
fs.writeFileSync(path.join(appDir, 'index.html'), doc);
fs.copyFileSync(path.join(root, 'desktop/film/assets/earth.jpg'), path.join(appDir, 'earth.jpg'));
// What decides how a frame looks. Saved film shots are kept while this stays the same, so a change to a button does not
// make every film render again.
const drawn = ['desktop/film/cinema.js', 'src/js/01-core.js', 'src/js/02-render.js', 'src/js/02b-sets.js', 'src/js/02c-lettering.js', 'src/js/02d-effects.js', 'src/js/03-export.js'].map(rd).join('\n') + fontUrl;
fs.writeFileSync(path.join(appDir, 'engine.txt'), crypto.createHash('sha1').update(drawn).digest('hex'));
console.log('built dist/studio.html (%d KB) and desktop/app/index.html', Math.round(page.length / 1024));
