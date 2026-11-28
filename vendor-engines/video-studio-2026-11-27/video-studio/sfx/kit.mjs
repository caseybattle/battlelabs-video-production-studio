// Builds the SFX kit: node sfx/kit.mjs
// Every sound is fetched or rendered from a fixed recipe into sfx/files/<id>.wav (48 kHz), then its duration and peak
// time are MEASURED by sfx/peaks.py (real-sfx's analyser: the loudest 20 ms window, the point mix.py anchors on) and
// written to sfx/kit.json. Nothing in kit.json is typed by hand except source, licence and what the sound is for.
// Re-run after changing RECIPES; the result is deterministic.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const FILES = path.join(DIR, 'files');
const HOME = os.homedir();
const UISFX = path.join(HOME, '.claude/skills/real-sfx-full/vendor/node_modules/uisfx/sounds');
const MEDIA = path.join(HOME, '.claude/skills/media-use/audio/assets/sfx');
const EARSHOT_PY = path.join(HOME, 'earshot/.venv/Scripts/python.exe');
const SR = 48000;

const UISFX_LIC = 'CC0-1.0 (uisfx 0.4.0 LICENSE-AUDIO; code MIT)';
const PIXABAY_LIC = 'Pixabay Content License (per media-use CREDITS.md; no per-file source URL; do not redistribute the raw file)';
const EARSHOT_LIC = 'own render of earshot 0.x bank recipe (code MIT, Leon Lin); output is our own work';

