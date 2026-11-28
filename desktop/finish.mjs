#!/usr/bin/env node
// Motion Foundry finishing stage: composite, one grade, masters, loudness.
//
//   node desktop/finish.mjs --plate <dir> [--layer <dir> ...] [--audio <wav>] --out <base>
//        [--fps 30 --w 1080 --h 1920 --from N --to N]
//        [--grade golden|neutral|warm|soft|<file.cube>] [--grain 0..1] [--bloom 0..1] [--vignette 0..1]
//        [--poster-frame N] [--poster16] [--max-mb 10] [--lufs -14] [--tp -1] [--keep-temp]
//   --poster16 writes the poster as an undithered 16-bit PNG straight from the RGB pipeline (for checking).
//
// Frames are f_%05d.png. The plate may be 16-bit and smaller than the output (it is upscaled with
// lanczos). Layers are RGBA PNGs with straight alpha, composited in order over the plate.
//
// Everything between decode and encode runs in 16-bit planar RGB (gbrp16le). ffmpeg 4.3's overlay,
// vignette and noise filters are 8-bit only, so this file does not use them: the composite is
// maskedmerge, the vignette is a 16-bit multiply map, and grain is a grainmerge blend. The only 8-bit
// step is the final conversion for the phone file and the poster, and that step is dithered.
//
// Writes <base>_master.mov (ProRes 422 HQ 10-bit, PCM 24-bit; falls back to x265/x264 10-bit mp4),
// <base>_phone.mp4 (H.264 8-bit yuv420p, faststart, AAC) and <base>_poster.png.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const GRADES = {
  // gentle S with a lifted toe (no crushed blacks), a little warmth, a touch of saturation
  golden: { master: '0/0.016 0.2/0.192 0.5/0.512 0.8/0.832 1/1', red: '0/0 0.5/0.507 1/1', blue: '0/0.010 0.5/0.492 1/0.986', sat: 1.06 },
  warm: { master: '0/0.016 0.2/0.192 0.5/0.512 0.8/0.832 1/1', red: '0/0 0.5/0.518 1/1', blue: '0/0.012 0.5/0.478 1/0.965', sat: 1.08 },
  soft: { master: '0/0.03 0.25/0.262 0.5/0.505 0.75/0.748 1/0.985', sat: 1.0 },
  neutral: {},
};

function parseArgs(argv) {
  const o = { layer: [], fps: 30, w: 1080, h: 1920, grade: 'golden', grain: 0.3, bloom: 0.35, vignette: 0.25, 'max-mb': 10, lufs: -14, tp: -1 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`unexpected argument: ${a}`);
    const k = a.slice(2);
    if (k === 'keep-temp' || k === 'help' || k === 'poster16') { o[k] = true; continue; }
    const v = argv[++i];
    if (v === undefined) throw new Error(`--${k} needs a value`);
    if (k === 'layer') o.layer.push(v);
    else if (['plate', 'audio', 'out', 'grade'].includes(k)) o[k] = v;
    else if (['fps', 'w', 'h', 'from', 'to', 'grain', 'bloom', 'vignette', 'poster-frame', 'max-mb', 'lufs', 'tp'].includes(k)) {
      o[k] = Number(v);
      if (!Number.isFinite(o[k])) throw new Error(`--${k} must be a number`);
    } else throw new Error(`unknown option --${k}`);
  }
  return o;
}

// ---- process and temp hygiene -------------------------------------------------------------------
// Other tools on this machine run ffmpeg too, so nothing here ever kills by process name. The only
// processes this file stops are children it started itself, by the handle it got from spawn().
const liveChildren = new Set();
let tmpDir = null;
let keepTemp = false;

function cleanup() {
  for (const c of liveChildren) { try { c.kill(); } catch { /* already gone */ } }
  liveChildren.clear();
  if (tmpDir && !keepTemp) { try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* best effort */ } }
  tmpDir = null;
}
process.on('exit', cleanup);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(sig, () => { cleanup(); process.exit(130); });

// long render: async child so it can be tracked and stopped on a signal or a stall
function run(bin, args, { cwd, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const c = spawn(bin, args, { cwd, stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true });
    liveChildren.add(c);
    const timer = setTimeout(() => { c.stalled = true; c.kill(); }, timeoutMs);
    c.on('error', (e) => { clearTimeout(timer); liveChildren.delete(c); reject(e); });
    c.on('close', (code) => { clearTimeout(timer); liveChildren.delete(c); resolve({ status: code, stalled: !!c.stalled }); });
  });
}

