// Motion Foundry sound: shared audio helpers (decode, WAV, peak, loudness). Needs ffmpeg on PATH; no npm packages.
// One peak definition everywhere: the centre of the loudest 20 ms window (non-overlapping windows, mono sum), which is
// what the engine kit's kit.json `peak_s` holds (real-sfx `analyse_sound`) and what the mixer anchors on.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

export const SR = 48000;
export const db = (x) => (x > 0 ? 20 * Math.log10(x) : -120);
export const lin = (d) => Math.pow(10, d / 20);
export const round = (x, n = 2) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10 ** n) / 10 ** n);

/* Runs a program and collects its output. Never uses a shell, so paths with spaces are safe. */
export function run(cmd, args, { input, maxBytes = 512 << 20, env, cwd, okCodes = [0] } = {}) {
  return new Promise((resolve, reject) => {
    let child;
    try { child = spawn(cmd, args, { windowsHide: true, env: env || process.env, cwd }); } catch (e) { return reject(e); }
    const out = []; const err = []; let size = 0;
    child.stdout.on('data', (d) => { size += d.length; if (size <= maxBytes) out.push(d); });
    child.stderr.on('data', (d) => err.push(d));
    child.on('error', (e) => reject(e.code === 'ENOENT' ? new Error(`"${cmd}" was not found on PATH`) : e));
    child.on('close', (code) => {
      const stderr = Buffer.concat(err).toString('utf8');
      if (!okCodes.includes(code)) return reject(new Error(`${path.basename(cmd)} exited ${code}: ${stderr.trim().split('\n').slice(-4).join(' | ').slice(-700)}`));
      resolve({ stdout: Buffer.concat(out), stderr });
    });
    if (input) child.stdin.end(input); else child.stdin.end();
  });
}

/* Decodes any audio file to 48 kHz stereo float. Returns { L, R, n }. With stats: true the same ffmpeg pass also
   runs the EBU R128 meter, so one process gives samples, integrated loudness, range and true peak. */
export async function decode(file, { stats = false } = {}) {
  if (!fs.existsSync(file)) throw new Error(`no such audio file: ${file}`);
  // Native channel count is kept (a WAV header on the pipe says what it is): asking ffmpeg for stereo would mix a mono
  // file down by 3 dB per side. A mono sound is put on both sides at full level here, as the mixer plays it.
  const args = ['-nostdin', '-hide_banner', '-nostats', '-v', stats ? 'info' : 'error', '-i', file, '-vn', '-map', '0:a:0'];
  if (stats) args.push('-af', `aresample=${SR},ebur128=peak=true:dualmono=true`);
  args.push('-ar', String(SR), '-c:a', 'pcm_f32le', '-bitexact', '-f', 'wav', '-');
  const { stdout, stderr } = await run('ffmpeg', args);
  let p = 12; let ch = 0; let data = -1;
  while (p + 8 <= stdout.length) {
    const id = stdout.toString('latin1', p, p + 4); const size = stdout.readUInt32LE(p + 4);
    if (id === 'fmt ') ch = stdout.readUInt16LE(p + 10);
    if (id === 'data') { data = p + 8; break; }
    p += 8 + size + (size & 1);
  }
  if (!ch || data < 0) throw new Error(`could not decode ${file}`);
  const n = Math.floor((stdout.length - data) / (4 * ch));
  const L = new Float32Array(n); const R = new Float32Array(n);
  for (let i = 0; i < n; i++) { L[i] = stdout.readFloatLE(data + 4 * ch * i); R[i] = ch > 1 ? stdout.readFloatLE(data + 4 * (ch * i + 1)) : L[i]; }
  return { L, R, n, ...(stats ? { r128: parseR128(stderr) } : {}) };
}

function parseR128(stderr) {
  const s = stderr.slice(stderr.lastIndexOf('Summary:'));
  const num = (re) => { const m = re.exec(s); return m ? parseFloat(m[1]) : null; };
  return { I: num(/I:\s*(-?[\d.]+) LUFS/), LRA: num(/LRA:\s*(-?[\d.]+) LU/), TP: num(/Peak:\s*(-?[\d.]+|-inf) dBFS/) };
}

/* EBU R128 on a file: { I (LUFS), LRA (LU), TP (dBTP) }. I is null when the meter cannot read it (under ~0.4 s). */
export async function r128(file) {
  const { stderr } = await run('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', '-i', file, '-vn', '-af', `aresample=${SR},ebur128=peak=true:dualmono=true`, '-f', 'null', '-']);
  const m = parseR128(stderr);
  if (m.I != null && m.I <= -69.9) m.I = null;
  return m;
}

