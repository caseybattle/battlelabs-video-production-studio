// Counter pill: a white rounded pill with a soft shadow pops in; inside it a big number rolls from `from` to `value`
// (tabular figures, thousands separators), an italic-serif unit in the accent sits beside it, and a small accent tag
// lands under the pill. On landing the number takes a spring pop and, with `confetti`, a seeded burst of paper bits
// rises and falls behind the pill. Between beats the unit nods, the tag pulses and the pill floats; a mascot can perch on
// the pill's corner (PERCH vars). The number is the spec's own (no stat baked in; claims belong in the spec's list).
// Number formatting shared with stat-count. Original code; the burst's rise-then-fall envelope was checked against the
// HyperFrames registry item confetti, the roll against number-wheel / count-up (catalog).
import { fmt } from './stat-count.mjs';
import { voice, hexA, corner, cornerPad, floor, CORNERS, drift, pulse, perch, PERCH } from './_lib/reel.mjs';
import { fit } from './_lib/legible.mjs';

// the tag text: accent mixed 30% toward ink. Plain accent on its 12% accent wash measured 2.92:1 over the peach glows
// (HyperFrames contrast check wants 3:1); this holds ~5.8:1 on cream.
const deep = (a, b) => '#' + [1, 3, 5].map((k) => Math.round(parseInt(a.slice(k, k + 2), 16) * 0.7 + parseInt(b.slice(k, k + 2), 16) * 0.3).toString(16).padStart(2, '0')).join('');

