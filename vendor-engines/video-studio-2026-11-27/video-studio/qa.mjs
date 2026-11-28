// QA runner (blueprint section 11): node qa.mjs <spec.yaml> [--look <id>] [--video <file>]
// Reads the spec and what build.mjs wrote to <spec dir>/out/<look>/ (final.mp4, else preview.mp4; project/;
// timeline.json; audio-<stage>/), runs the checks the spec's qa: list names, and writes REVIEW.md beside them:
// one note per line, graded P0 / P1 / P2, as  t=0:07.0 · where · problem → change.
// A check that cannot run says "skipped: reason"; a pass always carries its evidence. Exit 1 when any P0 exists.
// --video tests another export (e.g. a deliberately broken copy) against the same spec; --from reads the build outputs
// from another out/<look> folder (a variant spec checked against an existing build). REVIEW.md always lands beside the spec.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { loadLibrary, validate, soundCues, lock, safeZoneName } from './build.mjs';
import { loadLedger, resolveAsset } from './assets.mjs';
import { sampleTexts } from './qa/texts.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const HF = path.join(ROOT, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');
const AUDIO_PY = path.join(ROOT, 'qa', 'audio.py');

// ---------- measured benchmark (blueprint section 10; Benchmark Videos (private)/SUMMARY.md, "Detection-reliable only", n=8) ----------
const BENCH = { asl: [2.099, 2.9025, 7.112], cuts10: [1.35, 3.366, 4.688], sdRatio: [0.7, 1.5],
  caveat: 'benchmark = 8 detection-reliable award films of 37-178 s (none a short app ad); a guide, not a gate' };

