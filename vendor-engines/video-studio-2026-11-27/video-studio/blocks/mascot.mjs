// Mascot: a tiny critter that lives in a corner of every scene. It pops in, then hops a few times across the
// shot (lift, drop, a small squash on landing) and, at `react_at`, makes one big surprised jump with a burst of spark
// lines. `sprite` takes any image or video asset (pixel art stays crisp: a sprite is drawn with image-rendering:
// pixelated unless `pixel: false`); without one the block draws its own default: an original code-drawn vector critter
// (a little ink monitor with a screen face, two eyes, an accent antenna bulb and two stubby feet) in the look's ink,
// surface and one accent dot. Between hops it sways gently. To sit a mascot on a card's corner, use the card block's
// PERCH vars. Original code and original drawing (2026-11-23: replaced the red pixel flask, too close to a reference
// reel's red pixel mascot).
import { hexA, mediaTag, drift } from './_lib/reel.mjs';

// 24 x 26 vector: ink monitor body, surface screen with two ink eyes and a smile, accent antenna bulb, two feet
const critter = (c) => `<rect x="11.2" y="1.6" width="1.6" height="3.4" rx="0.8" fill="${c.ink}"/><circle cx="12" cy="1.9" r="1.7" fill="${c.accent}"/>
<rect x="1.5" y="4.5" width="21" height="15" rx="4.2" fill="${c.ink}"/><rect x="4" y="7" width="16" height="10" rx="2.6" fill="${c.surface}"/>
<circle cx="9.3" cy="11.4" r="1.55" fill="${c.ink}"/><circle cx="14.7" cy="11.4" r="1.55" fill="${c.ink}"/>
<path d="M10.2 14.2 Q12 15.6 13.8 14.2" stroke="${c.ink}" stroke-width="1.1" fill="none" stroke-linecap="round"/>
<rect x="6.5" y="19" width="3.4" height="5.4" rx="1.5" fill="${c.ink}"/><rect x="14.1" y="19" width="3.4" height="5.4" rx="1.5" fill="${c.ink}"/>`;