export default {
  id: 'counter-pill',
  camSafe: true,
  vars: {
    value: { type: 'number', required: true },
    from: { type: 'number', default: 0 },
    decimals: { type: 'number', default: 0 },
    prefix: { type: 'string', default: '', maxLength: 4 },
    suffix: { type: 'string', default: '', maxLength: 4 },
    unit: { type: 'string', default: '', maxLength: 16 },
    tag: { type: 'string', default: '', maxLength: 28 },
    confetti: { type: 'boolean', default: false },
    confetti_size: { type: 'number', default: 1 }, // 2026-11-23: scale of the paper bits (and their spread)
    confetti_colors: { type: 'string', default: '', maxLength: 80 }, // "#hex | #hex": the bits' colours (default: accent, a glow, ink, a glow)
    position: { type: 'enum', options: CORNERS, default: 'top' },
    at: { type: 'number', default: 0.15 },
    roll_s: { type: 'number', default: 0.9 },
    ...PERCH,
  },
  render(ctx) {
    const { p, vars, look, m, tokens, u, W, dur, rng, esc } = ctx;
    const px = `${p.replace(/\W/g, '_')}_count`, c = look.palette, d = Math.max(0, Math.min(3, Math.round(vars.decimals)));
    const chars = Math.max(fmt(vars.value, d).length, fmt(vars.from, d).length) + vars.prefix.length + vars.suffix.length + vars.unit.length * 0.7;
    const size = fit(look.type_scale.h1 * u, 0.7 * W, chars, 0.6);
    const [jx, ay] = corner(vars.position), t0 = vars.at, land = t0 + 0.12 + vars.roll_s;
    const fmtJs = `function(v){var s=Math.abs(v).toFixed(${d}).split(".");return (v<0?"-":"")+s[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g,",")+(s[1]?"."+s[1]:"");}`;
    const cs = Math.max(0.3, Math.min(3, vars.confetti_size)), own = vars.confetti_colors.split('|').map((x) => x.trim()).filter((x) => /^#[0-9a-fA-F]{6}$/.test(x));
    const cols = own.length ? own : [c.accent, look.backdrop.blobs[2] || c.accent, c.ink, look.backdrop.blobs[0] || c.mid];
    const bits = vars.confetti ? Array.from({ length: 22 }, (_, i) => {
      const a = -Math.PI / 2 + (rng() - 0.5) * 2.4, r = (0.35 + rng() * 0.45) * size * 3 * Math.sqrt(cs);
      return { x: Math.round(Math.cos(a) * r), y: Math.round(Math.sin(a) * r * 0.8), fall: Math.round(size * (1.2 + rng())), rot: Math.round((rng() - 0.5) * 720), w: Math.round((8 + rng() * 10) * u * cs), h: Math.round((5 + rng() * 6) * u * cs), col: cols[i % cols.length] };
    }) : [];
    const pr = perch(p, ctx), settled = land + m.ui_s * 2;
    const beats = [
      vars.unit && settled + 0.3 < dur - 0.4 ? pulse(`#${p}-unit`, { at: settled + 0.3, m, prop: 'rotation', from: 0, to: -5, d: 0.5 }) : '',
      vars.tag ? [0.7, 1.9].map((x) => settled + x).filter((t) => t < dur - 0.4).map((at) => pulse(`#${p}-tag`, { at, m, to: 1.08 })).join('\n') : '',
      drift(`#${p}-stack`, { at: Math.min(settled, dur - 0.5), dur, m, amp: -6, period: 1.3 }),
    ].join('\n');
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.9"><div id="${p}-stack" class="${p}-stack">
<div class="${p}-burst">${bits.map((b, i) => `<i id="${p}-b${i}" class="${p}-bit" style="width:${b.w}px;height:${b.h}px;margin:${-b.h / 2}px 0 0 ${-b.w / 2}px;background:${b.col}"></i>`).join('')}</div>
<div id="${p}-pill" class="${p}-pill">${pr.html}<span id="${p}-num" class="${p}-num">${esc(vars.prefix)}<span id="${p}-v" data-final="${esc(fmt(vars.value, d))}">${esc(fmt(vars.from, d))}</span>${esc(vars.suffix)}</span>${vars.unit ? `<span id="${p}-unit" class="${p}-unit">${esc(vars.unit)}</span>` : ''}</div>
${vars.tag ? `<div id="${p}-tag" class="${p}-tag">${esc(vars.tag)}</div>` : ''}</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:${jx};align-items:${ay};padding:${cornerPad(vars.position)}}
.${p}-stack{position:relative;display:flex;flex-direction:column;align-items:center;gap:${Math.round(10 * u)}px}
.${p}-burst{position:absolute;left:50%;top:40%;width:0;height:0}
.${p}-bit{position:absolute;left:0;top:0;border-radius:${Math.round(2 * u)}px;opacity:0}
.${p}-pill{position:relative;display:flex;align-items:baseline;gap:${Math.round(size * 0.18)}px;background:${c.surface};border-radius:${Math.round(size * 0.42)}px;padding:${Math.round(size * 0.2)}px ${Math.round(size * 0.42)}px ${Math.round(size * 0.24)}px;box-shadow:0 ${Math.round(16 * u)}px ${Math.round(44 * u)}px ${hexA('#5A2A10', 0.16)},0 ${Math.round(2 * u)}px ${Math.round(6 * u)}px ${hexA('#5A2A10', 0.08)}}
.${p}-num{${voice(look, 'display')};font-size:${size}px;line-height:1;color:${c.ink};font-variant-numeric:tabular-nums;white-space:nowrap}
.${p}-unit{display:inline-block;transform-origin:0 80%;${voice(look, 'accent')};font-size:${Math.round(size * 0.72)}px;line-height:1;color:${c.accent};white-space:nowrap}
.${p}-tag{${voice(look, 'body')};font-size:${floor(look.type_scale.caption * 0.8 * u, u)}px;color:${deep(c.accent, c.ink)};background:${hexA(c.accent, 0.12)};padding:${Math.round(6 * u)}px ${Math.round(16 * u)}px;border-radius:${Math.round(30 * u)}px;white-space:nowrap}
${pr.css}`,
      // the count proxy: HyperFrames lint lumps every non-DOM proxy into one target, so two pills in a shot read as one
      // target tweened twice; immediateRender:false on the proxy tween clears it (the span already prints `from`)
      js: `tl.fromTo("#${p}-pill",{opacity:0,scale:0.7,y:${Math.round(24 * u)}},{opacity:1,scale:1,y:0,duration:${(m.ui_s * 1.6).toFixed(3)},ease:"${tokens.springs.snappy.gsap}"},${t0});
${vars.unit ? `tl.fromTo("#${p}-unit",{opacity:0,x:${Math.round(-12 * u)}},{opacity:1,x:0,duration:${m.ui_s},ease:"${m.enter}"},${(t0 + 0.15).toFixed(3)});` : ''}
(function(){var el=document.getElementById("${p}-v"),f=${fmtJs},${px}={v:${vars.from}};
tl.fromTo(${px},{v:${vars.from}},{v:${vars.value},duration:${vars.roll_s},ease:"${m.enter}",onUpdate:function(){el.textContent=f(${px}.v);},immediateRender:false},${(t0 + 0.12).toFixed(3)});})();
tl.fromTo("#${p}-num",{scale:1.1},{scale:1,duration:${(m.ui_s * 2).toFixed(3)},ease:"${m.pop}",immediateRender:false},${(land - 0.1).toFixed(3)});
${vars.tag ? `tl.fromTo("#${p}-tag",{opacity:0,y:${Math.round(-10 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},${(t0 + 0.3).toFixed(3)});` : ''}
${bits.length ? `[${bits.map((b) => `[${b.x},${b.y},${b.fall},${b.rot}]`).join(',')}].forEach(function(b,i){var s="#${p}-b"+i,t=${(land - 0.12).toFixed(3)};
tl.fromTo(s,{opacity:0,scale:0.3,x:0,y:0,rotation:0},{opacity:1,scale:1,x:b[0],y:b[1],rotation:b[3]/2,duration:0.45,ease:"${tokens.curves['ease-out-quart'].gsap}"},t);
tl.fromTo(s,{y:b[1]},{y:b[1]+b[2],rotation:b[3],duration:0.8,ease:"${tokens.curves['ease-in-quart'].gsap}",immediateRender:false},t+0.45);
tl.fromTo(s,{opacity:1},{opacity:0,duration:0.3,ease:"${m.exit}",immediateRender:false},t+0.95);});` : ''}
${beats}
${pr.js}`,
    };
  },
};
