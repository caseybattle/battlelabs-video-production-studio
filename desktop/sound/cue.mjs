// Motion Foundry sound: the cue mixer.
//   mix(cuesFile, outBase)  -> <base>.wav (mix) + <base>_vo.wav, <base>_sfx.wav, <base>_bed.wav (stems that sum to the
//                              mix) + <base>_report.json (where every sound landed, loudness, level per window)
// What it does, in order:
//   1. every sound's MEASURED peak (loudest 20 ms window, as in the catalogue) is put on its cue time;
//   2. bed and effects duck under the voice, hard between the band edges (where speech lives) and gently outside;
//   3. the sum is gained to the target LUFS and held under the true-peak ceiling by a look-ahead limiter; the same
//      gain curve is applied to every stem, so the stems add up to the mix exactly.
// The approach follows the engine README ("peak lands on the cue", music/effects ducked under the VO, -14 LUFS, -1 dBTP)
// and the proof shot's build_sound.py (band-limited duck). It is written fresh for this app; no code was copied.
//
// Cue sheet (JSON; paths are relative to the sheet):
//   { "duration_s": 6, "target": { "lufs": -14, "true_peak_dbtp": -1 },
//     "voice": { "file": "vo.wav", "at": 0, "gain_db": 0 },
//     "duck":  { "band_hz": [220, 5600], "ahead_s": 0.06, "hold_s": 0.09 },
//     "edges": { "fade_in_ms": 15, "fade_out_from_s": 5.45, "silent_by_s": 5.95 },
//     "report_windows": [[3.4, 4.3]],
//     "cues": [ { "sound": "hit-deep", "at": 4.4, "level_db": -4, "duck_db": [-30, 0], "stem": "sfx" }, ... ] }
// A cue: sound (catalogue id) or file; at (seconds, or a list); level_db (peak after the sound is peak-normalised; a
// list pairs with at); anchor "peak" (default) | "start"; trim { before_peak_s, after_peak_s }; fade_in_ms,
// fade_out_ms; duck_db [in-band, out-of-band] (default [-30, -1.5]); stem "sfx" (default) | "bed"; group (a name: its
// level is reported on its own in every report window); loop (fill to the
// end); slices { count, from_s, to_s, min_gap_s, pre_ms, len_ms, fade_out_ms, order } cuts single hits out of a
// recording (the loudest ones, apart by min_gap_s) and puts one on each time in `at`. Nothing is ever time-stretched.
import fs from 'node:fs';
import path from 'node:path';
import { SR, db, lin, round, decode, analyse, r128, rmsDb, writeWav, bandpass, slideMax, slideMean } from './dsp.mjs';
import { resolve as resolveSound } from './kit.mjs';

const buf = (n) => ({ L: new Float32Array(n), R: new Float32Array(n), n });
const sub = (s, a, b) => ({ L: s.L.slice(a, b), R: s.R.slice(a, b), n: b - a });
const samplePeak = (s) => { let p = 0; for (let i = 0; i < s.n; i++) { const a = Math.max(Math.abs(s.L[i]), Math.abs(s.R[i])); if (a > p) p = a; } return p; };
const peakIndex = (s) => { let p = 0; let k = 0; for (let i = 0; i < s.n; i++) { const a = Math.max(Math.abs(s.L[i]), Math.abs(s.R[i])); if (a > p) { p = a; k = i; } } return k; };

function scale(s, g) { for (let i = 0; i < s.n; i++) { s.L[i] *= g; s.R[i] *= g; } return s; }
function fade(s, inMs = 0, outMs = 0) {
  const a = Math.min(s.n, Math.round(inMs * SR / 1000)); const b = Math.min(s.n, Math.round(outMs * SR / 1000));
  for (let i = 0; i < a; i++) { const w = 0.5 - 0.5 * Math.cos(Math.PI * i / a); s.L[i] *= w; s.R[i] *= w; }
  for (let i = 0; i < b; i++) { const w = 0.5 - 0.5 * Math.cos(Math.PI * i / b); s.L[s.n - 1 - i] *= w; s.R[s.n - 1 - i] *= w; }
  return s;
}
function addAt(dst, s, start) {
  for (let i = Math.max(0, -start); i < s.n; i++) { const j = start + i; if (j >= dst.n) break; dst.L[j] += s.L[i]; dst.R[j] += s.R[i]; }
}

