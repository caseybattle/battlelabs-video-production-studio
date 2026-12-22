// npm run test:film
import test from 'node:test';
import assert from 'node:assert/strict';
import { C, compile, timeline, beats, check, spokenWords } from './compile.mjs';

const film = (shots, o = {}) => ({ size: [1080, 1920], fps: 30, look: 'neutral', sources: {}, shots, ...o });
const shot = (o = {}) => ({ id: 's1', src: 'a', in: 5, out: 9, why: 'x', ...o });
const at = (l, p, k) => { const a = l.keys[p]; return a && a.length > 1 ? a : [{ v: l.props[p] }]; };

test('no move, framing or shape of footage ever shows the edge of the picture', () => {
  for (const size of [[1080, 1920], [1920, 1080], [1080, 1080], [1920, 804]]) for (const [w, h] of [[1080, 1920], [3840, 2160], [1440, 1440]])
    for (const move of Object.keys(C.MOVES)) for (const framing of Object.keys(C.FRAMING)) for (const subject of [[0.5, 0.4], [0.05, 0.1], [0.95, 0.9]]) {
      const f = film([shot({ move: { name: move, amount: 1.3 }, framing, subject })], { size });
      const { scene } = compile(f, timeline(f), () => ({ src: 'a', w, h, duration: 20, cutout: { src: 'p%05d.webp', fps: 30 } }));
      for (const l of scene.layers.filter((q) => q.type === 'video')) {
        const n = Math.max(...['x', 'y', 'scale', 'rotation'].map((p) => at(l, p).length));
        for (let i = 0; i < n; i++) {
          const g = (p) => { const a = at(l, p); return a[Math.min(i, a.length - 1)].v ?? 0; }, s = g('scale'), th = Math.abs(g('rotation') || 0) * Math.PI / 180;
          assert.ok(l.props.w * s / 2 - Math.abs(g('x') - 0.5) >= 0.5 - 2e-3, `${move} ${framing} ${size} x`);
          assert.ok(l.props.h * s / 2 - Math.abs(g('y') - 0.5) >= 0.5 - 2e-3, `${move} ${framing} ${size} y`);
          assert.ok(s >= (Math.cos(th) + Math.max(size[0] / size[1], size[1] / size[0]) * Math.sin(th)) / 1.0001 - 1e-3, `${move} lean`);
        }
      }
    }
});
test('shot lengths are whole frames and beats break only at straight cuts', () => {
  const f = film([shot({ out: 6.01 }), shot({ id: 's2', cut: 'dissolve' }), shot({ id: 's3' }), shot({ id: 's4', cut: 'whip' })]);
  assert.deepEqual(beats(f).map((b) => b.map((x) => x.id)), [['s1', 's2'], ['s3', 's4']]);
  for (const x of timeline(f)) assert.ok(Number.isInteger(x.n));
});
test('a speed ramp uses exactly the footage between in and out', () => {
  const f = film([shot({ ramp: 'slow_hit' })]), x = timeline(f)[0], r = C.RAMPS.slow_hit;
  assert.ok(Math.abs(x.dur * C.rampMean(r) - 4) < 0.05);
});
test('words follow the cut', () => {
  const f = film([shot({ in: 10, out: 12 }), shot({ id: 's2', in: 4, out: 6 })]);
  const w = spokenWords(timeline(f), () => [[4.5, 5, 'two'], [10.5, 11, 'one'], [20, 21, 'gone']], 0, 30);
  assert.deepEqual(w.map((q) => [q.w, q.s]), [['one', 0.5], ['two', 2.5]]);
});
test('craft checks catch the usual mistakes', () => {
  const media = () => ({ src: 'a', w: 1080, h: 1920, duration: 20 }), has = (f, re, level) => assert.ok(check(f, { media }).some((p) => re.test(p.m) && (!level || p.level === level)), String(re));
  has(film([shot(), shot({ id: 's2', in: 10, out: 12 })]), /jump cut/, 'fail');
  has(film([shot({ move: 'dolly_zoom' })]), /cut out/, 'fail');
  has(film([shot({ framing: 'ECU' })]), /enlarged/, 'fail');
  has(film([shot({ out: 25 })]), /clip ends/, 'fail');
  has(film([shot({ move: 'spin' })]), /unknown move/, 'fail');
  has(film([shot({ out: 6, move: 'push_in' })]), /jolt/);
  has(film([shot({ text: [{ words: 'far too many words for this', dur: 0.5 }] })]), /words need/);
  const kit = { name: 'K', colors: { accent: '#F43201', ink: '#000000', paper: '#FFFFFF' }, fonts: { display: 'Cormorant Garamond' }, materials: ['chrome'] };
  assert.equal(check(film([shot()], { kit }), { media }).length, 0);
  has(film([shot()]), /no design kit/, 'warn');
  has(film([shot({ text: [{ words: 'Hi', style: 'lava', t: 0 }] })], { kit }), /outside the K kit/, 'warn');
  has(film([shot()], { kit: { ...kit, colors: { accent: 'red' } } }), /must look like/, 'fail');
});
