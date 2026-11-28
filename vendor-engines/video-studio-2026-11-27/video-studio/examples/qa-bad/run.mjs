// Proves the QA checks can fail: node examples/qa-bad/run.mjs [case ...]
// Each case is a deliberately bad variant of examples/audio (a changed spec, a broken copy of its export, or a small
// build of its own); qa.mjs runs only the check under test and the case passes when the expected grade and words
// appear in that REVIEW.md. Needs examples/audio built first (--stage final). Exit 1 if any case does not fail as expected.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const SRC = path.join(ROOT, 'examples', 'audio', 'out', 'word-pop-candy');
const base = () => YAML.parse(fs.readFileSync(path.join(ROOT, 'examples', 'audio', 'spec.yaml'), 'utf8'));
const run = (cmd, args) => spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
const ff = (args) => { const r = run('ffmpeg', ['-v', 'error', '-y', ...args]); if (r.status !== 0) throw new Error(r.stderr); };
const MEDIA = path.join(HERE, 'media');

// a broken copy of the audio example's export: 6 dB hot / a flash frame, a black stretch, a silent stretch and the caption band painted over
function badExport(kind) {
  fs.mkdirSync(MEDIA, { recursive: true });
  // hot: float PCM in a .mov, so the +6 dB is not clipped away by an encoder
  const out = path.join(MEDIA, kind === 'hot' ? 'hot.mov' : `${kind}.mp4`), src = path.join(SRC, 'final.mp4');
  if (kind === 'hot') ff(['-i', src, '-c:v', 'copy', '-af', 'volume=6dB', '-c:a', 'pcm_f32le', out]);
  else ff(['-i', src, '-vf', "drawbox=x=0:y=ih*0.52:w=iw:h=ih*0.24:color=0xF2C6EC:t=fill,drawbox=x=0:y=0:w=iw:h=ih:color=white:t=fill:enable='eq(n,105)',drawbox=x=0:y=0:w=iw:h=ih:color=black:t=fill:enable='between(t,1.0,1.3)'",
    '-af', "volume=0:enable='between(t,4.5,6.0)'", '-c:v', 'libx264', '-crf', '20', '-c:a', 'aac', out]);
  return out;
}

const CASES = {
  'cue-5f': { qa: ['cue-sync'], edit: (s) => { s.shots[1].sound[1] = 'pop-soft@0.7667'; }, expect: [/P1 .*s02 pop-soft.*5\.0 frames/] },
  'loud-hot': { qa: ['loudness'], video: () => badExport('hot'), expect: [/P1 .*LUFS, \+[56]\.\d LU off/, /P0 .*true peak .*the export clips/] },
  'policy': {
    qa: ['policy-gate'],
    setup: () => {
      fs.mkdirSync(MEDIA, { recursive: true });
      const clip = path.join(MEDIA, 'gameplay-test.mp4');
      ff(['-f', 'lavfi', '-i', 'testsrc2=s=540x960:d=2:r=30', '-pix_fmt', 'yuv420p', clip]);
      const r = run(process.execPath, ['assets.mjs', 'add', 'qa-bad-gameplay', clip, '--source', 'qa-bad test fixture (lavfi testsrc2), not real gameplay', '--licence', 'own work', '--gameplay', 'yes']);
      if (r.status !== 0) throw new Error(r.stderr);
    },
    edit: (s) => { s.shots[0].content = { plate: 'qa-bad-gameplay', block: 'title-card', vars: { title: 'Only 1% can solve this', kicker: 'Download now' } }; },
    expect: [/P0 .*gameplay plate without a shipped-build source and a level id/, /P0 .*reads as a claim/, /P0 .*fake UI/],
  },
  'hook-late': { qa: ['hook-check'], edit: (s) => { s.hook.text = 'Second Beat'; }, expect: [/P1 .*hook text appears at 4\.\d+ s, after proposition_by_s 2/] },
  'loop': { qa: ['loop-match'], edit: (s) => { s.output.loop = true; }, expect: [/P1 .*last frame differs from the first/] },
  'asr': { qa: ['asr'], edit: (s) => { s.audio.vo.script = 'This is a different line. Every sound lands on its mark.'; }, expect: [/P1 .*script "different" vs heard "placeholder"/] },
  'vo-shift': { qa: ['captions'], edit: (s) => { s.audio.vo.at_s = 1.2; }, expect: [/P1 .*speech in the export is -?\d+ ms off the word timestamps/] },
  'brand': { qa: ['brand-timing'], edit: (s) => { s.brand.first_by_s = 1; s.brand.max_screen_pct = 10; }, expect: [/P1 .*first brand at 2 s, after brand.first_by_s 1/, /P1 .*on screen 25% of the runtime, over 10%/] },
  'broken-export': { qa: ['pop-hunt', 'black-silence', 'presence'], video: () => badExport('broken'), expect: [/P1 t=0:03\.[45] .*frame jump/, /P1 t=0:01\.0 .*black for 0\.[23]/, /P1 t=0:04\.[56] .*silent/, /P1 .*no visible change in the caption band/] },
  // its own small build: three huge slammed words over a text line (stills stage compiles the project QA reads)
  'text-cover': {
    qa: ['text-cover'], own: true,
    spec: () => ({ goal: 'QA failure test: text covers too much of the frame', output: { ratio: '9:16', fps: 30, length_s: 2 }, look: { preset: 'word-pop-candy' },
      shots: [{ id: 's01', t: [0, 2], content: { block: 'text-slam', vars: { say: 'HUGE TEXT HERE' } }, text: { say: 'Placeholder line rises here and keeps on going right across the frame', style: 'kinetic-rise' } }] }),
    expect: [/P1 .*text covers \d+% of the frame/],
  },
};

let bad = 0;
for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CASES)) {
  const c = CASES[name], dir = path.join(HERE, name);
  fs.mkdirSync(dir, { recursive: true });
  c.setup?.();
  const spec = c.own ? c.spec() : base();
  c.edit?.(spec);
  spec.qa = c.qa;
  const specFile = path.join(dir, 'spec.yaml');
  fs.writeFileSync(specFile, `# generated by examples/qa-bad/run.mjs: a deliberately bad case (${name})\n` + YAML.stringify(spec));
  if (c.own) { const b = run(process.execPath, ['build.mjs', specFile, '--stage', 'stills']); if (b.status !== 0) { console.log(`${name}: build failed\n${b.stderr}`); bad++; continue; } }
  const args = ['qa.mjs', specFile, ...(c.own ? [] : ['--from', SRC]), ...(c.video ? ['--video', c.video()] : [])];
  const q = run(process.execPath, args);
  const review = fs.readFileSync(path.join(dir, 'out', spec.look.preset, 'REVIEW.md'), 'utf8');
  const missing = c.expect.filter((re) => !re.test(review));
  console.log(`${missing.length ? 'NOT PROVEN' : 'fails as expected'}  ${name.padEnd(14)} qa exit ${q.status}${missing.length ? `  missing: ${missing.join(' ')}` : ''}`);
  if (missing.length) bad++;
}
process.exit(bad ? 1 : 0);