/* Single hits out of a recording: the loudest moments (1 ms envelope), at least min_gap_s apart, in time order. */
function cutSlices(s, o) {
  const a0 = Math.round((o.from_s || 0) * SR); const a1 = Math.min(s.n, o.to_s ? Math.round(o.to_s * SR) : s.n);
  const env = new Float32Array(a1 - a0);
  for (let i = a0; i < a1; i++) env[i - a0] = Math.max(Math.abs(s.L[i]), Math.abs(s.R[i]));
  const e = slideMean(env, Math.round(0.001 * SR));
  let top = 0; for (const v of e) if (v > top) top = v;
  const idx = Array.from(e.keys()).filter((i) => e[i] >= 0.12 * top).sort((x, y) => e[y] - e[x]);
  const gap = Math.round((o.min_gap_s ?? 0.06) * SR); const picks = [];
  for (const i of idx) { if (picks.length >= o.count) break; if (picks.every((j) => Math.abs(i - j) > gap)) picks.push(i); }
  if (picks.length < o.count) throw new Error(`only ${picks.length} separate hits found, ${o.count} asked for`);
  const pre = Math.round((o.pre_ms ?? 3) * SR / 1000); const len = Math.round((o.len_ms ?? 60) * SR / 1000);
  return picks.sort((x, y) => x - y).map((i) => {
    const st = Math.max(0, a0 + i - pre);
    const piece = fade(sub(s, st, Math.min(s.n, st + pre + len)), 0.5, o.fade_out_ms ?? 20);
    return { piece, anchor: a0 + i - st, source_s: round((a0 + i) / SR, 3), level: e[i] };
  });
}