// role = the real-sfx mix.py role (sets its default level); made = code (synthesised) | recorded | unknown
const RECIPES = [
  { id: 'whoosh-soft', role: 'whoosh', made: 'code', earshot: 'swipe/glide', note: 'soft air swipe for a gentle move or cut' },
  { id: 'whoosh-fast', role: 'whoosh', made: 'code', earshot: 'whoosh_fast/crisp', note: 'fast crisp pass for a whip or hard cut' },
  { id: 'whoosh-big', role: 'whoosh', made: 'code', earshot: 'whoosh_big/swell', note: 'long swell into a reveal' },
  { id: 'whoosh-air', role: 'whoosh', made: 'unknown', media: 'whoosh.mp3', note: 'bundled media-use whoosh' },
  { id: 'hit-cut', role: 'hit', made: 'code', earshot: 'cut_hit/punch', note: 'short punchy cut hit' },
  { id: 'hit-deep', role: 'hit', made: 'code', earshot: 'pro_impact/deep', note: 'deep impact for a title landing' },
  { id: 'hit-bass', role: 'hit', made: 'unknown', media: 'impact-bass-1.mp3', note: 'bundled media-use bass impact' },
  { id: 'riser-short', role: 'riser', made: 'code', earshot: 'riser/dark', note: '1 s dark riser into a hit' },
  { id: 'riser-build', role: 'riser', made: 'unknown', media: 'riser.mp3', note: 'bundled media-use long riser (peaks late)' },
  { id: 'pop-soft', role: 'pop', made: 'code', earshot: 'ui_pop/soft', note: 'rounded mid pop for an element arriving' },
  { id: 'pop-ui', role: 'pop', made: 'code', uisfx: 'soft/select', note: 'uisfx select (synthesised CC0 pack)' },
  { id: 'tick-soft', role: 'click', made: 'code', earshot: 'tap/soft', note: 'soft tock for a counter or caption step' },
  { id: 'tick-ui', role: 'click', made: 'code', uisfx: 'minimal/toggle-on', note: 'uisfx toggle tick' },
  { id: 'chime-success', role: 'chime', made: 'code', uisfx: 'soft/success', note: 'uisfx success chime' },
  { id: 'room-tone', role: 'ambience', made: 'code', synth: 'roomTone', loop: true, note: 'low brown-noise room tone, loops to the end of its shot' },
  { id: 'wordpop-pop', role: 'pop', made: 'code', synth: 'wordPopFound', brand: 'word-pop', note: 'Word Pop sonic pop (brand asset): the sound of making a word' },
  // added 2026-11-19: append only, so no existing sound moves
  { id: 'wordpop-win', role: 'chime', made: 'code', synth: 'wordPopWin', brand: 'word-pop', note: 'Word Pop win sound (sWin): level complete, chain, bonus word' },
  { id: 'wordpop-pop-2', role: 'pop', made: 'code', synth: 'wordPopFound', combo: 2, brand: 'word-pop', note: 'Word Pop combo pop, second quick find (sFound(2), a semitone above wordpop-pop)' },
  { id: 'wordpop-pop-3', role: 'pop', made: 'code', synth: 'wordPopFound', combo: 3, brand: 'word-pop', note: 'Word Pop combo pop, third quick find (sFound(3))' },
  // recorded (CC0, Freesound previews via Openverse, kept in sfx/sources/): trim [start, end] s, peak-normalised to -1 dBFS
  { id: 'kettle-rumble', role: 'ambience', made: 'recorded', loop: true, rec: { file: 'freesound-212179-owlstorm-kettle-boil.mp3', start: 99.0, end: 105.5, xfade: 0.5 },
    url: 'https://freesound.org/people/OwlStorm/sounds/212179/', by: 'OwlStorm, "Kettle Boil"', note: 'electric kettle rumbling just before the boil; 6 s seamless loop (0.5 s crossfade), loops to the end of its shot' },
  { id: 'leaves-glass', role: 'foley', made: 'recorded', rec: { file: 'freesound-235278-godowan-seeds-cristal-jar-4.mp3', start: 0.0, end: 1.418 },
    url: 'https://freesound.org/people/Godowan/sounds/235278/', by: 'Godowan, "seeds (cristal jar)4.wav"', note: 'small dry pieces landing in a glass jar (recorded with seeds; stands for dry tea leaves into a glass)' },
  { id: 'pour-water-glass', role: 'foley', made: 'recorded', rec: { file: 'freesound-539949-adrianoanjos-filling-glass-of-water.mp3', start: 0.7, end: 4.1, fadeOut: 0.35 },
    url: 'https://freesound.org/people/AdrianoAnjos/sounds/539949/', by: 'AdrianoAnjos, "Filling glass of water"', note: '3.4 s pour into a glass; the fill resonance rises about 850 -> 2000 Hz as it fills' },
  { id: 'steam-hiss', role: 'foley', made: 'recorded', rec: { file: 'freesound-569449-justineou-steam.mp3', start: 1.914, end: 3.051 },
    url: 'https://freesound.org/people/JustineOu/sounds/569449/', by: 'JustineOu, "steam.wav"', note: 'short soft steam release (earshot find trim)' },
  { id: 'glass-on-stone', role: 'foley', made: 'recorded', rec: { file: 'freesound-449204-adrianoanjos-glass-cup-down-on-granite.mp3', start: 0.165, end: 0.62 },
    url: 'https://freesound.org/people/AdrianoAnjos/sounds/449204/', by: 'AdrianoAnjos, "putting glass cup down on granite"', note: 'a glass cup set down on a granite counter, one knock' },
  // added 2026-11-21 for a gaming explainer (Freesound CC0 previews, licence read on each page 2026-11-21): append only
  { id: 'coins-drop', role: 'foley', made: 'recorded', rec: { file: 'freesound-435780-kinglseyzissou.mp3', start: 0.08, end: 1.2, fadeOut: 0.08 },
    url: 'https://freesound.org/people/kinglseyzissou/sounds/435780/', by: 'kinglseyzissou, "coin drop into coins"', note: 'a coin dropping onto a pile of coins' },
  { id: 'coins-pile', role: 'foley', made: 'recorded', rec: { file: 'freesound-684167-akkingstudio.mp3', start: 0.3, end: 0.69, fadeOut: 0.08 },
    url: 'https://freesound.org/people/AKkingStudio/sounds/684167/', by: 'AKkingStudio, "Coins Falling Into Pile"', note: 'short burst of coins landing on a pile' },
  { id: 'cash-register', role: 'chime', made: 'recorded', rec: { file: 'freesound-542568-sidequesting.mp3', start: 4.5, end: 6.2, fadeOut: 0.08 },
    url: 'https://freesound.org/people/sidequesting/sounds/542568/', by: 'sidequesting, "cash register.wav"', note: 'mechanical cash register drawer and bell' },
  { id: 'bills-flip', role: 'foley', made: 'recorded', rec: { file: 'freesound-40952-hopflog.mp3', start: 0.25, end: 2.0, fadeOut: 0.08 },
    url: 'https://freesound.org/people/hopflog/sounds/40952/', by: 'hopflog, "dollar bills flipping counting.wav"', note: 'paper bills flipped fast (counting)' },
  { id: 'bills-count', role: 'foley', made: 'recorded', rec: { file: 'freesound-565513-visionear.mp3', start: 2.0, end: 3.4, fadeOut: 0.08 },
    url: 'https://freesound.org/people/visionear/sounds/565513/', by: 'visionear, "Counting money handling US dollars Bills"', note: 'handling and counting paper bills' },
  { id: 'stamp-thump', role: 'hit', made: 'recorded', rec: { file: 'freesound-470710-i-fekry.mp3', start: 0.45, end: 1.0, fadeOut: 0.08 },
    url: 'https://freesound.org/people/I.fekry/sounds/470710/', by: 'I.fekry, "traditional stamp.wav"', note: 'one rubber stamp hit on paper' },
  { id: 'stamp-thump-2', role: 'hit', made: 'recorded', rec: { file: 'freesound-448474-eddies2000.mp3', start: 0.95, end: 1.5, fadeOut: 0.08 },
    url: 'https://freesound.org/people/eddies2000/sounds/448474/', by: 'eddies2000, "es-stamp.wav"', note: 'a second rubber stamp take' },
  { id: 'siren-distant', role: 'foley', made: 'recorded', rec: { file: 'freesound-802079-tuneseeker.mp3', start: 8.0, end: 14.0, fadeOut: 0.08 },
    url: 'https://freesound.org/people/TuneSeeker/sounds/802079/', by: 'TuneSeeker, "Distant police siren"', note: 'a distant police siren, 6 s' },
  { id: 'siren-short', role: 'foley', made: 'recorded', rec: { file: 'freesound-802079-tuneseeker.mp3', start: 10.4, end: 13.4, fadeIn: 0.35, fadeOut: 0.3 },
    url: 'https://freesound.org/people/TuneSeeker/sounds/802079/', by: 'TuneSeeker, "Distant police siren"', note: 'the same distant siren, 3 s from just before its swell, faded in: peaks about 1 s in, so it lands on a short shot without bleeding into the one before' },
  { id: 'bag-drop', role: 'foley', made: 'recorded', rec: { file: 'freesound-438988-vintage2005.mp3', start: 1.0, end: 2.0, fadeOut: 0.08 },
    url: 'https://freesound.org/people/vintage2005/sounds/438988/', by: 'vintage2005, "Large duffel bag drop"', note: 'a heavy duffel bag set down' },
  { id: 'zipper', role: 'foley', made: 'recorded', rec: { file: 'freesound-212180-owlstorm.mp3', start: 5.2, end: 6.5, fadeOut: 0.08 },
    url: 'https://freesound.org/people/OwlStorm/sounds/212180/', by: 'OwlStorm, "Bag Zipper"', note: 'a bag zipper pulled' },
  { id: 'wood-creak', role: 'foley', made: 'recorded', rec: { file: 'freesound-248258-stondi.mp3', start: 0.0, end: 1.6, fadeOut: 0.08 },
    url: 'https://freesound.org/people/stondi/sounds/248258/', by: 'stondi, "floorboards creaking"', note: 'old floorboards creaking' },
  { id: 'wood-creak-2', role: 'foley', made: 'recorded', rec: { file: 'freesound-506665-rudmer_rotteveel.mp3', start: 0.0, end: 0.9, fadeOut: 0.08 },
    url: 'https://freesound.org/people/Rudmer_Rotteveel/sounds/506665/', by: 'Rudmer_Rotteveel, "Wood Creak Single V10"', note: 'a single wood creak' },
  { id: 'atm-beep', role: 'click', made: 'recorded', rec: { file: 'freesound-637157-kyles.mp3', start: 0.0, end: 0.25, fadeOut: 0.08 },
    url: 'https://freesound.org/people/kyles/sounds/637157/', by: 'kyles, "atm cash machine beep.flac"', note: 'one ATM key beep' },
  { id: 'vault-dial', role: 'foley', made: 'recorded', rec: { file: 'freesound-678254-pixeliota.mp3', start: 0.3, end: 1.7, fadeOut: 0.08 },
    url: 'https://freesound.org/people/Pixeliota/sounds/678254/', by: 'Pixeliota, "Bank Vault Combination Lock Sound - V6"', note: 'combination dial clicks' },
  { id: 'lock-clunk', role: 'hit', made: 'recorded', rec: { file: 'freesound-734641-vrymaa.mp3', start: 0.8, end: 1.6, fadeOut: 0.08 },
    url: 'https://freesound.org/people/Vrymaa/sounds/734641/', by: 'Vrymaa, "Lock - strong door"', note: 'a heavy lock bolt clunk' },
  { id: 'cuffs-lock', role: 'foley', made: 'recorded', rec: { file: 'freesound-666604-mbytemama93.mp3', start: 5.3, end: 6.3, fadeOut: 0.08 },
    url: 'https://freesound.org/people/Mbytemama93/sounds/666604/', by: 'Mbytemama93, "cuffs locking.mp3"', note: 'handcuffs ratcheting shut' },
  // added 2026-11-22 (gaming explainer v4): append only, so no existing sound moves. siren-short reads as wind/whoosh to earshot
  // (police siren z +2.6, no AudioSet siren class); siren-police reads as one (the shipped 10.2-12.7 s trim: z +4.8, AudioSet Siren 0.71).
  { id: 'siren-police', role: 'foley', made: 'recorded', rec: { file: 'freesound-156869-multimax2121-police-siren.mp3', start: 10.2, end: 12.7, fadeIn: 0.25, fadeOut: 0.3 },
    url: 'https://freesound.org/people/MultiMax2121/sounds/156869/', by: 'MultiMax2121, "Police siren.mp3"', lic: 'CC0 1.0 (Freesound page checked 2026-11-22); no attribution required',
    note: 'a close police siren wail, 2.5 s, faded in and out; peaks about 1.2 s in' },
  { id: 'riser-tension', role: 'riser', made: 'code', earshot: 'riser/tension', note: '2.8 s tension riser that peaks at its end (earshot: rising riser z +4.3; riser-short reads as a whoosh)' },
];
const SOURCES = path.join(DIR, 'sources');
const CC0_LIC = 'CC0 1.0 (Freesound page checked 2026-11-19); no attribution required';