// short helper calls (probe, measure, audio): synchronous, each with a hard timeout so none can linger
function ff(bin, args, opts = {}) {
  const r = spawnSync(bin, args, { encoding: 'utf8', maxBuffer: 1 << 28, windowsHide: true, timeout: 300000, ...opts });
  if (r.error) throw r.error;
  if (r.status !== 0 && !opts.allowFail) {
    throw new Error(`${bin} failed (${r.status})\n${bin} ${args.join(' ')}\n${(r.stderr || '').split('\n').slice(-25).join('\n')}`);
  }
  return r;
}

function frameRange(dir) {
  if (!fs.existsSync(dir)) throw new Error(`frame folder not found: ${dir}`);
  const idx = fs.readdirSync(dir).map((f) => /^f_(\d{5})\.png$/.exec(f)).filter(Boolean).map((m) => Number(m[1])).sort((a, b) => a - b);
  if (!idx.length) throw new Error(`no f_%05d.png frames in ${dir}`);
  return { min: idx[0], max: idx[idx.length - 1], set: new Set(idx) };
}

function probeImage(file) {
  const r = ff('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,pix_fmt', '-of', 'json', file]);
  return JSON.parse(r.stdout).streams[0];
}

const frameName = (n) => `f_${String(n).padStart(5, '0')}.png`;
const fwd = (p) => path.resolve(p).replace(/\\/g, '/');
const even = (n) => Math.max(2, Math.round(n / 2) * 2);