export async function mix(cuesFile, outBase) {
  const sheetPath = path.resolve(cuesFile);
  const sheet = JSON.parse(fs.readFileSync(sheetPath, 'utf8'));
  const dir = path.dirname(sheetPath);
  if (!outBase) throw new Error('mix needs --out <base>');
  const base = path.resolve(String(outBase).replace(/\.wav$/i, ''));
  const N = Math.round((sheet.duration_s || 0) * SR);
  if (!(N > 0)) throw new Error('the cue sheet needs duration_s');
  const target = { lufs: -14, true_peak_dbtp: -1, ...(sheet.target || {}) };
  const outs = { mix: `${base}.wav`, vo: `${base}_vo.wav`, sfx: `${base}_sfx.wav`, bed: `${base}_bed.wav`, report: `${base}_report.json` };
  const inputs = new Set();
  const input = (f) => { const p = path.resolve(dir, f); inputs.add(p.toLowerCase()); return p; };

  // ---- voice and the duck curve it drives ----
  const stems = { vo: buf(N), sfx: buf(N), bed: buf(N) };
  let duck = new Float32Array(N);
  if (sheet.voice && sheet.voice.file) {
    const v = scale(await decode(input(sheet.voice.file)), lin(sheet.voice.gain_db || 0));
    addAt(stems.vo, v, Math.round((sheet.voice.at || 0) * SR));
    const d = { band_hz: [220, 5600], ahead_s: 0.06, hold_s: 0.09, floor_db: 36, ...(sheet.duck || {}) };
    // 10 ms RMS envelope with a fast follower, so short pauses between words open up again
    const sq = new Float32Array(N);
    for (let i = 0; i < N; i++) { const m = 0.5 * (stems.vo.L[i] + stems.vo.R[i]); sq[i] = m * m; }
    const e = slideMean(sq, Math.round(0.01 * SR));
    const act = new Float32Array(N); const ka = Math.exp(-1 / (0.004 * SR)); const kr = Math.exp(-1 / (0.012 * SR));
    let y = 0; let top = 0; const env = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = Math.sqrt(e[i] + 1e-12); const c = x > y ? ka : kr; y = c * y + (1 - c) * x; env[i] = y; if (y > top) top = y; }
    for (let i = 0; i < N; i++) act[i] = Math.min(1, Math.max(0, (db(env[i]) - (db(top) - d.floor_db)) / 6));
    // stay down hold_s after a word and start ahead_s before one
    const held = slideMax(act, Math.round((d.hold_s + d.ahead_s) * SR));
    const sh = Math.round((d.hold_s - d.ahead_s) / 2 * SR);
    const moved = new Float32Array(N);
    for (let i = 0; i < N; i++) moved[i] = held[Math.min(N - 1, Math.max(0, i - sh))];
    duck = slideMean(slideMean(moved, Math.round(0.05 * SR)), Math.round(0.03 * SR));
    sheet._duck = d;
  }
  const band = (sheet._duck || { band_hz: [220, 5600] }).band_hz;

  // ---- place every cue; sounds that share a duck depth share a bus ----
  const buses = new Map(); const placed = [];
  const busFor = (stem, dd, group = '') => { const k = `${stem}|${dd[0]}|${dd[1]}|${group}`; if (!buses.has(k)) buses.set(k, { stem, dd, group, s: buf(N) }); return buses.get(k).s; };
  for (const c of sheet.cues || []) {
    const stem = c.stem === 'bed' ? 'bed' : 'sfx';
    const dd = c.duck_db || (stem === 'bed' ? [-10, -3] : [-30, -1.5]);
    const bus = busFor(stem, dd, c.group);
    let file; let id = c.sound || c.file;
    if (c.sound) file = (await resolveSound(c.sound)).file; else if (c.file) file = input(c.file); else throw new Error('a cue needs "sound" or "file"');
    inputs.add(path.resolve(file).toLowerCase());
    let src = await decode(file);
    const times = Array.isArray(c.at) ? c.at : [c.at ?? 0];
    const levelOf = (i) => (Array.isArray(c.level_db) ? c.level_db[i % c.level_db.length] : c.level_db ?? -12);

    if (c.slices) {
      const pieces = cutSlices(src, { count: times.length, ...c.slices });
      times.forEach((t, i) => {
        const k = c.slices.order ? c.slices.order[i % c.slices.order.length] % pieces.length : i % pieces.length;
        const p = pieces[k]; const piece = { L: p.piece.L.slice(), R: p.piece.R.slice(), n: p.piece.n };
        scale(piece, lin(levelOf(i)) / (samplePeak(piece) || 1));
        const start = Math.round(t * SR) - p.anchor;
        addAt(bus, piece, start);
        placed.push({ sound: id, at: t, stem, group: c.group, starts_s: round(start / SR, 3), anchor: 'slice hit', slice: k, slice_peak_in_source_dbfs: round(db(p.level), 1), level_db: levelOf(i), duck_db: dd, slice_from_source_s: p.source_s, length_s: round(piece.n / SR, 3), note: c.note });
      });
      continue;
    }

    if (c.trim) {
      const k = peakIndex(src);
      const a = c.trim.before_peak_s != null ? Math.max(0, k - Math.round(c.trim.before_peak_s * SR)) : 0;
      const b = c.trim.after_peak_s != null ? Math.min(src.n, k + Math.round(c.trim.after_peak_s * SR)) : src.n;
      src = sub(src, a, b);
    }
    if (c.fade_in_ms || c.fade_out_ms) fade(src, c.fade_in_ms || 0, c.fade_out_ms || 0);
    scale(src, lin(levelOf(0)) / (samplePeak(src) || 1));
    const m = analyse(src);
    times.forEach((t, i) => {
      const s = i === 0 ? src : scale({ L: src.L.slice(), R: src.R.slice(), n: src.n }, lin(levelOf(i) - levelOf(0)));
      if (c.loop) {
        for (let st = Math.round(t * SR); st < N; st += s.n) addAt(bus, s, st);
        placed.push({ sound: id, at: t, stem, starts_s: t, anchor: 'start (loop to the end)', level_db: levelOf(i), duck_db: dd, note: c.note });
        return;
      }
      const start = Math.round(t * SR) - (c.anchor === 'start' ? 0 : Math.round(m.peak_s * SR));
      if (start < 0) throw new Error(`cue ${id}@${t}: the sound would start before 0 s (its peak is ${m.peak_s} s in)`);
      addAt(bus, s, start);
      placed.push({ sound: id, at: t, stem, starts_s: round(start / SR, 3), anchor: c.anchor === 'start' ? 'start' : 'peak', peak_in_sound_s: m.peak_s, level_db: levelOf(i), duck_db: dd, length_s: m.duration_s, note: c.note });
    });
  }

  // ---- duck each bus under the voice: in-band by dd[0] dB, out-of-band by dd[1] dB ----
  const groups = {};                                            // cues that carry "group": kept apart for the report only
  for (const { stem, dd, group, s } of buses.values()) {
    if (group && !groups[group]) groups[group] = buf(N);
    for (const ch of ['L', 'R']) {
      const mid = bandpass(s[ch], band[0], band[1]); const out = stems[stem][ch];
      for (let i = 0; i < N; i++) {
        const v = mid[i] * lin(dd[0] * duck[i]) + (s[ch][i] - mid[i]) * lin(dd[1] * duck[i]);
        out[i] += v; if (group) groups[group][ch][i] += v;
      }
    }
  }

  // ---- head and tail ----
  const ed = { fade_in_ms: 15, ...(sheet.edges || {}) };
  const edge = new Float32Array(N).fill(1);
  const fi = Math.round(ed.fade_in_ms * SR / 1000);
  for (let i = 0; i < fi && i < N; i++) edge[i] = (i / fi) ** 2;
  if (ed.fade_out_from_s != null) {
    const f0 = Math.round(ed.fade_out_from_s * SR); const f1 = Math.min(N, Math.round((ed.silent_by_s ?? sheet.duration_s) * SR));
    for (let i = f0; i < f1; i++) edge[i] = (0.5 + 0.5 * Math.cos(Math.PI * (i - f0) / (f1 - f0))) ** 1.5;
    for (let i = f1; i < N; i++) edge[i] = 0;
  }
  for (const s of [...Object.values(stems), ...Object.values(groups)]) for (let i = 0; i < N; i++) { s.L[i] *= edge[i]; s.R[i] *= edge[i]; }

  // ---- master: gain to the target loudness, limiter under the ceiling, measured with ffmpeg's R128 meter ----
  for (const f of Object.values(outs)) if (inputs.has(path.resolve(f).toLowerCase())) throw new Error(`refusing to write over an input: ${f}`);
  const sum = buf(N);
  for (const s of Object.values(stems)) for (let i = 0; i < N; i++) { sum.L[i] += s.L[i]; sum.R[i] += s.R[i]; }
  let gain = 1; let ceil = target.true_peak_dbtp - 0.5; let g = null; let meter = null; const passes = [];
  for (let it = 0; it < 8; it++) {
    g = limiterGain(sum, gain, lin(ceil));
    const out = buf(N);
    for (let i = 0; i < N; i++) { out.L[i] = sum.L[i] * gain * g[i]; out.R[i] = sum.R[i] * gain * g[i]; }
    writeWav(outs.mix, out);
    meter = await r128(outs.mix);
    let gr = 0; for (let i = 0; i < N; i++) if (g[i] < 1) gr = Math.max(gr, -db(g[i]));
    passes.push({ gain_db: round(db(gain)), limiter_ceiling_db: round(ceil), limiter_max_gr_db: round(gr), I: meter.I, TP: meter.TP });
    if (meter.I == null) break;
    if (meter.TP > target.true_peak_dbtp) { ceil -= Math.max(0.1, meter.TP - target.true_peak_dbtp + 0.05); continue; }
    if (Math.abs(meter.I - target.lufs) <= 0.1) break;
    gain *= lin(target.lufs - meter.I);
  }
  const final = {};
  for (const [k, s] of Object.entries(stems)) {
    final[k] = buf(N);
    for (let i = 0; i < N; i++) { final[k].L[i] = s.L[i] * gain * g[i]; final[k].R[i] = s.R[i] * gain * g[i]; }
    writeWav(outs[k], final[k]);
  }
  const mixed = buf(N);
  for (const s of Object.values(final)) for (let i = 0; i < N; i++) { mixed.L[i] += s.L[i]; mixed.R[i] += s.R[i]; }
  writeWav(outs.mix, mixed);

  // ---- report ----
  const loud = {};
  for (const k of ['mix', 'vo', 'sfx', 'bed']) loud[k] = await r128(outs[k]);
  const warnings = [];
  if (loud.mix.TP != null && loud.mix.TP > target.true_peak_dbtp + 0.05) warnings.push(`true peak ${loud.mix.TP} dBTP is over the ${target.true_peak_dbtp} dBTP ceiling`);
  if (loud.mix.I == null) warnings.push('the mix is too short or too quiet for the loudness meter; no loudness target was applied');
  else if (Math.abs(loud.mix.I - target.lufs) > 0.5) warnings.push(`loudness ${loud.mix.I} LUFS missed the ${target.lufs} LUFS target (a sparse mix under a peak ceiling cannot always reach it)`);
  for (const s of Object.values(groups)) for (let i = 0; i < N; i++) { s.L[i] *= gain * g[i]; s.R[i] *= gain * g[i]; }
  const all = { mix: mixed, ...final, ...Object.fromEntries(Object.entries(groups).map(([k, v]) => [`group:${k}`, v])) };
  const bands = { below_band: [0, band[0]], in_band: band, above_band: [band[1], 0] };
  const windows = (sheet.report_windows || []).map(([a, b]) => {
    const i0 = Math.round(a * SR); const i1 = Math.min(N, Math.round(b * SR)); const row = { from_s: a, to_s: b, rms_dbfs: {}, by_band_rms_dbfs: {} };
    for (const [k, s] of Object.entries(all)) {
      row.rms_dbfs[k] = round(rmsDb(s, i0, i1), 1);
      if (k === 'mix') continue;
      row.by_band_rms_dbfs[k] = {};
      for (const [bn, [lo, hi]] of Object.entries(bands)) {
        const f = { L: bandpass(s.L, lo, hi), R: bandpass(s.R, lo, hi) };
        row.by_band_rms_dbfs[k][bn] = round(rmsDb(f, i0, i1), 1);
      }
    }
    return row;
  });
  const report = {
    sheet: sheetPath, outputs: outs, sample_rate: SR, samples: N, duration_s: N / SR,
    target, loudness: loud, warnings, master_gain_db: round(db(gain)), master_passes: passes,
    duck: sheet._duck || null, band_hz: band, windows, cues: placed,
    heard_by_nobody: 'These are measurements. Nobody has listened to this mix.',
  };
  fs.writeFileSync(outs.report, JSON.stringify(report, null, 2) + '\n');
  return report;
}