export default {
  id: 'mascot',
  camSafe: true,
  vars: {
    sprite: { type: 'asset' },
    corner: { type: 'enum', options: ['top-right', 'top-left', 'bottom-right', 'bottom-left'], default: 'top-right' },
    size: { type: 'number', default: 84 },
    at: { type: 'number', default: 0.2 },
    hops: { type: 'number', default: 2 },
    react_at: { type: 'number', default: -1 },
    flip: { type: 'boolean', default: false },
    pixel: { type: 'boolean', default: true },
    blink_at: { type: 'number', default: -1 }, // 2026-11-23: a quick blink (squash and back) at this time (-1 = off)
    tilt_at: { type: 'number', default: -1 }, // 2026-11-23: a curious head tilt at this time, held 0.5 s (-1 = off)
    tilt_deg: { type: 'number', default: 14 },
  },
  render({ p, vars, look, m, tokens, u, dur }) {
    const c = look.palette, s = Math.round(vars.size * u), px = s / 12;
    const body = vars.sprite ? mediaTag(vars.sprite, `${p}-img`, `${p}-img`, dur) : `<svg class="${p}-img" viewBox="0 0 24 26" width="${s}" height="${Math.round(px * 13)}" aria-hidden="true">${critter(c)}</svg>`;
    const [v, h] = vars.corner.split('-');
    // spark: 6 short accent strokes around the head, shown only for the reaction
    const sparks = vars.react_at >= 0 ? `<svg id="${p}-spark" class="${p}-spark" viewBox="-10 -10 20 20" width="${Math.round(s * 1.1)}" height="${Math.round(s * 1.1)}" aria-hidden="true">${[0, 60, 120, 180, 240, 300].map((a) => `<line x1="0" y1="-6" x2="0" y2="-9" stroke="${c.accent}" stroke-width="1.4" stroke-linecap="round" transform="rotate(${a - 30})"/>`).join('')}</svg>` : '';
    // hops spread evenly over the shot after the entrance; each = up (out) then down (in) then squash
    // a hop cycle takes ~0.55 s (up, down, squash): fit only as many as the shot has room for, so tweens never overlap
    const from = vars.at + 0.55, span = Math.max(0, dur - from - 0.5), n = Math.max(0, Math.min(6, Math.round(vars.hops), Math.floor(span / 0.6)));
    const hopT = Array.from({ length: n }, (_, k) => +(from + (span * (k + 0.5)) / n).toFixed(3)).filter((t) => vars.react_at < 0 || Math.abs(t - vars.react_at) > 0.5);
    const up = tokens.curves['ease-out-quart'].gsap, dn = tokens.curves['ease-in-quart'].gsap, hop = Math.round(s * 0.32);
    const jump = (t, hgt, d) => `tl.fromTo("#${p}-bod",{y:0},{y:${-hgt},duration:${d},ease:"${up}",immediateRender:false},${t});tl.fromTo("#${p}-bod",{y:${-hgt}},{y:0,duration:${d},ease:"${dn}",immediateRender:false},${(t + d).toFixed(3)});tl.fromTo("#${p}-bod",{scaleY:0.8,scaleX:1.12},{scaleY:1,scaleX:1,duration:0.22,ease:"${tokens.springs.bouncy.gsap}",immediateRender:false},${(t + 2 * d).toFixed(3)});`;
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="1"><div id="${p}-mc" class="${p}-mc">${sparks}<div id="${p}-bod" class="${p}-bod">${body}</div><i id="${p}-sh" class="${p}-sh"></i></div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:${h === 'right' ? 'flex-end' : 'flex-start'};align-items:${v === 'top' ? 'flex-start' : 'flex-end'};padding:1%}
.${p}-mc{position:relative;width:${s}px;height:${Math.round(px * 13 + s * 0.1)}px}
.${p}-bod{position:absolute;left:0;top:0;width:${s}px;transform-origin:50% 100%}
.${p}-img{display:block;width:${s}px;height:auto${vars.sprite && vars.pixel ? ';image-rendering:pixelated' : ''}${vars.flip ? ';scale:-1 1' : ''}}
.${p}-sh{position:absolute;left:18%;right:18%;bottom:0;height:${Math.max(3, Math.round(s * 0.07))}px;border-radius:50%;background:radial-gradient(closest-side, ${hexA(c.ink, 0.18)}, ${hexA(c.ink, 0)})}
.${p}-spark{position:absolute;left:50%;top:-30%;margin-left:-${Math.round(s * 0.55)}px;opacity:0}`,
      js: `tl.fromTo("#${p}-mc",{opacity:0,scale:0.3,y:${Math.round(s * 0.4)}},{opacity:1,scale:1,y:0,duration:${(m.ui_s * 1.8).toFixed(3)},ease:"${tokens.springs.bouncy.gsap}"},${vars.at});
${hopT.map((t) => jump(t, hop, 0.16)).join('\n')}
${vars.blink_at >= 0 ? `tl.fromTo("#${p}-bod",{scaleY:1},{scaleY:0.82,duration:0.07,ease:"${dn}",immediateRender:false},${vars.blink_at});tl.fromTo("#${p}-bod",{scaleY:0.82},{scaleY:1,duration:0.12,ease:"${up}",immediateRender:false},${(vars.blink_at + 0.07).toFixed(3)});` : ''}
${vars.tilt_at >= 0 ? `tl.fromTo("#${p}-bod",{rotation:0},{rotation:${vars.flip ? -vars.tilt_deg : vars.tilt_deg},duration:0.22,ease:"${up}",immediateRender:false},${vars.tilt_at});tl.fromTo("#${p}-bod",{rotation:${vars.flip ? -vars.tilt_deg : vars.tilt_deg}},{rotation:0,duration:0.3,ease:"${m.enter}",immediateRender:false},${(vars.tilt_at + 0.72).toFixed(3)});` : ''}
${drift(`#${p}-mc`, { at: Math.min(vars.at + m.ui_s * 1.8 + 0.05, dur - 0.5), dur, m, prop: 'rotation', amp: vars.flip ? -3 : 3, period: 0.9 })}
${vars.react_at >= 0 ? `${jump(vars.react_at, Math.round(s * 0.75), 0.22)}
tl.fromTo("#${p}-bod",{rotation:0},{rotation:${vars.flip ? 12 : -12},duration:0.22,ease:"${up}",immediateRender:false},${vars.react_at});tl.fromTo("#${p}-bod",{rotation:${vars.flip ? 12 : -12}},{rotation:0,duration:0.3,ease:"${m.enter}",immediateRender:false},${(vars.react_at + 0.44).toFixed(3)});
tl.fromTo("#${p}-spark",{opacity:0,scale:0.4},{opacity:1,scale:1.2,duration:0.2,ease:"${up}"},${vars.react_at});tl.fromTo("#${p}-spark",{opacity:1},{opacity:0,duration:0.3,ease:"${m.exit}",immediateRender:false},${(vars.react_at + 0.3).toFixed(3)});` : ''}`,
    };
  },
};