// ---------- tiny WAV writer + code-made sounds ----------
export function writeWav(file, samples, sr = SR) {
  const n = samples.length, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), 44 + i * 2);
  fs.writeFileSync(file, buf);
}

// WebAudio tone() from word-pop/www/index.html, rendered offline: oscillator gain setValueAtTime(v) then
// exponentialRampToValueAtTime(.001, t+d), frequency ramp f -> f*slide when slide, stop at t+d+.02.
export function webTone(out, { f, d = 0.08, type = 'sine', v = 0.12, when = 0, slide = 0 }, sr = SR) {
  const t0 = Math.round(when * sr), n = Math.round((d + 0.02) * sr);
  let phase = 0;
  for (let i = 0; i < n && t0 + i < out.length; i++) {
    const t = i / sr;
    const freq = slide && t <= d ? f * Math.pow(slide, t / d) : slide ? f * slide : f;
    const g = t <= d ? v * Math.pow(0.001 / v, t / d) : 0.001;
    const p = phase / (2 * Math.PI);
    const w = type === 'sine' ? Math.sin(phase) : type === 'triangle' ? (2 / Math.PI) * Math.asin(Math.sin(phase))
      : type === 'square' ? (Math.sin(phase) >= 0 ? 1 : -1) : 2 * (p - Math.floor(p + 0.5));
    out[t0 + i] += g * w;
    phase += 2 * Math.PI * freq / sr;
  }
}