/* Look-ahead limiter gain curve for sum * gain under `ceil` (linear). 6 ms look-ahead, 80 ms release. */
function limiterGain(s, gain, ceil) {
  const n = s.n; const need = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = Math.max(Math.abs(s.L[i]), Math.abs(s.R[i])) * gain; need[i] = p > ceil ? ceil / p : 1; }
  const L = Math.round(0.006 * SR);
  const neg = new Float32Array(n); for (let i = 0; i < n; i++) neg[i] = -need[i];
  const mn = slideMax(neg, 2 * L + 1); for (let i = 0; i < n; i++) mn[i] = -mn[i];
  const rel = Math.exp(-1 / (0.08 * SR)); const held = new Float32Array(n); let y = 1;
  for (let i = 0; i < n; i++) { y = mn[i] < y ? mn[i] : rel * y + (1 - rel) * mn[i]; held[i] = y; }
  const sm = slideMean(held, L);
  for (let i = 0; i < n; i++) sm[i] = Math.min(sm[i], mn[i]);
  return sm;
}

/* RMS level of a file inside time windows, for comparing two mixes with the same ruler. */
export async function levels(file, windows) {
  const s = await decode(file);
  return windows.map(([a, b]) => ({ from_s: a, to_s: b, rms_dbfs: round(rmsDb(s, Math.round(a * SR), Math.min(s.n, Math.round(b * SR))), 1) }));
}
