// Card fan: three to seven white rounded cards with a soft warm shadow start stacked at the centre and fan out along an
// arc with a 3D tilt (each card turns toward the middle, outer cards sit lower and further back), centre card on top,
// then all of them float a few pixels for the rest of the shot while their pictures push in slowly and the centre card
// lifts once. A card holds an image or video asset (img1..img7) and an optional label ("a | b | c"); a card without an
// asset shows a warm placeholder face drawn from the look. A mascot can perch on the centre card (PERCH vars).
// The fan is sized to the block's box including its tilt overhang, so it fills the width and never crosses it.
// Original code; the turned-toward-centre arrangement was checked against the HyperFrames registry carousel-vision
// items (catalog).
import { voice, hexA, mediaTag, placeholderFace, floor, kenBurns, pulse, perch, PERCH } from './_lib/reel.mjs';
import { list } from './_lib/legible.mjs';

const IMG = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((i) => [`img${i}`, { type: 'asset' }]));

export default {
  id: 'card-fan',
  camSafe: true,
  vars: {
    ...IMG,
    count: { type: 'number', default: 5 },
    labels: { type: 'string', default: '', maxLength: 140 },
    tilt: { type: 'number', default: 16 },
    position: { type: 'enum', options: ['upper', 'center', 'lower'], default: 'center' },
    enter: { type: 'enum', options: ['rise', 'stack'], default: 'rise' }, // stack (2026-11-23): cards sit opaque in a stack on frame 0 and fan out from it (a hook that opens on a full frame)
    height: { type: 'number', default: 1 }, // share of the box height the fan may take (2026-11-23): < 1 leaves room for a headline extra in the same box
    at: { type: 'number', default: 0.2 },
    ...PERCH,
  },
  render(ctx) {
    const { p, vars, look, m, tokens, u, W, H, dur, rng, esc } = ctx;
    const c = look.palette;
    const media = [1, 2, 3, 4, 5, 6, 7].map((i) => vars[`img${i}`]).filter(Boolean);
    const n = Math.max(3, Math.min(7, media.length || Math.round(vars.count)));
    const labels = vars.labels.trim() ? list('card-fan', 'labels', vars.labels, 7) : [];
    const mid = (n - 1) / 2, ci = Math.round(mid);
    // card width from the fan's real extent: half-width = outer offset (mid * 0.72 cw) + half a card + the tilt overhang
    // (~0.14 cw at 11 deg); height ~2 cw with labels, the arc drop and a perched mascot. Cards overlap by ~28%.
    const perchRoom = vars.perch ? vars.perch_size * u * 0.8 : 0;
    const cw = Math.round(Math.min((0.98 * W) / (2 * (mid * 0.72 + 0.64)), (H * Math.min(1, Math.max(0.3, vars.height)) - perchRoom) / 2.05)), mh = Math.round(cw * 1.3);
    const step = cw * 0.72, pad = Math.round(cw * 0.05);
    const pr = perch(`${p}-k${ci}`, ctx);
    const cards = Array.from({ length: n }, (_, k) => {
      const o = k - mid, url = media[k % (media.length || 1)];
      const face = url ? mediaTag(url, `${p}-m${k}`, `${p}-media`, dur) : `<div class="${p}-media" style="${placeholderFace(look, rng)}"></div>`;
      return { o, html: `<div id="${p}-k${k}" class="${p}-card" style="z-index:${100 - Math.round(Math.abs(o) * 10)}">${k === ci ? pr.html : ''}<div class="${p}-mf">${face}</div>${labels[k] ? `<div class="${p}-lab" style="text-align:${o < 0 ? 'left' : o > 0 ? 'right' : 'center'}">${esc(labels[k])}</div>` : ''}</div>` };
    });
    const ends = cards.map(({ o }) => [Math.round(o * step), Math.round(o * o * cw * 0.07), (o * vars.tilt * 0.35).toFixed(2), (-o * vars.tilt).toFixed(2), Math.round(-Math.abs(o) * cw * 0.25)]);
    const order = cards.map((_, k) => k).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid)); // centre first
    const t0 = vars.at, settle = t0 + m.enter_s + 0.06 * n;
    const ay = { upper: 'flex-start', center: 'center', lower: 'flex-end' }[vars.position];
    const lift = [0.5, 1.9].map((x) => settle + x).filter((t) => t < dur - 0.45).map((at) => pulse(`#${p}-k${ci}`, { at, m, to: 1.05, d: 0.5 })).join('\n');
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.7"><div class="${p}-stage">${cards.map((x) => x.html).join('')}</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:${ay};padding-top:${Math.round(perchRoom)}px}
.${p}-stage{position:relative;width:${cw}px;height:${mh + pad * 2 + (labels.length ? Math.round(cw * 0.2) : 0) + Math.round(cw * 0.3)}px;perspective:${Math.round(W * 1.6)}px}
.${p}-card{box-sizing:border-box;position:absolute;left:0;top:0;width:${cw}px;display:flex;flex-direction:column;gap:${pad}px;padding:${pad}px;background:${c.surface};border-radius:${Math.round(cw * 0.09)}px;box-shadow:0 ${Math.round(18 * u)}px ${Math.round(44 * u)}px ${hexA('#5A2A10', 0.18)},0 ${Math.round(3 * u)}px ${Math.round(8 * u)}px ${hexA('#5A2A10', 0.1)}}
.${p}-mf{width:100%;height:${mh}px;overflow:hidden;border-radius:${Math.round(cw * 0.065)}px;clip-path:inset(0 round ${Math.round(cw * 0.065)}px);isolation:isolate}
.${p}-media{display:block;width:100%;height:100%;object-fit:cover}
.${p}-lab{${voice(look, 'body')};font-size:${floor(Math.min(cw * 0.15, 34 * u), u)}px;color:${c.ink};text-align:center;line-height:1.1;padding:0 ${Math.round(pad * 0.5)}px ${Math.round(pad * 0.4)}px;white-space:nowrap}
${pr.css}`,
      js: `[${order.join(',')}].forEach(function(k,i){var e=[${ends.map((x) => `[${x.join(',')}]`).join(',')}][k],s="#${p}-k"+k;
tl.fromTo(s,{opacity:${vars.enter === 'stack' ? 1 : 0},x:0,y:${vars.enter === 'stack' ? 0 : Math.round(cw * 0.3)},rotation:0,rotationY:0,z:0,scale:${vars.enter === 'stack' ? 0.78 : 0.72}},{opacity:1,x:e[0],y:e[1],rotation:e[2],rotationY:e[3],z:e[4],scale:1,duration:${m.enter_s},ease:"${m.enter}"},${t0}+i*0.06);
tl.fromTo(s,{y:e[1]},{y:e[1]-${Math.round(10 * u)}*(i%2?1:-1),duration:Math.max(0.3,${dur.toFixed(3)}-${settle.toFixed(3)}),ease:"${m.camera}",immediateRender:false},${settle.toFixed(3)});});
${kenBurns(`.${p}-media`, { dur, m })}
${lift}
${pr.js}`,
    };
  },
};