const SYNTH = {
  // sFound(c) in word-pop/www/index.html: b = 2^(min(c,6)/12); [523,659,784,1047].forEach((f,i) => tone(f*b, .3, 'sine', .12, i*.065)).
  // Called with c = G.combo when a word is made (line ~1307, onWord -> burst + sFound(G.combo)); c = 1 is the first word of a chain.
  wordPopFound(c = 1) {
    const b = Math.pow(2, Math.min(c, 6) / 12);
    const out = new Float64Array(Math.round((3 * 0.065 + 0.32 + 0.05) * SR));
    [523, 659, 784, 1047].forEach((f, i) => webTone(out, { f: f * b, d: 0.3, type: 'sine', v: 0.12, when: i * 0.065 }));
    return out;
  },
  // sWin() in word-pop/www/index.html: [523,659,784,1047,1319,1568].forEach((f,i) => tone(f, .4, 'triangle', .1, i*.08)).
  wordPopWin() {
    const out = new Float64Array(Math.round((5 * 0.08 + 0.42 + 0.05) * SR));
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => webTone(out, { f, d: 0.4, type: 'triangle', v: 0.1, when: i * 0.08 }));
    return out;
  },
  // Brown noise (integrated white, seeded) through a one-pole low-pass at ~300 Hz, 6 s, 0.5 s fades. Code-made.
  roomTone() {
    let seed = 7; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    // a seamless 6 s loop: 6.5 s of noise, the last 0.5 s crossfaded (equal power) into the head, as recTake does.
    // It had 0.5 s fades baked in at both ends, so a bed looped past 6 s dipped to silence at every seam.
    const n = 6 * SR, k = SR / 2, x = new Float64Array(n + k), a = Math.exp(-2 * Math.PI * 300 / SR);
    let brown = 0, lp = 0;
    for (let i = 0; i < n + k; i++) { brown = 0.998 * brown + (rnd() * 2 - 1) * 0.05; lp = a * lp + (1 - a) * brown; x[i] = lp; }
    const out = x.slice(0, n);
    for (let i = 0; i < k; i++) { const t = i / k; out[i] = x[i] * Math.sin(t * Math.PI / 2) + x[n + i] * Math.cos(t * Math.PI / 2); }
    const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    return out.map((v) => (v / peak) * 0.1);
  },
};