// ---------- small helpers ----------
const fmtT = (t) => t == null ? 't=—' : `t=${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: opts.binary ? 'buffer' : 'utf8', cwd: ROOT, maxBuffer: 1 << 30, ...opts });
const py = (args) => { const r = run('python', [AUDIO_PY, ...args]); if (r.status !== 0) throw new Error(`qa/audio.py ${args[0]}: ${(r.stderr || '').trim().split('\n').pop()}`); return JSON.parse(r.stdout); };
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
// ponytail: apostrophes dropped ("clock's" stays one word) and 0-12 spelled out, so whisper's "1" matches a caption's "One";
// larger numbers stay digits (qa/audio.py's norm_en covers 0-999 for the asr check).
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const norm = (s) => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\b(\d+)\b/g, (d) => NUM[d] ?? d).replace(/\s+/g, ' ').trim();
// audio.vo.asr_spellings { heard: script }: names and words whisper reliably mis-hears in this VO ("Buckmi" for "Buck Me").
// A noted spelling clears that ASR replace and counts the heard word as captioned when the caption shows the script word.
const spellings = (spec) => Object.fromEntries(Object.entries(spec.audio?.vo?.asr_spellings || {}).map(([h, w]) => [norm(h), norm(w)]));
const once = (f) => { let v, done = false; return async () => { if (!done) { v = await f(); done = true; } return v; }; };

class Skip extends Error {}
const skip = (why) => { throw new Skip(why); };

// ---------- context: everything a check may need, loaded lazily ----------
function makeCtx(spec, specPath, lib, ledger, outDir, srcDir, videoOverride) {
  const final = path.join(srcDir, 'final.mp4'), preview = path.join(srcDir, 'preview.mp4');
  const video = videoOverride || (fs.existsSync(final) ? final : fs.existsSync(preview) ? preview : null);
  const stage = videoOverride ? 'override' : video === final ? 'final' : 'preview';
  const projDir = path.join(srcDir, 'project');
  const qaDir = path.join(outDir, 'qa');
  fs.mkdirSync(qaDir, { recursive: true });
  const timelineFile = path.join(srcDir, 'timeline.json');
  const fps = spec.output.fps;
  const shotAt = (t) => (spec.shots.find((s) => t >= s.t[0] - 1e-6 && t < s.t[1] - 1e-6) || spec.shots[spec.shots.length - 1]).id;
  const ctx = {
    spec, specPath, lib, ledger, outDir, srcDir, projDir, qaDir, video, stage, fps, shotAt,
    needVideo: () => video || skip('no final.mp4 or preview.mp4 beside the spec: run build.mjs --stage preview|final first'),
    needProject: () => fs.existsSync(path.join(projDir, 'index.html')) || skip('no compiled project: run build.mjs first'),
    timeline: () => fs.existsSync(timelineFile) ? JSON.parse(fs.readFileSync(timelineFile, 'utf8')) : skip('no timeline.json: rebuild with the current build.mjs'),
    hasAudio: once(async () => {
      const r = run('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', ctx.needVideo()]);
      return !!r.stdout.trim();
    }),
    // HyperFrames check once, with the platform's safe zone (holds the render lock: a headless browser)
    hfCheck: once(async () => {
      ctx.needProject();
      lock();
      const zone = safeZoneName(spec.output); // the same zone build.mjs lays blocks out in
      const r = run(process.execPath, [HF, 'check', projDir, '--json', '--no-cache', ...(zone ? ['--safe-zone', zone] : [])]);
      try { return { zone: zone || 'tiktok, reels and shorts', report: JSON.parse(r.stdout) }; } catch { skip(`hyperframes check gave no JSON (exit ${r.status}): ${(r.stderr || '').slice(-200)}`); }
    }),
    // text boxes over time from the compiled project's DOM, one sample per frame (capped at 1200 samples)
    texts: once(async () => {
      ctx.needProject();
      lock();
      // a sampler crash is a QA error (P0 on the report), never a skip or a pile of "missing text" notes
      let r;
      try { r = await sampleTexts(projDir, { step: Math.max(1 / fps, spec.output.length_s / 1200) }); } catch (e) { throw new Error(`text sampler crashed: ${e.message}`); }
      const lit = r.samples.filter((x) => x.texts.length).length;
      if (!lit) throw new Error(`text sampler read no text in any of ${r.samples.length} samples: the page did not load or seek; rerun qa`);
      return r;
    }),
    // small grey frames of the export, every frame: [Uint8Array], plus size
    frames: once(async () => {
      const v = ctx.needVideo();
      const p = JSON.parse(run('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'json', v]).stdout).streams[0];
      const w = 72, h = Math.round((72 * p.height) / p.width / 2) * 2;
      const r = run('ffmpeg', ['-v', 'error', '-i', v, '-vf', `scale=${w}:${h},format=gray`, '-f', 'rawvideo', '-'], { binary: true });
      const n = w * h, out = [];
      for (let i = 0; i + n <= r.stdout.length; i += n) out.push(r.stdout.subarray(i, i + n));
      if (!out.length) skip('could not decode frames from the export');
      return { w, h, list: out, srcW: p.width, srcH: p.height };
    }),
    loud: once(async () => { if (!(await ctx.hasAudio())) skip('the export has no audio stream'); return py(['loud', ctx.video]); }),
    asr: once(async () => {
      if (!(await ctx.hasAudio())) skip('the export has no audio stream');
      if (!spec.audio?.vo?.script) skip('spec has no audio.vo.script to compare with');
      return py(['asr', ctx.video, spec.audio.vo.script]);
    }),
  };
  return ctx;
}
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
const stdev = (a) => { let m = 0; for (const x of a) m += x; m /= a.length; let v = 0; for (const x of a) v += (x - m) ** 2; return Math.sqrt(v / a.length); };

// ---------- the checks ----------
// Each returns { pass: 'evidence' } or { notes: [...] } (and may set pack for the reviewer section). Notes:
// { g: 'P0'|'P1'|'P2', t, where, problem, change }.
const CHECKS = {
  async 'hf-check'(ctx) {
    const { report } = await ctx.hfCheck();
    const notes = [];
    const grade = { lint: { error: 'P0', warning: 'P1' }, runtime: { error: 'P0', warning: 'P1' }, layout: { error: 'P1', warning: 'P2' }, motion: { error: 'P1', warning: 'P2' }, contrast: { error: 'P1', warning: 'P1' }, craft: { error: 'P1', warning: 'P1' } };
    const CHANGE = { first_frame_empty: 'have the title or key image on screen at 0 s', line_unread: 'hold the line longer or cut words', contrast_aa_failure: 'raise contrast to WCAG AA', text_below_floor: 'raise the text size', dead_stretch: 'add motion or cut the stretch', film_silent: 'add sound' };
    for (const [sec, g] of Object.entries(grade)) for (const f of report[sec]?.findings || []) {
      if (f.code === 'outside_safe_zone') continue; // reported by safe-zone
      if (f.code === 'film_silent' && ctx.spec.audio) continue; // the project is silent by design: mix.py muxes the audio after render (loudness, black-silence check the export)
      if (!g[f.severity]) continue;                 // info: counted, not a note
      notes.push({ g: g[f.severity], t: f.time ?? f.firstSeen ?? null, where: `${f.sourceFile || ''} ${f.selector || ''}`.trim(), problem: `hyperframes ${sec} ${f.code}: ${(f.message || '').slice(0, 160)}`, change: f.fixHint || CHANGE[f.code] || 'see the hyperframes check report' });
    }
    const infos = ['lint', 'runtime', 'layout', 'motion', 'contrast', 'craft'].reduce((n, k) => n + (report[k]?.infoCount || 0), 0);
    return notes.length ? { notes } : { pass: `hyperframes check: no errors or warnings (lint, runtime, layout/overflow, motion, contrast, craft); ${infos} info findings; audio pass ignored (the mix is muxed after render)` };
  },

  // edge rule for everything, not just text (safe-zone only sees text): per frame, in the middle band of the frame, no
  // block may come within 6% of the left or right edge. Pixel-measured on the export (qa/edges.py), so a picture that
  // escapes its card's clip or a camera dolly adding to a card's width is caught. Transition frames are skipped.
  async 'side-edge'(ctx) {
    const v = ctx.needVideo(), shots = ctx.spec.shots;
    if (ctx.spec.output.ratio !== '9:16') skip('edge rule is for 9:16 reels');
    const win = (id) => (id && ctx.lib.moves[id]?.kind === 'transition' && id !== 'hard-cut' ? ctx.lib.moves[id] : null);
    const spans = shots.map((s, i) => {
      const inn = win(shots[i - 1]?.exit), out = win(s.exit);
      const a = s.t[0] + (inn ? Math.max(inn.lead_s || 0, inn.params?.in_s || 0, inn.params?.window_s || 0) : 0);
      const b = s.t[1] - (out ? (out.params?.window_s || 0.3) + 0.05 : 0);
      return [s.id, +a.toFixed(3), +b.toFixed(3)];
    });
    const r = run('python', [path.join(ROOT, 'qa', 'edges.py'), v, JSON.stringify(spans), String(ctx.fps)]);
    if (r.status !== 0) throw new Error(`qa/edges.py: ${(r.stderr || '').trim().split('\n').pop()}`);
    const res = JSON.parse(r.stdout), bad = res.filter((x) => x.frame != null && x.pct < 6);
    const worst = res.filter((x) => x.frame != null).map((x) => `${x.id} ${x.pct}%`).join(', ');
    if (!bad.length) return { pass: `every block stays at least 6% from the side edges in the middle band (closest per shot: ${worst})` };
    return { notes: bad.map((x) => ({ g: 'P1', t: x.frame / ctx.fps, where: `${x.id} frame ${x.frame}`, problem: `content ${x.pct}% from the ${x.side} frame edge (rule: 6%)`, change: 'shrink the block or its camera move; check that pictures stay clipped by their card' })) };
  },

  async 'safe-zone'(ctx) {
    const { report, zone } = await ctx.hfCheck();
    const fs_ = (report.layout?.findings || []).filter((f) => f.code === 'outside_safe_zone');
    const meta = ['meta-feed', 'reels'].includes(ctx.spec.output.platform) ? ' (Meta Ads Manager overlay is not available offline: HyperFrames zone used)' : '';
    if (!fs_.length) return { pass: `no text outside the ${zone} safe zone at ${report.layout?.samples?.length ?? report.layout?.samples ?? '?'} samples${meta}` };
    return { notes: fs_.map((f) => ({ g: 'P1', t: f.firstSeen ?? f.time, where: `${ctx.shotAt(f.firstSeen ?? f.time ?? 0)} ${f.selector}`, problem: `"${(f.text || '').slice(0, 40)}" outside the ${zone} safe zone${meta}: ${f.message.replace(/^.*?safe area: /, '')}`, change: 'move it inside the platform safe zone' })) };
  },

  async snapshots(ctx) {
    ctx.needProject();
    lock();
    const dir = path.join(ctx.qaDir, 'snapshots');
    fs.rmSync(dir, { recursive: true, force: true });
    const r = run(process.execPath, [HF, 'snapshot', ctx.projDir, '--review', '--json', '-o', dir]);
    if (r.status !== 0) skip(`hyperframes snapshot --review failed: ${(r.stderr || '').slice(-200)}`);
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /review-.*\.jpg$/.test(f)) : [];
    if (!files.length) skip('hyperframes snapshot --review wrote no review sheets');
    return { pack: `scene sheet, cut strips and phone sheet: ${files.map((f) => path.join(dir, f)).join(', ')}` };
  },

  // Reading-time rule: from the first frame a piece of text is fully in frame it must stay, unchanged, at least
  // non-space chars / 15 + 1.5 s (never under 1.5 s). TEXTS(t) comes from the compiled HyperFrames DOM. Captions are timed
  // by speech instead (the captions check).
  async readcheck(ctx) {
    const { W, H, step, samples, dur } = await ctx.texts();
    const need = (text) => Math.max(1.5, [...text].filter((c) => !/\s/.test(c)).length / 15 + 1.5);
    const seen = {}, partial = {};
    for (const s of samples) {
      const vis = new Set();
      for (const b of s.texts) {
        if (b.id.startsWith('cap-')) continue;
        const key = `${b.id}\u0000${b.text}`;
        if (!(b.x0 >= -1 && b.y0 >= -1 && b.x1 <= W + 1 && b.y1 <= H + 1)) { partial[key] ??= { ...b, t0: s.t }; if (seen[key] && !seen[key].done) seen[key].edge ??= s.t; continue; }
        vis.add(key);
        const p = seen[key] ??= { id: b.id, text: b.text, t0: s.t, run: 0, done: false };
        if (!p.done) p.run = Math.min(s.t + step, dur) - p.t0;
      }
      for (const k in seen) if (!vis.has(k)) seen[k].done = true;
    }
    for (const k in partial) if (seen[k]) delete partial[k];
    const pieces = Object.values(seen);
    if (!pieces.length && !Object.keys(partial).length) skip('no on-screen text found in the film (nothing to time)');
    const notes = [];
    for (const p of pieces) if (p.run < need(p.text) - step) notes.push({ g: 'P1', t: p.t0, where: `${ctx.shotAt(p.t0)} #${p.id}`, problem: `"${p.text.slice(0, 40)}" readable ${p.run.toFixed(2)} s, needs ${need(p.text).toFixed(2)} s (reading-time rule)${p.edge != null ? `; the run ends when it crosses the frame edge at ${p.edge.toFixed(2)} s` : ''}`, change: p.edge != null ? 'keep it inside the frame for its whole hold' : 'hold it longer or cut words' });
    for (const p of Object.values(partial)) notes.push({ g: 'P1', t: p.t0, where: `${ctx.shotAt(p.t0)} #${p.id}`, problem: `"${p.text.slice(0, 40)}" is never fully inside the frame`, change: 'bring it fully into frame' });
    return notes.length ? { notes } : { pass: `${pieces.length} text pieces each held long enough (chars/15 + 1.5 s), sampled every ${step.toFixed(3)} s` };
  },

  // sound cues: measured landing (cross-correlation of each kit sound against mix.py's SFX track of this build) vs the spec
  async 'cue-sync'(ctx) {
    const want = soundCues(ctx.spec, ctx.lib);
    if (!want.length) skip('spec has no sound cues');
    ctx.needVideo();
    const track = (ctx.stage === 'override' ? ['final', 'preview'] : [ctx.stage]).map((st) => path.join(ctx.srcDir, `audio-${st}`, 'mix_sfx_track.wav')).find((f) => fs.existsSync(f)) || path.join(ctx.srcDir, `audio-${ctx.stage}`, 'mix_sfx_track.wav');
    if (!fs.existsSync(track)) skip(`no SFX track (${track}): the export was not mixed by this build.mjs`);
    const frame = 1 / ctx.fps, notes = [];
    const cues = want.filter((c) => !c.loop);
    const file = path.join(ctx.qaDir, 'cues-sync.json');
    fs.writeFileSync(file, JSON.stringify(cues.map((c) => ({ file: c.file, t: c.t, peak_s: c.peak_s, label: `${c.shot} ${c.id}` }))));
    const got = py(['sync', track, file]);
    // the SFX track must sit on the export's own audio: one global lag check
    if (await ctx.hasAudio()) {
      fs.writeFileSync(file, JSON.stringify([{ file: track, t: 0, peak_s: 0, len: 6 }]));
      const [g] = py(['sync', ctx.video, file]);
      if (g.measured != null && Math.abs(g.measured) > frame / 2) notes.push({ g: 'P1', t: 0, where: 'mux', problem: `the SFX layer sits ${Math.round(g.measured * 1000)} ms off in the export (corr ${g.corr})`, change: 'rebuild; check the mux' });
    }
    let worst = 0;
    for (const c of got) {
      const where = c.label;
      if (c.measured == null || c.corr < 0.25) { notes.push({ g: 'P2', t: c.t, where, problem: `could not locate the sound in the SFX track (match ${c.corr}); sync not verified`, change: 'check by ear or move the cue clear of overlaps' }); continue; }
      const err = c.measured - c.t, fr = Math.abs(err) / frame;
      worst = Math.max(worst, fr);
      if (fr > 2) notes.push({ g: 'P1', t: c.t, where, problem: `peak lands at ${c.measured.toFixed(3)} s, ${Math.round(err * 1000)} ms (${fr.toFixed(1)} frames) off the spec cue`, change: 'rebuild (the spec moved) or fix the cue offset; target 0 ms, fail above 2 frames' });
      else if (fr > 1) notes.push({ g: 'P2', t: c.t, where, problem: `peak ${Math.round(err * 1000)} ms off (${fr.toFixed(1)} frames)`, change: 'nudge toward 0 ms' });
    }
    const skipped = want.length - cues.length;
    return notes.length ? { notes } : { pass: `${got.length} cues land within ${(worst).toFixed(2)} frames of the spec (cross-correlation on ${path.basename(track)})${skipped ? `; ${skipped} looped bed cue(s) not timed` : ''}` };
  },

  // ASR of the export against the VO script (English normalisation of numbers and punctuation; faster-whisper)
  async asr(ctx) {
    const r = await ctx.asr();
    if (r.match) return { pass: `ASR of the export (${r.model}) matches the script word for word: "${r.text}"` };
    const sp = spellings(ctx.spec);
    const noted = (d) => d.op === 'replace' && norm(d.got).split(' ').map((w) => sp[w] ?? w).join(' ') === norm(d.want);
    const diffs = r.diffs.filter((d) => !noted(d)), cleared = r.diffs.length - diffs.length;
    if (!diffs.length) return { pass: `ASR of the export (${r.model}) matches the script once ${cleared} noted spelling(s) are applied (audio.vo.asr_spellings)` };
    return { notes: diffs.map((d) => ({ g: 'P1', t: null, where: 'VO', problem: `ASR ${d.op}: script "${d.want}" vs heard "${d.got}"`, change: 'fix the VO read or the script (or note an asr spelling)' })) };
  },

  // captions: measured on screen (DOM) vs the VO's word onsets; every heard word covered
  async captions(ctx) {
    const vo = ctx.spec.audio?.vo;
    if (!vo) skip('spec has no VO');
    if (!vo.words) return { notes: [{ g: 'P0', t: null, where: 'audio.vo', problem: 'the film has a VO but no captions (audio.vo.words missing)', change: 'add word timestamps so captions burn in (100% of speech)' }] };
    const tl = ctx.timeline();
    const { samples, step } = await ctx.texts();
    const shown = {}; // caption index -> [first, last] visible time
    for (const s of samples) for (const b of s.texts) { const m = b.id.match(/^cap-g(\d+)$/); if (m) { const k = +m[1]; shown[k] ??= { text: b.text, a: s.t, b: s.t }; shown[k].b = s.t + step; } }
    const notes = [];
    tl.captions.forEach((c, i) => {
      const s = shown[i];
      if (!s) { notes.push({ g: 'P1', t: c.t0, where: `caption ${i}`, problem: `"${c.text}" never appears on screen`, change: 'check the captions composition' }); return; }
      const lead = c.onset - s.a;
      if (lead < 0.3 - 0.12 || lead > 0.5 + 0.12) notes.push({ g: 'P1', t: s.a, where: `caption ${i}`, problem: `"${c.text}" appears ${lead.toFixed(2)} s before its first word (rule 0.3-0.5 s, ±0.12 s)`, change: 'retime from the word timestamps' });
    });
    // coverage: every word heard in the export (ASR) must be inside a caption that is on screen around it
    let heard = null;
    try { heard = (await ctx.asr()).words; } catch (e) { if (!(e instanceof Skip)) throw e; }
    let uncovered = 0, drift = [];
    if (heard) {
      const words = JSON.parse(fs.readFileSync(resolveAsset(vo.words, ctx.ledger).abs, 'utf8')).words || [];
      const sp = spellings(ctx.spec);
      const has = (text, c) => { const ws = norm(text).split(' '), k = c.replace(/ /g, ''); return ws.includes(c) || ws.includes(k) || ws.some((x, i) => x + (ws[i + 1] ?? '') === k) || ` ${ws.join(' ')} `.includes(` ${c} `); };
      for (const w of heard) {
        const n = norm(w.w); if (!n) continue;
        const cands = sp[n] ? [n, sp[n]] : [n];
        const ok = Object.values(shown).some((s) => cands.some((c, i) => (i ? has(s.text, c) : norm(s.text).split(' ').includes(c))) && s.a <= w.end && s.b >= w.start - 0.5);
        if (!ok) { uncovered++; notes.push({ g: 'P1', t: w.start, where: 'captions', problem: `heard "${w.w}" with no caption showing it`, change: 'caption every spoken word' }); }
      }
      // the VO really sits where the captions think it does: heard word starts vs the asset's (+ at_s), median drift
      const at = vo.at_s || 0;
      for (const w of heard) { const m = words.find((x) => norm(x.w) === norm(w.w) && Math.abs(x.start_asr ?? x.start) + at - w.start < 0.6); if (m) drift.push(w.start - ((m.start_asr ?? m.start) + at)); }
      const d = median(drift);
      if (drift.length && Math.abs(d) > 0.15) notes.push({ g: 'P1', t: null, where: 'VO placement', problem: `speech in the export is ${Math.round(d * 1000)} ms off the word timestamps the captions use`, change: 'regenerate the words asset or fix audio.vo.at_s' });
    }
    const leads = tl.captions.map((c, i) => shown[i] ? c.onset - shown[i].a : null).filter((x) => x != null);
    return notes.length ? { notes } : { pass: `${tl.captions.length} caption groups on screen, leads ${Math.min(...leads).toFixed(2)}-${Math.max(...leads).toFixed(2)} s before speech (DOM-measured, ${step.toFixed(3)} s steps); ${heard ? `all ${heard.length} heard words covered; VO drift ${Math.round(median(drift) * 1000)} ms` : 'coverage not checked (no ASR)'}` };
  },

  async loudness(ctx) {
    const m = await ctx.loud();
    const want = { lufs: ctx.spec.audio?.loudness?.lufs ?? -14, tp: ctx.spec.audio?.loudness?.true_peak ?? -1 };
    if (m.lufs == null) skip('ebur128 could not measure the export (silent?)');
    const notes = [];
    const dl = m.lufs - want.lufs;
    if (Math.abs(dl) > 1) notes.push({ g: 'P1', t: null, where: 'master', problem: `integrated ${m.lufs} LUFS, ${dl > 0 ? '+' : ''}${dl.toFixed(1)} LU off the ${want.lufs} LUFS target`, change: `gain the master ${(-dl).toFixed(1)} dB (rebuild)` });
    if (m.true_peak > 0) notes.push({ g: 'P0', t: null, where: 'master', problem: `true peak ${m.true_peak} dBTP: the export clips`, change: `limit to ${want.tp} dBTP` });
    else if (m.true_peak > want.tp + 0.1) notes.push({ g: 'P1', t: null, where: 'master', problem: `true peak ${m.true_peak} dBTP over the ${want.tp} dBTP ceiling`, change: `limit to ${want.tp} dBTP` });
    return notes.length ? { notes } : { pass: `${m.lufs} LUFS (target ${want.lufs} ±1), true peak ${m.true_peak} dBTP (ceiling ${want.tp}), LRA ${m.lra} LU (ebur128 via real-sfx measure_loudness)` };
  },

  async 'black-silence'(ctx) {
    const v = ctx.needVideo(), notes = [];
    const r = run('ffmpeg', ['-v', 'info', '-nostats', '-i', v, '-vf', 'blackdetect=d=0.1:pix_th=0.10', '-an', '-f', 'null', '-']);
    const blacks = [...(r.stderr || '').matchAll(/black_start:([\d.]+) black_end:([\d.]+) black_duration:([\d.]+)/g)].map((m) => ({ a: +m[1], b: +m[2], d: +m[3] }));
    for (const b of blacks) notes.push({ g: b.a < 0.05 ? 'P0' : 'P1', t: b.a, where: ctx.shotAt(b.a), problem: `black for ${b.d.toFixed(2)} s${b.a < 0.05 ? ' on frame 0 (the thumbnail)' : ''}`, change: 'fill the frame' });
    let silent = 'no audio stream';
    if (await ctx.hasAudio()) {
      const { db, ms } = py(['levels', v, '--ms', '100']);
      let a = null;
      const gaps = [];
      db.forEach((x, i) => { if (x <= -50) { if (a == null) a = i; } else { if (a != null && (i - a) * ms >= 1000) gaps.push([a, i]); a = null; } });
      if (a != null && (db.length - a) * ms >= 1000) gaps.push([a, db.length]);
      for (const [s, e] of gaps) notes.push({ g: 'P1', t: s * ms / 1000, where: ctx.shotAt(s * ms / 1000), problem: `silent (under -50 dBFS) for ${((e - s) * ms / 1000).toFixed(1)} s`, change: 'add room tone or music unless the silence is a deliberate beat' });
      silent = `no silence over 1 s (${db.length} x ${ms} ms windows)`;
      // SFX tail (2026-11-23): mix.py once dropped the effects' last 0.3-1.2 s (a sidechain EOF race, fixed there).
      // Wherever the build's own SFX track (rendered from the cue list) still sounds in the last 1.0 s, the export must too.
      const track = (ctx.stage === 'override' ? ['final', 'preview'] : [ctx.stage]).map((st) => path.join(ctx.srcDir, `audio-${st}`, 'mix_sfx_track.wav')).find((f) => fs.existsSync(f));
      if (track) {
        const tms = 50, L = ctx.spec.output.length_s, sfx = py(['levels', track, '--ms', String(tms)]).db, ex = py(['levels', v, '--ms', String(tms)]).db;
        const miss = [];
        for (let i = Math.max(0, Math.floor((L - 1.0) * 1000 / tms)); i < Math.min(sfx.length, Math.floor(L * 1000 / tms)); i++) if (sfx[i] > -60 && (ex[i] ?? -120) <= -70) miss.push(i);
        if (miss.length) notes.push({ g: 'P1', t: miss[0] * tms / 1000, where: 'audio tail', problem: `effects missing in the last 1.0 s: the SFX track sounds in ${miss.length} x ${tms} ms windows where the export is silent (from ${(miss[0] * tms / 1000).toFixed(2)} s)`, change: 're-mix (the mix.py tail race) or check the mux' });
        else silent += '; SFX tail present (last 1.0 s matches the SFX track)';
      }
    } else notes.push({ g: 'P1', t: null, where: 'export', problem: 'the export has no audio at all', change: 'give the spec audio or sound cues' });
    return notes.length ? { notes } : { pass: `no black frames (blackdetect 0.1 s); ${silent}` };
  },

  // frame-difference spike scan; spikes on a spec cut are expected, others are pops. Entrance strips go to the reviewer.
  async 'pop-hunt'(ctx) {
    const { list } = await ctx.frames();
    const fps = ctx.fps, d = list.slice(1).map((f, i) => diff(list[i], f));
    const base = Math.max(1.5, median(d));
    const cuts = ctx.spec.shots.slice(1).map((s) => Math.round(s.t[0] * fps));
    const notes = [];
    d.forEach((x, i) => {
      const fi = i + 1;
      if (x > Math.max(6 * base, 12) && !cuts.some((c) => Math.abs(c - fi) <= 1)) notes.push({ g: 'P1', t: fi / fps, where: ctx.shotAt(fi / fps), problem: `frame jump (difference ${x.toFixed(1)}, ${(x / base).toFixed(0)}x the film's median) away from any cut`, change: 'find the element that pops and ease it' });
    });
    // entrance strips: first 4 frames of every shot, one image for the reviewer
    const strip = path.join(ctx.qaDir, 'entrances.jpg');
    const sel = ctx.spec.shots.flatMap((s) => [0, 1, 2, 3].map((k) => Math.round(s.t[0] * fps) + k)).map((n) => `eq(n\\,${n})`).join('+');
    const r = run('ffmpeg', ['-v', 'error', '-y', '-i', ctx.video, '-vf', `select='${sel}',scale=180:-2,tile=4x${ctx.spec.shots.length}`, '-frames:v', '1', '-fps_mode', 'passthrough', strip]);
    const pack = r.status === 0 ? `entrance strips (first 4 frames of every shot, one row per shot): ${strip}` : null;
    return notes.length ? { notes, pack } : { pass: `no frame-difference spike away from the ${cuts.length} cuts (threshold max(6x median ${base.toFixed(1)}, 12) on ${d.length} frame pairs)`, pack };
  },

  async 'loop-match'(ctx) {
    if (!ctx.spec.output.loop) skip('spec does not ask for a loop (output.loop)');
    const { list } = await ctx.frames();
    const x = diff(list[0], list[list.length - 1]);
    // ~1 grey level is encoder noise; a seamless loop sits near it
    return x > 3 ? { notes: [{ g: 'P1', t: ctx.spec.output.length_s, where: 'last frame', problem: `last frame differs from the first by ${x.toFixed(1)} (mean grey levels)`, change: 'end on the opening frame so the loop is seamless' }] }
      : { pass: `first and last frames match (mean difference ${x.toFixed(1)} grey levels)` };
  },

  // asset presence on the export: end card frames are not blank; each caption's appearance changes the caption band
  async presence(ctx) {
    const { list, w, h } = await ctx.frames();
    const fps = ctx.fps, notes = [], ok = [];
    const fr = (t) => list[Math.min(list.length - 1, Math.max(0, Math.round(t * fps)))];
    const end = ctx.spec.shots.find((s) => s.content.block === 'end-card' || (s.brand || []).includes('end-card'));
    if (end) {
      const f = fr((end.t[0] + end.t[1]) / 2), sd = stdev(f);
      if (sd < 10) notes.push({ g: 'P0', t: (end.t[0] + end.t[1]) / 2, where: end.id, problem: `end card frame is nearly uniform (luma spread ${sd.toFixed(1)})`, change: 'the end card did not render: rebuild and check' });
      else ok.push(`end card present in ${end.id} (luma spread ${sd.toFixed(0)})`);
    }
    if (ctx.spec.audio?.vo?.words) {
      // each caption group must show its own text inside its cue window. Read from the compiled DOM (qa/texts.mjs), by
      // text, not by caption-band pixels: word-box shows a group only after the previous group's last word (later than
      // t0), and a near-identical swap ("every word," -> "every move,") barely changes the band's pixels.
      const tl = ctx.timeline(), { samples, step } = await ctx.texts(), clean = (x) => norm(String(x));
      let found = 0;
      tl.captions.forEach((c, k) => {
        const hit = samples.find((s) => s.t >= c.t0 - step && s.t <= c.t1 + step && s.texts.some((b) => b.id === `cap-g${k}` && clean(b.text) === clean(c.text)));
        if (!hit) notes.push({ g: 'P1', t: c.t0, where: 'captions', problem: `caption "${c.text}" never shows its text between ${c.t0} and ${c.t1} s`, change: 'captions missing or late: rebuild and check blocks/captions.mjs' });
        else found++;
      });
      ok.push(`${found}/${tl.captions.length} caption groups show their text inside their cue windows`);
    }
    const logo = (ctx.spec.brand?.forms || []).filter((f) => ctx.ledger.assets.some((a) => a.id === f && a.kind === 'image'));
    if (!end && !ctx.spec.audio?.vo?.words && !logo.length) skip('nothing to look for: no end card, captions or logo asset in the spec');
    const logoNote = logo.length ? '; logo matching not implemented (listed for the reviewer)' : '; no logo asset in brand.forms';
    return notes.length ? { notes } : { pass: ok.join('; ') + logoNote };
  },

  async 'hook-check'(ctx) {
    const hook = ctx.spec.hook;
    if (!hook) skip('spec has no hook');
    const notes = [], ev = [];
    const { list } = await ctx.frames();
    const n = Math.max(2, Math.round(0.5 * ctx.fps));
    const motion = list.slice(1, n + 1).reduce((s, f, i) => s + diff(list[i], f), 0) / n, contrast = stdev(list[0]);
    if (motion < 0.5) notes.push({ g: 'P1', t: 0, where: 'first 0.5 s', problem: `almost no motion (mean frame difference ${motion.toFixed(2)})`, change: 'open on movement' });
    if (contrast < 25) notes.push({ g: 'P1', t: 0, where: 'frame 0', problem: `low contrast (luma spread ${contrast.toFixed(1)})`, change: 'open on a bright, high-contrast subject' });
    ev.push(`motion ${motion.toFixed(1)}, frame-0 contrast ${contrast.toFixed(0)}`);
    if (hook.text) {
      const words = hook.text.trim().split(/\s+/).length;
      if (words > 7) notes.push({ g: 'P1', t: null, where: 'hook.text', problem: `hook text is ${words} words`, change: 'cut it to 7 words or fewer' });
      const { samples } = await ctx.texts();
      const want = norm(hook.text);
      const hit = samples.find((s) => norm(s.texts.map((b) => b.text).join(' ')).includes(want));
      if (!hit) notes.push({ g: 'P1', t: null, where: 'hook', problem: `hook text "${hook.text}" never appears on screen`, change: 'put the hook on screen' });
      else if (hit.t > hook.proposition_by_s) notes.push({ g: 'P1', t: hit.t, where: ctx.shotAt(hit.t), problem: `hook text appears at ${hit.t.toFixed(2)} s, after proposition_by_s ${hook.proposition_by_s} s`, change: 'land the hook earlier' });
      else if (hit.t > 1.5) notes.push({ g: 'P2', t: hit.t, where: ctx.shotAt(hit.t), problem: `hook text appears at ${hit.t.toFixed(2)} s; the rule wants it legible by 1.5 s`, change: 'bring it forward' });
      if (hit) ev.push(`hook text on screen at ${hit.t.toFixed(2)} s (by ${hook.proposition_by_s} s)`);
    }
    return notes.length ? { notes } : { pass: ev.join('; ') };
  },

  async 'brand-timing'(ctx) {
    const b = ctx.spec.brand;
    if (!b) skip('spec has no brand block');
    const L = ctx.spec.output.length_s, notes = [];
    const moments = ctx.spec.shots.flatMap((s) => (s.brand || []).map((f) => ({ f, s })));
    if (!moments.length) return { notes: [{ g: 'P1', t: null, where: 'shots', problem: 'no shot marks a brand form (shot.brand)', change: 'show the brand by 5 s, 2-3 times in different forms' }] };
    const sonic = (f) => /sonic|sound|jingle/.test(f);
    const first = Math.min(...moments.map((m) => m.s.t[0]));
    if (b.first_by_s != null && first > b.first_by_s) notes.push({ g: 'P1', t: first, where: ctx.shotAt(first), problem: `first brand at ${first} s, after brand.first_by_s ${b.first_by_s} s`, change: 'bring the brand in earlier' });
    const forms = new Set(moments.map((m) => m.f));
    if (forms.size < 2) notes.push({ g: 'P2', t: null, where: 'brand', problem: `brand appears in ${forms.size} form`, change: 'repeat it 2-3 times in different forms (tile, sound, character, end card)' });
    const screen = new Set(moments.filter((m) => !sonic(m.f)).map((m) => m.s.id));
    const pct = (100 * ctx.spec.shots.filter((s) => screen.has(s.id)).reduce((a, s) => a + s.t[1] - s.t[0], 0)) / L;
    if (b.max_screen_pct != null && pct > b.max_screen_pct) notes.push({ g: 'P1', t: null, where: 'brand', problem: `brand on screen ${pct.toFixed(0)}% of the runtime, over ${b.max_screen_pct}%`, change: 'cut visual brand time' });
    return notes.length ? { notes } : { pass: `first brand at ${first} s (by ${b.first_by_s ?? '-'} s), ${forms.size} forms (${[...forms].join(', ')}), on screen ${pct.toFixed(0)}% (max ${b.max_screen_pct ?? '-'}%) — from the spec's shot.brand marks` };
  },

  async 'text-cover'(ctx) {
    const { samples, W, H } = await ctx.texts();
    let worst = { c: 0, t: 0 }, over = null;
    for (const s of samples) {
      const c = s.texts.reduce((a, b) => a + Math.max(0, Math.min(b.x1, W) - Math.max(b.x0, 0)) * Math.max(0, Math.min(b.y1, H) - Math.max(b.y0, 0)), 0) / (W * H);
      if (c > worst.c) worst = { c, t: s.t };
      if (c > 0.2 && !over) over = { c, t: s.t };
    }
    if (!samples.some((s) => s.texts.length)) skip('no on-screen text in the film');
    return over ? { notes: [{ g: 'P1', t: over.t, where: ctx.shotAt(over.t), problem: `text covers ${(over.c * 100).toFixed(0)}% of the frame (peak ${(worst.c * 100).toFixed(0)}% at ${worst.t.toFixed(2)} s; limit ~20%)`, change: 'shrink or cut the text' }] }
      : { pass: `text boxes cover at most ${(worst.c * 100).toFixed(1)}% of the frame (at ${worst.t.toFixed(2)} s; limit ~20%)` };
  },

  // P0 gate: gameplay provenance, claims, fake UI (text and ids; the pixels go to the vision reviewer)
  async 'policy-gate'(ctx) {
    const { spec, ledger } = ctx, notes = [];
    const assetOf = (id) => ledger.assets.find((a) => a.id === id);
    for (const s of spec.shots) {
      const a = s.content.plate && assetOf(s.content.plate);
      if (!a) continue;
      if (a.gameplay === true && (!a.build || !a.level)) notes.push({ g: 'P0', t: s.t[0], where: `${s.id} plate ${a.id}`, problem: `gameplay plate without ${!a.build ? 'a shipped-build source' : ''}${!a.build && !a.level ? ' and ' : ''}${!a.level ? 'a level id' : ''} in assets.json`, change: 'capture it from the shipped build and log build + level (node assets.mjs add ... --gameplay yes --build B --level L)' });
      else if (a.kind === 'video' && a.gameplay === undefined) notes.push({ g: 'P1', t: s.t[0], where: `${s.id} plate ${a.id}`, problem: 'video plate does not say whether it is gameplay', change: 're-add it with --gameplay yes|no' });
    }
    const CLAIM = /\b\d[\d,.]*\s*%|#\s*1\b|\bnumber one\b|\bno\.? ?1\b|\b(best|fastest|smartest|top-rated)\b|\btop \d+\b|\b\d[\d,.]*\s*(k|m|million|billion|thousand)?\s*(players|downloads|users|people|installs|reviews)\b|\bonly \d|\b\d+x\b|\bguarantee|\bwin (cash|money|prizes?)\b/i;
    const FAKE = /\bnotification\b|\bdownload now\b|\binstall now\b|\bclose\b|[✕×★]|\b\d[\d,.]*\s*(k|m)?\s*downloads\b|\b#?1 game\b|\byou won\b|\bcongratulations\b|\b\d(\.\d)? stars?\b/i;
    const textsOf = (s) => [s.text?.say, ...[s.content, ...(s.extras || [])].flatMap((x) => Object.values(x.vars || {})).filter((v) => typeof v === 'string')].filter(Boolean);
    for (const s of spec.shots) for (const t of textsOf(s)) {
      if (CLAIM.test(t) && !(s.claims || []).length) notes.push({ g: 'P0', t: s.t[0], where: s.id, problem: `"${t}" reads as a claim and the shot names no claims-list id`, change: 'add the claim to claims (with its source) and list its id on the shot, or reword' });
      if (FAKE.test(t)) notes.push({ g: 'P0', t: s.t[0], where: s.id, problem: `"${t}" looks like fake UI or an implied stat`, change: 'remove it (Google Play, TikTok and Meta ad policy)' });
    }
    for (const t of [spec.hook?.text, spec.audio?.vo?.script].filter(Boolean)) {
      if (CLAIM.test(t) && !(spec.claims || []).some((c) => norm(t).includes(norm(c.text)))) notes.push({ g: 'P0', t: null, where: t === spec.hook?.text ? 'hook' : 'VO script', problem: `"${t.slice(0, 60)}" reads as a claim that is not in the claims list`, change: 'add it to claims with its source, or reword' });
    }
    for (const s of spec.shots) for (const id of [s.content.block, s.content.plate, s.text?.style, ...(s.extras || []).map((x) => x.block)].filter(Boolean)) if (/notif|fake|os-|close-x|play-button|download-count|review-stars/.test(id)) notes.push({ g: 'P0', t: s.t[0], where: s.id, problem: `"${id}" looks like fake UI`, change: 'remove it' });
    const plates = spec.shots.filter((s) => s.content.plate).length;
    return notes.length ? { notes } : { pass: `${plates} plate(s) checked for gameplay provenance; no unlisted claims or fake-UI text in ${spec.shots.length} shots, hook and VO script (pixels: vision reviewer)` };
  },

  async benchmark(ctx) {
    const lens = ctx.spec.shots.map((s) => s.t[1] - s.t[0]), L = ctx.spec.output.length_s;
    if (lens.length < 2) skip('one shot: no cuts to compare');
    const asl = lens.reduce((a, b) => a + b, 0) / lens.length, sd = stdev(lens), cuts10 = ((lens.length - 1) / L) * 10, notes = [];
    const ev = `ASL ${asl.toFixed(2)} s (bench ${BENCH.asl.join(' / ')}), SD ${sd.toFixed(2)} s = ${(sd / asl).toFixed(2)}x ASL (bench ${BENCH.sdRatio.join('-')}x), cuts/10 s ${cuts10.toFixed(2)} (bench ${BENCH.cuts10.join(' / ')})`;
    if (asl < BENCH.asl[0] || asl > BENCH.asl[2]) notes.push({ g: 'P2', t: null, where: 'edit', problem: `ASL ${asl.toFixed(2)} s outside the measured ${BENCH.asl[0]}-${BENCH.asl[2]} s (${BENCH.caveat})`, change: 'check the rhythm against the conceit' });
    if (sd / asl < BENCH.sdRatio[0]) notes.push({ g: 'P2', t: null, where: 'edit', problem: `shot lengths barely vary (SD ${(sd / asl).toFixed(2)}x ASL; measured films 0.7-1.5x) (${BENCH.caveat})`, change: 'vary shot lengths so the edit does not look templated' });
    if (cuts10 < BENCH.cuts10[0] || cuts10 > BENCH.cuts10[2]) notes.push({ g: 'P2', t: null, where: 'edit', problem: `${cuts10.toFixed(2)} cuts per 10 s outside the measured ${BENCH.cuts10[0]}-${BENCH.cuts10[2]} (${BENCH.caveat})`, change: 'check the cutting rate' });
    return notes.length ? { notes, evidence: ev } : { pass: `${ev}; ${BENCH.caveat}` };
  },

  // the vision pack: qa.mjs cannot call a model, so it prepares everything one fixed judge prompt needs
  async vision(ctx) {
    const v = ctx.needVideo();
    const dir = path.join(ctx.qaDir, 'vision');
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(path.join(dir, 'frames'), { recursive: true });
    const r = run('ffmpeg', ['-v', 'error', '-i', v, '-vf', 'fps=4,scale=360:-2', '-q:v', '4', path.join(dir, 'frames', 'f_%04d.jpg')]);
    if (r.status !== 0) skip('could not sample frames at 4 fps');
    const frames = fs.readdirSync(path.join(dir, 'frames'));
    frames.forEach((f, i) => fs.renameSync(path.join(dir, 'frames', f), path.join(dir, 'frames', `f_${(i / 4).toFixed(2)}s.jpg`)));
    const stills = path.join(ctx.srcDir, 'stills');
    const style = fs.existsSync(stills) ? fs.readdirSync(stills).filter((f) => f.endsWith('.png')) : [];
    if (style.length) { fs.mkdirSync(path.join(dir, 'style-frames')); for (const f of style) fs.copyFileSync(path.join(stills, f), path.join(dir, 'style-frames', f)); }
    // intensity graph: the spec's plan per shot and the measured motion per shot, as one SVG
    let motion = [];
    try {
      const { list } = await ctx.frames();
      motion = ctx.spec.shots.map((s) => { const a = Math.round(s.t[0] * ctx.fps) + 1, b = Math.min(list.length, Math.round(s.t[1] * ctx.fps) - 1); let m = 0; for (let i = a; i < b; i++) m += diff(list[i - 1], list[i]); return b > a ? m / (b - a) : 0; });
    } catch {}
    const plan = ctx.spec.intensity || [];
    const W = 640, H = 240, n = ctx.spec.shots.length, x = (i) => 40 + (i + 0.5) * ((W - 60) / n), mm = Math.max(1e-6, ...motion);
    const line = (vals, max, col) => `<polyline fill="none" stroke="${col}" stroke-width="3" points="${vals.map((v, i) => `${x(i).toFixed(0)},${(H - 30 - (v / max) * (H - 60)).toFixed(0)}`).join(' ')}"/>`;
    fs.writeFileSync(path.join(dir, 'intensity.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="sans-serif" font-size="12"><rect width="100%" height="100%" fill="#fff"/>
${plan.length ? line(plan.slice(0, n), 10, '#2563EB') : ''}${motion.length ? line(motion, mm, '#E11D48') : ''}
${ctx.spec.shots.map((s, i) => `<text x="${x(i) - 10}" y="${H - 10}">${s.id}</text>`).join('')}
<text x="10" y="16" fill="#2563EB">planned intensity (0-10)${plan.length ? '' : ': none in spec'}</text><text x="260" y="16" fill="#E11D48">measured motion per shot (scaled)</text></svg>\n`);
    fs.writeFileSync(path.join(dir, 'brief.md'), `idea: ${ctx.spec.idea || '(none)'}\nconceit: ${ctx.spec.conceit || '(none)'}\nintensity per shot: ${JSON.stringify(plan)}\nmeasured motion per shot: ${JSON.stringify(motion.map((m) => +m.toFixed(2)))}\nbanned: ${(ctx.spec.banned || []).join(', ')}\n`);
    fs.copyFileSync(path.join(ROOT, 'qa', 'judge-prompt.md'), path.join(dir, 'judge-prompt.md'));
    if (fs.existsSync(path.join(ctx.qaDir, 'entrances.jpg'))) fs.copyFileSync(path.join(ctx.qaDir, 'entrances.jpg'), path.join(dir, 'entrances.jpg'));
    return { pack: `vision pack (needs a reviewer, one fixed judge prompt): ${dir} — ${frames.length} frames at 4 fps, ${style.length ? `${style.length} style frames` : 'no style frames (run --stage stills)'}, intensity.svg, brief.md (idea, conceit), judge-prompt.md` };
  },
};
const ALIASES = { overflow: 'hf-check', contrast: 'hf-check', lint: 'hf-check', 'pop-scan': 'pop-hunt', asr_check: 'asr', 'asr-check': 'asr', cuecheck: 'cue-sync', blackdetect: 'black-silence', 'first-frame-empty': 'hook-check', 'sfx-tail': 'black-silence' };

// ---------- main ----------
async function main() {
  const argv = process.argv.slice(2);
  const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv.splice(i, 2)[1] : undefined; };
  const lookOverride = opt('--look'), videoOverride = opt('--video'), from = opt('--from');
  const specPath = argv[0];
  if (!specPath) { console.error('usage: node qa.mjs <spec.yaml> [--look <id>] [--video <file>] [--from <build out dir>]'); process.exit(2); }
  const spec = YAML.parse(fs.readFileSync(specPath, 'utf8'));
  if (lookOverride) spec.look = { preset: lookOverride };
  const lib = await loadLibrary(), ledger = loadLedger();
  const errors = validate(spec, lib, ledger);
  const outDir = path.join(path.dirname(path.resolve(specPath)), 'out', spec.look.preset);
  fs.mkdirSync(outDir, { recursive: true });
  const ctx = makeCtx(spec, specPath, lib, ledger, outDir, from ? path.resolve(from) : outDir, videoOverride && path.resolve(videoOverride));

  const asked = spec.qa?.length ? spec.qa : Object.keys(CHECKS);
  const ids = [...new Set(asked.map((q) => ALIASES[q] || q))];
  const results = [];
  if (errors.length) results.push({ id: 'spec', notes: errors.map((e) => ({ g: 'P0', t: null, where: 'spec', problem: e, change: 'fix the spec' })) });
  for (const id of ids) {
    const fn = CHECKS[id];
    if (!fn) { results.push({ id, skipped: `unknown check (known: ${Object.keys(CHECKS).join(', ')})` }); continue; }
    process.stdout.write(`qa: ${id} ... `);
    try { const r = await fn(ctx); results.push({ id, ...r }); console.log(r.notes?.length ? `${r.notes.length} note(s)` : r.pass ? 'pass' : 'pack'); }
    catch (e) { if (e instanceof Skip) { results.push({ id, skipped: e.message }); console.log(`skipped: ${e.message}`); } else { results.push({ id, notes: [{ g: 'P0', t: null, where: 'qa', problem: `check ${id} crashed: ${e.message}`, change: 'QA did not run this check: fix the cause and rerun qa (not a finding about the film)' }] }); console.log(`error: ${e.message}`); } }
  }

  const notes = results.flatMap((r) => (r.notes || []).map((n) => ({ ...n, check: r.id })));
  const rank = { P0: 0, P1: 1, P2: 2 };
  notes.sort((a, b) => rank[a.g] - rank[b.g] || (a.t ?? -1) - (b.t ?? -1));
  const count = (g) => notes.filter((n) => n.g === g).length;
  const rel = (p) => path.relative(path.dirname(path.resolve(specPath)), p).split(path.sep).join('/');
  const md = [
    `# REVIEW: ${path.basename(path.dirname(path.resolve(specPath)))} (${spec.look.preset})`,
    '',
    `qa.mjs on ${new Date().toISOString().slice(0, 16).replace('T', ' ')} · spec ${specPath} · export ${ctx.video ? `${rel(ctx.video)} (${ctx.stage})` : 'none'} · ${count('P0')} P0, ${count('P1')} P1, ${count('P2')} P2`,
    '',
    '## Notes',
    '',
    ...(notes.length ? notes.map((n) => `- ${n.g} ${fmtT(n.t)} · ${n.where} · ${n.problem} → ${n.change} (${n.check})`) : ['- none']),
    '',
    '## Checks',
    '',
    ...results.map((r) => `- **${r.id}**: ${r.skipped ? `skipped: ${r.skipped}` : r.notes?.length ? `${r.notes.length} note(s)${r.evidence ? ` (${r.evidence})` : ''}` : r.pass ? `pass (${r.pass})` : 'pack prepared'}`),
    '',
    '## Needs a reviewer',
    '',
    ...(results.filter((r) => r.pack).map((r) => `- ${r.id}: ${r.pack}`)),
    '- always: taste and pacing, factual accuracy, lip sync, claims and licences (blueprint section 11)',
    '',
  ].join('\n');
  const out = path.join(outDir, 'REVIEW.md');
  fs.writeFileSync(out, md);
  console.log(`REVIEW: ${out} (${count('P0')} P0, ${count('P1')} P1, ${count('P2')} P2)`);
  process.exit(count('P0') ? 1 : 0);
}

main();
