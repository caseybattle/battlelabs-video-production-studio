// Checks for frames written by desktop/htmlcap.js. No dependencies.
//   node check-frames.mjs marker <dir>         every frame of marker.html shows its own frame number + alpha targets
//   node check-frames.mjs same <dirA> <dirB>   frames with the same name are byte-identical
//   node check-frames.mjs alpha <file.png> [more.png]   alpha statistics, corner pixels, fringe check
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

export function readPng(file) {
  const b = fs.readFileSync(file);
  let p = 8, w = 0, h = 0, depth = 0, ctype = 0; const idat = [];
  while (p < b.length) {
    const len = b.readUInt32BE(p), type = b.toString('latin1', p + 4, p + 8), data = b.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; ctype = data[9]; }
    if (type === 'IDAT') idat.push(data);
    p += 12 + len;
  }
  if (depth !== 8 || (ctype !== 6 && ctype !== 2)) throw new Error(`${file}: unsupported PNG (depth ${depth}, colour type ${ctype})`);
  const bpp = ctype === 6 ? 4 : 3, stride = w * bpp, raw = zlib.inflateSync(Buffer.concat(idat)), px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[dst + x - bpp] : 0, u = y ? px[dst + x - stride] : 0, c = x >= bpp && y ? px[dst + x - stride - bpp] : 0;
      let v = raw[src + x];
      if (ft === 1) v += a; else if (ft === 2) v += u; else if (ft === 3) v += (a + u) >> 1;
      else if (ft === 4) { const pp = a + u - c, pa = Math.abs(pp - a), pb = Math.abs(pp - u), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      px[dst + x] = v & 255;
    }
  }
  return { w, h, hasAlpha: ctype === 6, at: (x, y) => { const i = y * stride + x * bpp; return [px[i], px[i + 1], px[i + 2], bpp === 4 ? px[i + 3] : 255]; } };
}
const frames = (dir) => fs.readdirSync(dir).filter((n) => /^f_\d{5}\.png$/.test(n)).sort();
const sha = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

const [mode, ...rest] = process.argv.slice(2);
let bad = 0;
if (mode === 'marker') {
  const dir = rest[0], list = frames(dir);
  for (const n of list) {
    const want = +n.slice(2, 7), img = readPng(path.join(dir, n));
    let got = 0, cellsOk = true;
    for (let i = 0; i < 12; i++) {
      const [r, g, bl, a] = img.at(i * 40 + 20, 20);
      if (a !== 255 || (r !== 0 && r !== 255) || r !== g || g !== bl) cellsOk = false;
      if (r === 0) got |= 1 << i;
    }
    const A = img.at(200, 300), B = img.at(500, 300), empty = [img.at(900, 1000), img.at(img.w - 1, img.h - 1), img.at(700, 60), img.at(0, img.h - 1)];
    const problems = [];
    if (!img.hasAlpha) problems.push('no alpha channel');
    if (!cellsOk) problems.push('marker cells are not clean black/white');
    if (got !== want) problems.push(`shows frame ${got}`);
    if (!near(A, [255, 0, 0, 128], 2)) problems.push(`50% red box reads ${A}`);
    if (!near(B, [0, 128, 255, 64], 2)) problems.push(`25% blue box reads ${B}`);
    if (empty.some((e) => e[3] !== 0)) problems.push(`empty area is not alpha 0: ${JSON.stringify(empty)}`);
    // Fringe check on the coral "Alpha" text (#e8553d): anti-aliased edge pixels must be partly transparent and keep
    // the text colour (a black or white fringe would show as a large RGB deviation). Below alpha 32 the 8-bit
    // un-premultiply cannot be exact, so those pixels are not judged.
    let edge = 0, worst = 0;
    for (let y = 480; y < 700; y++) for (let x = 90; x < 700; x++) {
      const [r, g, bl, a] = img.at(x, y);
      if (a >= 32 && a < 255) { edge++; worst = Math.max(worst, Math.abs(r - 232), Math.abs(g - 85), Math.abs(bl - 61)); }
    }
    if (edge < 500) problems.push(`text has only ${edge} partial-alpha edge pixels`);
    if (worst > 8) problems.push(`text edge colour is off by up to ${worst} (fringe)`);
    if (problems.length) { bad++; console.log(`${n}: ${problems.join('; ')}`); }
  }
  console.log(JSON.stringify({ check: 'marker', dir, frames: list.length, bad }));
} else if (mode === 'same') {
  const [a, b] = rest, la = frames(a), lb = new Set(frames(b));
  let compared = 0;
  for (const n of la) { if (!lb.has(n)) continue; compared++; if (sha(path.join(a, n)) !== sha(path.join(b, n))) { bad++; console.log(`${n}: differs`); } }
  if (!compared) bad++;
  console.log(JSON.stringify({ check: 'same', a, b, compared, different: bad }));
} else if (mode === 'alpha') {
  for (const file of rest) {
    const img = readPng(file);
    let zero = 0, full = 0, part = 0, zeroWithColour = 0, minA = 255;
    const partial = [];
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      const [r, g, b, a] = img.at(x, y);
      if (a === 0) { zero++; if (r | g | b) zeroWithColour++; } else if (a === 255) full++; else { part++; if (partial.length < 400000) partial.push([r, g, b, a, x, y]); }
      if (a < minA) minA = a;
    }
    console.log(JSON.stringify({ file: path.basename(file), w: img.w, h: img.h, hasAlpha: img.hasAlpha, alpha0: zero, alphaPartial: part, alpha255: full, alpha0WithColour: zeroWithColour, corners: [img.at(0, 0), img.at(img.w - 1, 0), img.at(0, img.h - 1), img.at(img.w - 1, img.h - 1)], sha1: sha(file).slice(0, 12) }));
    if (!img.hasAlpha || !zero || !part) bad++;
  }
} else { console.log('usage: check-frames.mjs marker <dir> | same <dirA> <dirB> | alpha <png...>'); bad = 1; }
process.exitCode = bad ? 1 : 0;