/* Peak facts of a decoded sound. peak_s = centre of the loudest 20 ms window (see the header). */
export function analyse({ L, R, n }) {
  const win = SR / 50;
  let best = -1; let bestI = 0; let pk = 0; let sq = 0;
  for (let i = 0; i + win <= n; i += win) {
    let e = 0;
    for (let j = i; j < i + win; j++) { const m = 0.5 * (L[j] + R[j]); e += m * m; }
    if (e > best) { best = e; bestI = i; }
  }
  for (let i = 0; i < n; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (a > pk) pk = a; sq += 0.5 * (L[i] * L[i] + R[i] * R[i]); }
  return {
    duration_s: round(n / SR, 3),
    peak_s: round(n < win ? n / SR / 2 : bestI / SR + 0.01, 3),
    peak_dbfs: round(db(pk), 1),
    rms_dbfs: round(db(Math.sqrt(sq / Math.max(1, n))), 1),
  };
}

/* One call that measures a file for the catalogue. LUFS is null for clips the R128 meter cannot gate (short ones). */
export async function measureFile(file) {
  const d = await decode(file, { stats: true });
  const a = analyse(d);
  const I = d.r128.I != null && d.r128.I > -69.9 && a.duration_s >= 0.4 ? d.r128.I : null;
  return { ...a, lufs: I, true_peak_dbtp: d.r128.TP };
}

/* RMS level (dBFS, both channels) of samples a..b. */
export function rmsDb({ L, R }, a, b) {
  let s = 0; const n = Math.max(1, b - a);
  for (let i = a; i < b; i++) s += L[i] * L[i] + R[i] * R[i];
  return db(Math.sqrt(s / (2 * n)));
}

/* 24-bit PCM stereo WAV. */
export function writeWav(file, { L, R, n }) {
  const data = n * 6; const buf = Buffer.alloc(44 + data);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + data, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 6, 28); buf.writeUInt16LE(6, 32); buf.writeUInt16LE(24, 34); buf.write('data', 36); buf.writeUInt32LE(data, 40);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (const c of [L[i], R[i]]) {
      const v = Math.max(-8388608, Math.min(8388607, Math.round(c * 8388607)));
      buf.writeIntLE(v, o, 3); o += 3;
    }
  }
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, buf);
}

/* Butterworth 2nd-order section. kind: 'lp' | 'hp'. */
function biquad(kind, f) {
  const w = 2 * Math.PI * f / SR; const c = Math.cos(w); const alpha = Math.sin(w) / Math.SQRT2;
  const a0 = 1 + alpha;
  const b = kind === 'lp' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : [(1 + c) / 2, -(1 + c), (1 + c) / 2];
  return { b0: b[0] / a0, b1: b[1] / a0, b2: b[2] / a0, a1: (-2 * c) / a0, a2: (1 - alpha) / a0 };
}
function filt1(x, q, reverse) {
  const n = x.length; const y = new Float32Array(n);
  let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
  for (let k = 0; k < n; k++) {
    const i = reverse ? n - 1 - k : k;
    const v = q.b0 * x[i] + q.b1 * x1 + q.b2 * x2 - q.a1 * y1 - q.a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
/* Zero-phase band-pass lo..hi (each edge a 2nd-order Butterworth run forward and backward). */
export function bandpass(x, lo, hi) {
  let y = x;
  if (lo > 0) { const q = biquad('hp', lo); y = filt1(filt1(y, q, false), q, true); }
  if (hi > 0 && hi < SR / 2) { const q = biquad('lp', hi); y = filt1(filt1(y, q, false), q, true); }
  return y;
}

/* Sliding max / mean over a centred window of w samples. */
export function slideMax(x, w) {
  const n = x.length; const y = new Float32Array(n); const h = Math.floor(w / 2); const dq = new Int32Array(n); let a = 0; let b = 0;
  for (let i = 0; i < n + h; i++) {
    if (i < n) { while (b > a && x[dq[b - 1]] <= x[i]) b--; dq[b++] = i; }
    const c = i - h;
    if (c >= 0) { while (dq[a] < c - h) a++; y[c] = x[dq[a]]; }
  }
  return y;
}
export function slideMean(x, w) {
  const n = x.length; const y = new Float32Array(n); const h = Math.floor(w / 2); let s = 0; let cnt = 0;
  for (let i = 0; i < n + h; i++) {
    if (i < n) { s += x[i]; cnt++; }
    const out = i - 2 * h - 1;
    if (out >= 0 && out < n) { s -= x[out]; cnt--; }
    const c = i - h;
    if (c >= 0) y[c] = s / Math.max(1, cnt);
  }
  return y;
}