// ---------------------------------------------------------------- audio
function ebur128(file) {
  const r = ff('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const s = r.stderr.slice(r.stderr.lastIndexOf('Summary:'));
  const num = (re) => Number((re.exec(s) || [])[1]);
  return { I: num(/I:\s+(-?[\d.]+) LUFS/), LRA: num(/LRA:\s+(-?[\d.]+) LU/), TP: num(/Peak:\s+(-?[\d.]+) dBFS/) };
}

function loudnormJson(stderr) {
  const i = stderr.lastIndexOf('{');
  const j = stderr.lastIndexOf('}');
  return JSON.parse(stderr.slice(i, j + 1));
}

// Two-pass loudnorm (linear gain) followed by an oversampled limiter, then measured again. The WHOLE
// file is normalised, and --from/--to then cut a slice of the result: a one-second slice must not be
// pulled up to -14 on its own. If loudnorm cannot stay linear (it would pump) plain gain is used instead.
function normaliseAudio(src, dst, { lufs, tp }) {
  const head = ['-hide_banner', '-nostats', '-y', '-i', src];
  const limCeil = tp - 0.5; // alimiter is a sample-peak limiter: leave headroom, run it at 192 kHz
  const lim = 'aformat=channel_layouts=stereo,aresample=192000,alimiter=limit=' + Math.pow(10, limCeil / 20).toFixed(4) + ':level=false:attack=5:release=80,aresample=48000';
  const write = (af) => ff('ffmpeg', [...head, '-af', 'aformat=channel_layouts=stereo,' + af, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s24le', dst]);
  const vol = (d) => 'volume=' + d.toFixed(2) + 'dB';

  const m1 = loudnormJson(ff('ffmpeg', [...head, '-af', 'aformat=channel_layouts=stereo,loudnorm=I=' + lufs + ':TP=' + limCeil + ':LRA=11:print_format=json', '-f', 'null', '-']).stderr);
  console.log('audio in:   I ' + m1.input_i + ' LUFS   TP ' + m1.input_tp + ' dBTP   LRA ' + m1.input_lra + ' LU');
  if (!Number.isFinite(Number(m1.input_i))) throw new Error('audio is silent or too short to measure');
  let mode = 'loudnorm two-pass (linear) + limiter';
  const p2 = 'loudnorm=I=' + lufs + ':TP=' + limCeil + ':LRA=11:measured_I=' + m1.input_i + ':measured_TP=' + m1.input_tp + ':measured_LRA=' + m1.input_lra
    + ':measured_thresh=' + m1.input_thresh + ':offset=' + m1.target_offset + ':linear=true:print_format=json';
  const type = loudnormJson(write(p2 + ',' + lim).stderr).normalization_type;
  let gain = lufs - Number(m1.input_i);
  if (type !== 'linear') {
    mode = 'linear gain + limiter (loudnorm would have gone dynamic)';
    write(vol(gain) + ',' + lim);
  }
  let out = ebur128(dst);
  // the limiter can shave loudness: correct the gain from the measurement, in bounded steps
  for (let k = 0; k < 3 && Number.isFinite(out.I) && Math.abs(out.I - lufs) > 0.2; k++) {
    mode = 'linear gain + limiter (gain corrected after measuring)';
    gain += Math.max(-3, Math.min(3, lufs - out.I));
    write(vol(gain) + ',' + lim);
    out = ebur128(dst);
  }
  // a sample-peak limiter can leave an inter-sample over: the ceiling wins over the loudness target
  if (out.TP > tp) {
    write(vol(gain) + ',' + lim + ',' + vol(tp - out.TP - 0.1));
    out = ebur128(dst);
    mode += ', trimmed for true peak';
  }
  console.log('audio out:  I ' + out.I + ' LUFS   TP ' + out.TP + ' dBTP   LRA ' + out.LRA + ' LU   [' + mode + ']');
  if (out.TP > tp) console.log('WARNING: true peak ' + out.TP + ' dBTP is above ' + tp);
  if (!(Math.abs(out.I - lufs) <= 0.5)) console.log('WARNING: integrated loudness ' + out.I + ' is not within 0.5 LU of ' + lufs);
  return { in: m1, out, mode };
}

// ---------------------------------------------------------------- video graph
function buildGraph(o, plateInfo, layerInfos, idx, tmp) {
  const { w: W, h: H } = o;
  const g = [];
  const tripled = (src, dst) => `${src}split=3[${dst}a][${dst}b][${dst}c];[${dst}a][${dst}b][${dst}c]mergeplanes=0x001020:gbrp16le[${dst}]`;

  // plate -> 16-bit RGB at output size
  // zscale, not swscale: swscale resizes planar 16-bit RGB through an internal YUV step and shifts colour ~0.6%
  const zs = (filter, w = W, h = H) => `,zscale=w=${w}:h=${h}:filter=${filter}`;
  // Getting PNGs into gbrp16le exactly. Measured on this ffmpeg: swscale's 8->16-bit RGB conversion and its
  // gbrap16->gbrp16 conversion are both off by up to 0.5%, and zscale widens an alpha or gray plane by <<8
  // (255 -> 65280, so "opaque" would leak 0.4% of the plate). Plane shuffles (extractplanes/mergeplanes) and
  // zscale on planar RGB are exact (x257), so colour and alpha each travel as planar RGB.
  const is16 = (info) => /48|64|16/.test(info.pix_fmt);
  const hasAlpha = (info) => /^(rgba|bgra|argb|abgr|ya|gbrap|pal8)/.test(info.pix_fmt);
  const widen = (info, filter) => {
    const resize = info.width !== W || info.height !== H;
    if (is16(info)) return resize ? zs(filter) : '';
    return `,zscale=${resize ? `w=${W}:h=${H}:filter=${filter}:` : ''}rangein=full:range=full,format=gbrp16le`;
  };
  const p8 = (info) => (is16(info) ? '16le' : '');

  if (hasAlpha(plateInfo)) {   // a plate with an alpha channel: ignore the alpha, keep the colour exact
    g.push(`[0:v]format=gbrap${p8(plateInfo)},extractplanes=r+g+b[pr0][pg0][pb0];[pr0]fifo[pr];[pg0]fifo[pg];[pb0]fifo[pb]`);
    g.push(`[pg][pb][pr]mergeplanes=0x001020:gbrp${p8(plateInfo)}${widen(plateInfo, 'lanczos')},setsar=1[c0]`);
  } else g.push(`[0:v]format=gbrp${p8(plateInfo)}${widen(plateInfo, 'lanczos')},setsar=1[c0]`);

  // layers: straight alpha, out = plate*(1-a) + layer*a, done per plane at 16-bit by maskedmerge
  layerInfos.forEach((li, i) => {
    const n = i + 1, d = p8(li);
    // (the fifo filters matter: without them ffmpeg 4.3 stalls on a multi-output filter feeding a merge)
    if (is16(li)) {
      g.push(`[${n}:v]format=gbrap16le,extractplanes=r+g+b+a[lr${n}x][lg${n}x][lb${n}x][la${n}x];[lr${n}x]fifo[lr${n}];[lg${n}x]fifo[lg${n}];[lb${n}x]fifo[lb${n}];[la${n}x]fifo[la${n}]`);
      g.push(`[lg${n}][lb${n}][lr${n}]mergeplanes=0x001020:gbrp16le${widen(li, 'lanczos')},setsar=1[lrgb${n}]`);
    } else {
      // 8-bit: take alpha from packed rgba. Going through gbrap or yuva444p first turns alpha 128 into 129.
      g.push(`[${n}:v]format=rgba,split[lx${n}][ly${n}];[lx${n}]fifo,format=gbrp${widen(li, 'lanczos')},setsar=1[lrgb${n}];[ly${n}]fifo,format=rgba,extractplanes=a[la${n}]`);
    }
    g.push(`[la${n}]split=3[la${n}p][la${n}q][la${n}r];[la${n}p]fifo[la${n}a];[la${n}q]fifo[la${n}b];[la${n}r]fifo[la${n}c];[la${n}a][la${n}b][la${n}c]mergeplanes=0x001020:gbrp${d}${widen(li, 'bicubic')},setsar=1[lm${n}]`);
    g.push(`[c${n - 1}][lrgb${n}][lm${n}]maskedmerge[c${n}]`);
  });
  let cur = `c${layerInfos.length}`;

  // the one grade
  const grade = [];
  if (o.lut) grade.push(`lut3d=file=${o.lut}:interp=tetrahedral`);
  else {
    const gr = GRADES[o.grade];
    const cv = ['master', 'red', 'green', 'blue'].filter((k) => gr[k]).map((k) => `${k}='${gr[k]}'`);
    if (cv.length) grade.push(`curves=${cv.join(':')}`);
    if (gr.sat && gr.sat !== 1) {
      const s = gr.sat, lr = 0.2126, lg = 0.7152, lb = 0.0722, f = (x) => x.toFixed(5);
      grade.push(`colorchannelmixer=rr=${f(lr * (1 - s) + s)}:rg=${f(lg * (1 - s))}:rb=${f(lb * (1 - s))}:gr=${f(lr * (1 - s))}:gg=${f(lg * (1 - s) + s)}:gb=${f(lb * (1 - s))}:br=${f(lr * (1 - s))}:bg=${f(lg * (1 - s))}:bb=${f(lb * (1 - s) + s)}`);
    }
  }
  if (grade.length) { g.push(`[${cur}]${grade.join(',')},format=gbrp16le[gr]`); cur = 'gr'; }

  // halation / bloom: highlights only, warm, wide blur at quarter size, screened back
  if (o.bloom > 0) {
    const bw = even(W / 4), bh = even(H / 4), sigma = (W / 4) * 0.022;
    // screen(a,b) = a + (b - a*b), built from multiply, subtract and addition. ffmpeg 4.3's own 16-bit
    // "screen" blend overflows on dark pixels and its 16-bit "negate" is off by 255, so neither is used.
    const op = 0.55 * o.bloom, f = (x) => x.toFixed(4);
    g.push(`[${cur}]split=3[bm1][bm2][bm3]`);
    g.push(`[bm3]${zs('bilinear', bw, bh).slice(1)},curves=master='0/0 0.4/0 0.76/0 0.9/0.42 1/1',colorchannelmixer=rr=${f(op)}:gg=${f(0.86 * op)}:bb=${f(0.66 * op)},gblur=sigma=${sigma.toFixed(2)}:steps=3${zs('bicubic')},format=gbrp16le,split[bmb1][bmb2]`);
    // fifo on every branch: without them this three-blend diamond stalls ffmpeg 4.3's scheduler
    g.push('[bm1]fifo[bq1];[bm2]fifo[bq2];[bmb1]fifo[bqb1];[bmb2]fifo[bqb2]');
    g.push(`[bq1][bqb1]blend=all_mode=multiply[bmm]`);
    g.push(`[bqb2][bmm]blend=all_mode=subtract[bmd]`);
    g.push(`[bq2][bmd]blend=all_mode=addition[bl]`);
    cur = 'bl';
  }

  // vignette: 16-bit multiply map made once (see makeVignette)
  if (o.vignette > 0) {
    g.push(tripled(`[${idx.vig}:v]format=gray16le,`, 'vg'));
    g.push(`[${cur}][vg]blend=all_mode=multiply:shortest=1[vd]`);
    cur = 'vd';
  }

  // grain: monochrome, new every frame, softened a little so it reads as film grain not sensor noise
  if (o.grain > 0) {
    g.push(tripled(`color=c=0x808080:s=${W}x${H}:r=${o.fps},format=gray,noise=alls=56:allf=t+u:all_seed=7341,format=gray16le,gblur=sigma=0.62:steps=2,`, 'gn'));
    g.push(`[${cur}][gn]blend=all_mode=grainmerge:all_opacity=${(0.28 * o.grain).toFixed(4)}:shortest=1[gd]`);
    cur = 'gd';
  }

  // deliveries. RGB -> YUV with the BT.709 matrix (ffmpeg's default would be BT.601), dither on the 8-bit ones
  const z = (d) => `zscale=matrix=709:range=limited:dither=${d}`;
  g.push(`[${cur}]split=3[om][op][os]`);
  g.push(`[om]${z('none')},format=${o.masterPix}[vmaster]`);
  g.push(`[op]${z('error_diffusion')},format=yuv420p[vphone]`);
  g.push(`[os]trim=start_frame=${o.posterIndex}:end_frame=${o.posterIndex + 1},setpts=PTS-STARTPTS${o.poster16 ? ',format=rgb48be' : ',zscale=dither=error_diffusion,format=gbrp,format=rgb24'}[vposter]`);
  const file = path.join(tmp, 'graph.txt');
  fs.writeFileSync(file, g.join(';\n'));
  return file;
}

function makeVignette(o, tmp) {
  const { w: W, h: H } = o;
  // radial falloff from the centre: 1.0 in the middle, (1 - 0.32*strength) at the corners, smooth (r^2.4)
  const k = (0.32 * o.vignette).toFixed(4);
  const expr = `65535*(1-${k}*pow(hypot((X-${W / 2})/${W / 2}\\,(Y-${H / 2})/${H / 2})/1.41421\\,2.4))`;
  const out = path.join(tmp, 'vignette.png');
  ff('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=c=white:s=${W}x${H},format=gray16le,geq=lum='${expr}'`, '-frames:v', '1', '-pix_fmt', 'gray16be', out]);
  return out;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help || !o.plate || !o.out) {
    console.log('usage: node desktop/finish.mjs --plate <dir> [--layer <dir> ...] [--audio <wav>] --out <base>\n'
      + '       [--fps 30 --w 1080 --h 1920 --from N --to N --grade golden|neutral|warm|soft|file.cube\n'
      + '        --grain 0..1 --bloom 0..1 --vignette 0..1 --poster-frame N --max-mb 10 --lufs -14 --tp -1 --keep-temp]');
    process.exit(o.help ? 0 : 1);
  }
  const t0 = Date.now();
  const enc = ff('ffmpeg', ['-hide_banner', '-encoders']).stdout;
  const has = (e) => new RegExp(`\\s${e}\\s`).test(enc);
  if (!has('libx264')) throw new Error('this ffmpeg has no libx264 encoder');

  const pr = frameRange(o.plate);
  const from = o.from ?? pr.min;
  const to = o.to ?? pr.max;
  const count = to - from + 1;
  if (count < 1) throw new Error('--to must be >= --from');
  for (const [name, dir] of [['plate', o.plate], ...o.layer.map((l, i) => [`layer ${i + 1}`, l])]) {
    const r = frameRange(dir);
    const missing = [];
    for (let n = from; n <= to; n++) if (!r.set.has(n)) missing.push(n);
    if (missing.length) throw new Error(`${name} (${dir}) is missing ${missing.length} frame(s) in ${from}..${to}, first ${frameName(missing[0])}`);
  }
  const dur = count / o.fps;
  const plateInfo = probeImage(path.join(o.plate, frameName(from)));
  const layerInfos = o.layer.map((l) => probeImage(path.join(l, frameName(from))));
  console.log(`plate:  ${plateInfo.width}x${plateInfo.height} ${plateInfo.pix_fmt}  ${fwd(o.plate)}`);
  layerInfos.forEach((li, i) => {
    console.log(`layer${i + 1}: ${li.width}x${li.height} ${li.pix_fmt}  ${fwd(o.layer[i])}`);
    if (!/a|ya/.test(li.pix_fmt.replace(/^gbr|^rgb|^bgr/, ''))) console.log(`WARNING: layer ${i + 1} has no alpha channel (${li.pix_fmt}); it will cover the plate completely`);
  });
  console.log(`frames: ${from}..${to} (${count}) at ${o.fps} fps = ${dur.toFixed(3)} s, output ${o.w}x${o.h}`);

  const base = fwd(o.out).replace(/\.(mp4|mov)$/i, '');
  fs.mkdirSync(path.dirname(base), { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-finish-'));
  tmpDir = tmp;
  keepTemp = !!o['keep-temp'];

  // grade: a name, or a .cube copied next to the graph so no Windows drive colon ends up inside the filtergraph
  if (/\.cube$/i.test(o.grade)) {
    if (!fs.existsSync(o.grade)) throw new Error(`LUT not found: ${o.grade}`);
    fs.copyFileSync(o.grade, path.join(tmp, 'grade.cube'));
    o.lut = 'grade.cube';
  } else if (!GRADES[o.grade]) throw new Error(`unknown grade "${o.grade}" (use ${Object.keys(GRADES).join(', ')} or a .cube file)`);
  console.log(`grade:  ${o.grade}   bloom ${o.bloom}   vignette ${o.vignette}   grain ${o.grain}`);

  const proRes = has('prores_ks');
  const x265 = has('libx265');
  o.masterPix = proRes ? 'yuv422p10le' : 'yuv420p10le';
  o.posterIndex = Math.min(count - 1, Math.max(0, (o['poster-frame'] ?? Math.round(count * 0.84)) - (o['poster-frame'] !== undefined ? from : 0)));

  // audio first, so both files carry the identical normalised track
  let audio = null, loud = null;
  if (o.audio) {
    if (!fs.existsSync(o.audio)) throw new Error(`audio not found: ${o.audio}`);
    audio = path.join(tmp, 'audio.wav');
    loud = normaliseAudio(fwd(o.audio), audio, { lufs: o.lufs, tp: o.tp });
  } else console.log('audio:  none given, files will be silent');

  const seq = (dir) => ['-thread_queue_size', '1024', '-framerate', String(o.fps), '-start_number', String(from), '-t', dur.toFixed(6), '-i', `${fwd(dir)}/f_%05d.png`];
  const inputs = [...seq(o.plate)];
  o.layer.forEach((l) => inputs.push(...seq(l)));
  const idx = { vig: null, audio: null };
  let nIn = 1 + o.layer.length;
  if (o.vignette > 0) { inputs.push('-thread_queue_size', '1024', '-loop', '1', '-framerate', String(o.fps), '-i', makeVignette(o, tmp)); idx.vig = nIn++; }
  if (audio) { inputs.push('-thread_queue_size', '1024', '-ss', (from / o.fps).toFixed(6), '-i', audio); idx.audio = nIn++; }
  const graph = buildGraph(o, plateInfo, layerInfos, idx, tmp);

  const tags = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv'];
  const amap = audio ? ['-map', `${idx.audio}:a`, '-af', 'apad'] : [];   // pad short audio; -t ends it with the picture
  const n = ['-t', dur.toFixed(6)];   // per-stream end; -frames:v would close the file before the audio caught up
  const master = proRes ? `${base}_master.mov` : `${base}_master.mp4`;
  const phone = `${base}_phone.mp4`;
  const poster = `${base}_poster.png`;
  const masterV = proRes
    ? ['-c:v', 'prores_ks', '-profile:v', '3', '-vendor', 'apl0', '-pix_fmt', 'yuv422p10le']
    : x265
      ? ['-c:v', 'libx265', '-preset', 'slow', '-crf', '12', '-pix_fmt', 'yuv420p10le', '-tag:v', 'hvc1', '-x265-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709:range=limited']
      : ['-c:v', 'libx264', '-preset', 'slow', '-crf', '10', '-pix_fmt', 'yuv420p10le'];
  const masterA = audio ? (proRes ? ['-c:a', 'pcm_s24le'] : ['-c:a', 'aac', '-b:a', '320k']) : [];

  // phone: quality-targeted, with a rate ceiling worked out from the size budget
  const budgetKbps = Math.floor((o['max-mb'] * 0.93 * 8 * 1024) / dur) - (audio ? 192 : 0);
  const maxrate = Math.max(800, Math.min(14000, budgetKbps));
  const phoneV = (extra) => ['-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p', ...extra, '-movflags', '+faststart'];
  const phoneA = audio ? ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000'] : [];

  const args = ['-hide_banner', '-loglevel', 'warning', '-stats', '-y', ...inputs, '-filter_complex_script', 'graph.txt',
    '-map', '[vmaster]', ...amap, ...n, ...masterV, ...tags, ...masterA, ...(proRes ? ['-bsf:v', 'prores_metadata=color_primaries=bt709:color_trc=bt709:colorspace=bt709', '-movflags', '+write_colr'] : []), master,
    '-map', '[vphone]', ...amap, ...n, ...phoneV(['-crf', '17', '-maxrate', `${maxrate}k`, '-bufsize', `${maxrate}k`]), ...tags, ...phoneA, phone,
    '-map', '[vposter]', '-frames:v', '1', '-update', '1', poster];
  console.log(`render: 16-bit RGB pipeline -> ${proRes ? 'ProRes 422 HQ' : x265 ? 'x265 10-bit' : 'x264 10-bit'} + H.264 phone + poster`);
  // a stalled filtergraph should fail loudly, not hang: allow 30 s per frame plus two minutes
  const r = await run('ffmpeg', args, { cwd: tmp, timeoutMs: (120 + count * 30) * 1000 });
  if (r.stalled || r.status !== 0) {
    keepTemp = true;   // leave the graph behind for whoever debugs this
    throw new Error(r.stalled ? `ffmpeg render stalled and was stopped. Graph kept at ${graph}` : `ffmpeg render failed (${r.status}). Graph kept at ${graph}`);
  }

  // size guard: if the quality-targeted phone file is still over budget, redo it from the master at a fixed rate
  const mb = (f) => fs.statSync(f).size / 1048576;
  if (mb(phone) > o['max-mb']) {
    const kb = Math.max(600, Math.floor(budgetKbps * 0.9));
    console.log(`phone file is ${mb(phone).toFixed(2)} MB, over ${o['max-mb']} MB: re-encoding at ${kb} kb/s`);
    const tmpPhone = path.join(tmp, 'phone.mp4');
    ff('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', master, '-vf', 'zscale=dither=error_diffusion,format=yuv420p',
      ...phoneV(['-b:v', `${kb}k`, '-maxrate', `${kb}k`, '-bufsize', `${kb * 2}k`]), ...tags, ...phoneA, tmpPhone]);
    fs.copyFileSync(tmpPhone, phone);
    if (mb(phone) > o['max-mb']) console.log(`WARNING: phone file is still ${mb(phone).toFixed(2)} MB, over ${o['max-mb']} MB`);
  }

  const info = (f) => {
    const s = JSON.parse(ff('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,profile,pix_fmt,width,height,nb_frames,color_space,color_transfer,color_primaries,sample_rate:format=duration', '-of', 'json', f]).stdout);
    const v = s.streams.find((x) => x.width), a = s.streams.find((x) => x.sample_rate);
    return `${v.codec_name}${v.profile ? ' ' + v.profile : ''} ${v.pix_fmt} ${v.width}x${v.height} ${v.nb_frames} frames ${v.color_space}/${v.color_transfer}/${v.color_primaries}`
      + (a ? `, ${a.codec_name} ${a.sample_rate} Hz` : ', no audio') + `, ${Number(s.format.duration).toFixed(3)} s, ${mb(f).toFixed(2)} MB`;
  };
  console.log(`master: ${master}\n        ${info(master)}`);
  console.log(`phone:  ${phone}\n        ${info(phone)}`);
  console.log(`poster: ${poster} (frame ${from + o.posterIndex})`);
  if (audio) {
    for (const f of [master, phone]) {
      const m = ebur128(f);
      console.log(`loudness ${path.basename(f)}: I ${m.I} LUFS, true peak ${m.TP} dBTP, LRA ${m.LRA} LU` + (dur < 3 ? '  (a slice this short cannot be judged against the target)' : ''));
      if (m.TP > o.tp) console.log(`WARNING: ${path.basename(f)} true peak ${m.TP} dBTP is above ${o.tp}`);
    }
  }
  if (o['keep-temp']) console.log(`temp kept: ${tmp}`);
  console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return { master, phone, poster, loud };
}

try {
  await main();
} catch (e) {
  console.error(`finish: ${e.message}`);
  process.exit(1);
}