// ---------- build ----------
const run = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 << 20 }); if (r.status !== 0) throw new Error(`${path.basename(cmd)} ${args.slice(0, 4).join(' ')} failed: ${(r.stderr || '').slice(-600)}`); return r.stdout; };
const toWav = (src, dst) => run('ffmpeg', ['-v', 'error', '-y', '-i', src, '-ar', String(SR), '-c:a', 'pcm_s16le', dst]);

// A recorded take: decode mono 48 kHz, trim, 5 ms fade in, fade out (or an equal-power loop crossfade), peak -1 dBFS.
function recTake({ file, start, end, fadeIn = 0.005, fadeOut = 0.1, xfade = 0 }) {
  const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', path.join(SOURCES, file), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 256 << 20 }).stdout;
  const all = new Float32Array(raw.buffer, raw.byteOffset, raw.length >> 2);
  const x = Float64Array.from(all.subarray(Math.round(start * SR), Math.round(end * SR)));
  let y;
  if (xfade) { // loop: the last xfade s are crossfaded into the head, so end -> start is continuous
    const k = Math.round(xfade * SR); y = x.slice(0, x.length - k);
    for (let i = 0; i < k; i++) { const a = i / k; y[i] = x[i] * Math.sin(a * Math.PI / 2) + x[x.length - k + i] * Math.cos(a * Math.PI / 2); }
  } else {
    y = x; const fi = Math.round(fadeIn * SR), fo = Math.round(fadeOut * SR);
    for (let i = 0; i < fi; i++) y[i] *= i / fi;
    for (let i = 0; i < fo; i++) y[y.length - 1 - i] *= i / fo;
  }
  const pk = y.reduce((m, v) => Math.max(m, Math.abs(v)), 0), g = Math.pow(10, -1 / 20) / pk;
  return y.map((v) => v * g);
}

