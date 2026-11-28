// Makes and registers the audio example's media (a tooling test: neutral placeholder words only).
//   node examples/audio/make-media.mjs
// bed-pad-test   8 s code-made pad (Cmaj7 Am7 Fmaj7 G, one bar each at 120 bpm), written by this script
// vo-test-01     edge-tts en-US-GuyNeural (free Microsoft online voice, already used on this machine)
// vo-test-01-words  word timestamps: faster-whisper via qa/audio.py words (phrase starts snapped to the speech onset)
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeWav } from '../../sfx/kit.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const MEDIA = path.join(HERE, 'media');
const LINE = 'This is a placeholder line. Every sound lands on its mark.';
const run = (cmd, args) => { const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: ROOT }); if (r.status !== 0) { console.error(`make-media: ${cmd} ${args[0]} failed`); process.exit(1); } };

// pad: 3 sine partials per note, 0.35 s attack, 0.6 s release per bar, gentle level (the mix sets the real level)
const SR = 48000, BAR = 2, chords = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67]];
const out = new Float64Array(SR * BAR * chords.length);
chords.forEach((ch, b) => {
  for (const midi of ch) {
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    for (let i = 0; i < SR * (BAR + 0.6) && b * BAR * SR + i < out.length; i++) {
      const t = i / SR, env = Math.min(1, t / 0.35) * (t > BAR ? Math.max(0, 1 - (t - BAR) / 0.6) : 1);
      out[b * BAR * SR + i] += env * 0.05 * (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t) + 0.1 * Math.sin(6 * Math.PI * f * t));
    }
  }
});
for (let i = 0; i < out.length; i++) out[i] *= Math.min(1, (out.length - 1 - i) / (0.5 * SR)); // fade the tail
writeWav(path.join(MEDIA, 'bed-pad-test.wav'), out, SR);

run('python', ['-m', 'edge_tts', '-v', 'en-US-GuyNeural', '-t', LINE, '--write-media', path.join(MEDIA, 'vo-test-01.mp3')]);
run('ffmpeg', ['-v', 'error', '-y', '-i', path.join(MEDIA, 'vo-test-01.mp3'), '-ar', '48000', '-ac', '1', path.join(MEDIA, 'vo-test-01.wav')]);
run('python', ['qa/audio.py', 'words', path.join(MEDIA, 'vo-test-01.wav'), path.join(MEDIA, 'vo-test-01.words.json')]);

const add = (id, file, source, licence) => run(process.execPath, ['assets.mjs', 'add', id, path.join(MEDIA, file), '--source', source, '--licence', licence]);
add('bed-pad-test', 'bed-pad-test.wav', 'code-made by examples/audio/make-media.mjs (sine pad, Cmaj7 Am7 Fmaj7 G)', 'own work');
add('vo-test-01', 'vo-test-01.wav', `edge-tts en-US-GuyNeural, text: "${LINE}"`, 'Microsoft Edge online TTS output; placeholder for tooling tests only');
add('vo-test-01-words', 'vo-test-01.words.json', 'qa/audio.py words (faster-whisper base.en) on vo-test-01', 'own work');
