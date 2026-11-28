// Stamp slam: an optional money counter drains from `count_from` to zero (tabular figures, ink turns accent on zero),
// then one word is stamped over it like a rubber stamp: thrown down from oversize at a tilt, an inked double frame,
// a speckled ink mask, one seeded impact shake. Our own type (the look's display face), not any game's title font.
// On impact a burst of radial speed lines flashes behind the stamp for a few frames (reel-effects-71 pack 1 #17,
// Impact frame, adapted: lines and punch only). Land-and-shake envelope adapted from the HyperFrames registry component
// headline-slam (via text-slam); counter from stat-count (registry count-up).
import { halo, scrim, fit } from './_lib/legible.mjs';

const fmt = (v) => Math.round(Math.abs(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
// speckle mask: SVG turbulence thresholded to small holes, so the stamp reads as ink on paper (data URI, no network)
const SPECKLE = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' seed='4'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 1.9'/></filter><rect width='300' height='300' filter='url(%23n)'/></svg>")`;

export default {
  id: 'stamp-slam',
  vars: {
    say: { type: 'string', required: true, maxLength: 14 },
    count_from: { type: 'number', default: 0 },
    prefix: { type: 'string', default: '$', maxLength: 2 },
    count_at: { type: 'number', default: 0.3 },
    count_s: { type: 'number', default: 1.4 },
    stamp_at: { type: 'number', default: 1.9 },
    sub: { type: 'string', default: '', maxLength: 48 },
    tilt: { type: 'number', default: -7 },
  },
  render({ p, vars, look, m, tokens, W, H, u, fps, rng, esc }) {
    const { palette: c, fonts: f } = look;
    const counter = vars.count_from > 0;
    const stampSize = fit(look.type_scale.display * 0.95 * u, 0.6 * W, vars.say.length, 0.82);
    const numSize = Math.round(look.type_scale.display * 0.9 * u);
    const fr = 1 / fps, hit = vars.stamp_at + 0.16;
    const a = () => Math.round((rng() - 0.5) * 26 * u);
    const fmtJs = `function(v){return Math.round(Math.abs(v)).toString().replace(/\\B(?=(\\d{3})+(?!\\d))/g,",");}`;
    const lines = Array.from({ length: 56 }, (_, i) => {
      const a = (i / 56) * Math.PI * 2 + (rng() - 0.5) * 0.08, w = 0.004 + rng() * 0.012, r0 = 0.16 + rng() * 0.12;
      const pt = (ang, r) => `${(50 + Math.cos(ang) * r * 100).toFixed(2)},${(50 + Math.sin(ang) * r * 56.25).toFixed(2)}`;
      return `<polygon points="${pt(a - w, 0.9)} ${pt(a + w, 0.9)} ${pt(a, r0)}" />`;
    }).join('');
    const js = [];
    if (counter) {
      js.push(`tl.fromTo("#${p}-num",{opacity:0,y:${Math.round(numSize * 0.25)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},0.05);
(function(){var el=document.getElementById("${p}-v"),f=${fmtJs},o={v:${vars.count_from}};
tl.fromTo(o,{v:${vars.count_from}},{v:0,duration:${vars.count_s},ease:"${tokens.curves['ease-in-out-cubic'].gsap}",onUpdate:function(){el.textContent=f(o.v);}},${vars.count_at});})();
tl.fromTo("#${p}-num",{color:"${c.ink}"},{color:"${c.accent}",duration:${m.ui_s},ease:"${m.enter}",immediateRender:false},${(vars.count_at + vars.count_s - 0.15).toFixed(3)});
tl.fromTo("#${p}-num",{scale:1.12},{scale:1,duration:${m.ui_s * 2},ease:"${m.pop}",immediateRender:false},${(vars.count_at + vars.count_s).toFixed(3)});`);
    }
    js.push(`tl.fromTo("#${p}-burst",{opacity:0,scale:0.85},{opacity:0.9,scale:1,duration:${(2 * fr).toFixed(4)},ease:"${m.enter}"},${(hit - fr).toFixed(4)});
tl.to("#${p}-burst",{opacity:0,scale:1.18,duration:0.4,ease:"${m.exit}"},${(hit + 2 * fr).toFixed(4)});`);
    js.push(`tl.fromTo("#${p}-stamp",{opacity:0,scale:2.6,rotation:${vars.tilt - 10}},{opacity:1,scale:1,rotation:${vars.tilt},duration:0.16,ease:"${tokens.curves['ease-in-power4'].gsap}"},${vars.stamp_at});
tl.fromTo("#${p}-sh",{x:0,y:0},{x:${a()},y:${a()},duration:${fr.toFixed(4)},ease:"${m.enter}",immediateRender:false},${hit.toFixed(3)});
tl.to("#${p}-sh",{x:${a()},y:${a()},duration:${fr.toFixed(4)},ease:"${m.enter}"},${(hit + fr).toFixed(4)});
tl.to("#${p}-sh",{x:0,y:0,duration:${(fr * 4).toFixed(4)},ease:"${m.enter}"},${(hit + 2 * fr).toFixed(4)});`);
    if (vars.sub) js.push(`tl.fromTo("#${p}-sub",{opacity:0,y:${Math.round(14 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},${(hit + 0.35).toFixed(3)});`);
    const bw = Math.max(4, Math.round(stampSize * 0.07));
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="1"><svg id="${p}-burst" class="${p}-burst" viewBox="0 0 100 56.25" preserveAspectRatio="xMidYMid slice">${lines}</svg><div id="${p}-sh" class="${p}-sh"><div id="${p}-col" class="${p}-col">
${counter ? `<div id="${p}-num" class="${p}-num">${esc(vars.prefix)}<span id="${p}-v">${fmt(vars.count_from)}</span></div>` : ''}
<div id="${p}-stamp" class="${p}-stamp"><div id="${p}-ink" class="${p}-ink">${esc(vars.say)}</div></div>
${vars.sub ? `<div id="${p}-sub" class="${p}-sub">${esc(vars.sub)}</div>` : ''}
</div></div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:center}
.${p}-burst{position:absolute;left:-12%;top:-15%;width:124%;height:130%;fill:${c.ink};opacity:0;pointer-events:none}
.${p}-sh{display:flex;justify-content:center;align-items:center}
.${p}-col{display:flex;flex-direction:column;align-items:center;gap:${Math.round(10 * u)}px}
.${p}-num{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${numSize}px;line-height:1;color:${c.ink};font-variant-numeric:tabular-nums;white-space:nowrap;${halo(look, u)}}
.${p}-stamp{padding:${Math.round(stampSize * 0.06)}px;border:${Math.round(bw * 0.45)}px solid ${c.accent};border-radius:${Math.round(stampSize * 0.1)}px;background:${c.bg}b3;box-shadow:0 ${Math.round(14 * u)}px ${Math.round(50 * u)}px ${c.bg}cc}
.${p}-ink{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${stampSize}px;line-height:1;letter-spacing:0.05em;color:${c.accent};padding:${Math.round(stampSize * 0.08)}px ${Math.round(stampSize * 0.22)}px;border:${bw}px solid ${c.accent};border-radius:${Math.round(stampSize * 0.06)}px;-webkit-mask-image:${SPECKLE};mask-image:${SPECKLE};-webkit-mask-size:${Math.round(300 * u)}px;mask-size:${Math.round(300 * u)}px;white-space:nowrap}
.${p}-sub{font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${Math.round(look.type_scale.body * u)}px;color:${c.ink};${scrim(look, u, 0.55)};padding:${Math.round(6 * u)}px ${Math.round(18 * u)}px;${halo(look, u)}}`,
      js: js.join('\n'),
    };
  },
};