function main() {
  fs.mkdirSync(FILES, { recursive: true });
  const entries = [];
  for (const r of RECIPES) {
    const file = path.join(FILES, `${r.id}.wav`);
    let source, licence;
    if (r.earshot) {
      run(EARSHOT_PY, ['-I', '-m', 'earshot', 'sfx', 'render', r.earshot, '-o', file, '--sr', String(SR)]);
      source = `earshot sfx render ${r.earshot} (default seed and knobs, peak -1 dBFS)`; licence = EARSHOT_LIC;
    } else if (r.uisfx) {
      toWav(path.join(UISFX, `${r.uisfx}.mp3`), file);
      source = `uisfx 0.4.0 sounds/${r.uisfx}.mp3 (bundled with the real-sfx skill)`; licence = UISFX_LIC;
    } else if (r.media) {
      toWav(path.join(MEDIA, r.media), file);
      source = `media-use skill bundled sfx ${r.media} (Pixabay)`; licence = PIXABAY_LIC;
    } else if (r.rec) {
      writeWav(file, recTake(r.rec));
      source = `${r.url} (${r.by}; Freesound HQ preview via Openverse, sfx/sources/${r.rec.file}, trim ${r.rec.start}-${r.rec.end} s${r.rec.xfade ? `, ${r.rec.xfade} s loop crossfade` : ''})`;
      licence = r.lic || CC0_LIC;
    } else {
      writeWav(file, SYNTH[r.synth](r.combo));
      const c = r.combo ?? 1;
      source = r.synth === 'wordPopFound'
        ? `shipped Word Pop build: word-pop/www/index.html, function sFound(c) via tone(), c = ${c}${c === 1 ? ' (first word made)' : ` (combo ${c})`}; rendered offline by sfx/kit.mjs SYNTH.wordPopFound`
        : r.synth === 'wordPopWin'
          ? 'shipped Word Pop build: word-pop/www/index.html, function sWin() via tone(); rendered offline by sfx/kit.mjs SYNTH.wordPopWin'
          : `code-made by sfx/kit.mjs SYNTH.${r.synth}`;
      licence = r.brand === 'word-pop' ? 'own work (Casey Battle, Word Pop)' : 'own work';
    }
    entries.push({ r, file, source, licence });
  }
  const m = JSON.parse(run('python', ['-I', path.join(DIR, 'peaks.py'), ...entries.map((e) => e.file)]));
  const sounds = entries.map(({ r, file, source, licence }) => ({
    id: r.id, file: `files/${r.id}.wav`, role: r.role, made: r.made,
    duration_s: m[file].duration, peak_s: m[file].peak_time, peak_dbfs: m[file].peak_db,
    ...(r.loop ? { loop: true } : {}), ...(r.brand ? { brand: r.brand } : {}),
    source, licence, note: r.note,
  }));
  fs.writeFileSync(path.join(DIR, 'kit.json'), JSON.stringify({
    _doc: 'SFX kit. Spec cues are id@offset: the sound\'s peak_s lands offset seconds after shot start (loop sounds start there instead and loop to the shot end). peak_s/duration_s/peak_dbfs are measured by sfx/peaks.py; regenerate with node sfx/kit.mjs.',
    sample_rate: SR, sounds,
  }, null, 2) + '\n');
  for (const s of sounds) console.log(`${s.id.padEnd(14)} ${s.made.padEnd(8)} dur ${String(s.duration_s).padEnd(6)} peak ${String(s.peak_s).padEnd(6)} ${s.peak_dbfs} dBFS`);
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) main();
