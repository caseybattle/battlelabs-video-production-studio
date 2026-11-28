// Review helpers.
//   node blender/peek.mjs <clip|image> <out.png>      three frames (start, middle, end) side by side; alpha over grey
//   node blender/peek.mjs --contact <out.jpg> <file>...  contact sheet: one row per file (3 frames, or the still)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
const probe = (f) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_name,width,height', '-of', 'json', f], { encoding: 'utf8' }));

// one row image (height H) for a file, written to out
function row(file, out, H = 480) {
  const p = probe(file);
  const still = /\.(png|jpe?g)$/i.test(file);
  const vp9 = p.streams[0].codec_name === 'vp9' ? ['-c:v', 'libvpx-vp9'] : [];
  const { width: w, height: h } = p.streams[0];
  const N = still ? 1 : Math.round((Number(p.format.duration) || 0) * 30);
  const pick = still ? '' : `,select='eq(n\\,0)+eq(n\\,${Math.floor(N / 2)})+eq(n\\,${N - 2})',tile=3x1`;
  ff([...vp9, '-i', file, '-filter_complex', `color=c=0x7f7f7f:r=30:s=${w}x${h}[g];[g][0:v]overlay=shortest=1:format=auto${pick},scale=-2:${H},format=rgb24`, '-frames:v', '1', out]);
}

const a = process.argv.slice(2);
if (a[0] === '--contact') {
  const [, out, ...files] = a;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'peek-'));
  const rows = files.map((f, i) => {
    const r = path.join(tmp, `r${i}.png`);
    row(f, r, 300);
    const lab = path.join(tmp, `l${i}.png`);
    const name = path.basename(f).replace(/'/g, '');
    ff(['-i', r, '-vf', `pad=iw+0:ih+34:0:34:color=0x111111,drawtext=text='${name}':x=8:y=8:fontsize=20:fontcolor=white:fontfile='C\\:/Windows/Fonts/arial.ttf'`, lab]);
    return lab;
  });
  // pad rows to the widest, then stack vertically
  const W = Math.max(...rows.map((r) => probe(r).streams[0].width));
  const padded = rows.map((r, i) => { const o = path.join(tmp, `p${i}.png`); ff(['-i', r, '-vf', `pad=${W}:ih:0:0:color=0x111111`, o]); return o; });
  // two columns keep the sheet readable
  const half = Math.ceil(padded.length / 2);
  const col = (list, o) => { if (list.length === 1) fs.copyFileSync(list[0], o); else ff([...list.flatMap((r) => ['-i', r]), '-filter_complex', `vstack=${list.length}`, o]); return o; };
  const c1 = col(padded.slice(0, half), path.join(tmp, 'c1.png'));
  const c2 = padded.length > half ? col(padded.slice(half), path.join(tmp, 'c2.png')) : null;
  if (c2) ff(['-i', c1, '-i', c2, '-filter_complex', '[1]pad=iw:' + probe(c1).streams[0].height + ':0:0:color=0x111111[b];[0][b]hstack=2', '-q:v', '3', out]);
  else ff(['-i', c1, '-q:v', '3', out]);
  console.log(out);
} else {
  row(a[0], a[1]);
  console.log(a[1]);
}
