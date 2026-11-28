// Hand note: a short handwritten note in the look's hand face and accent colour writes itself on left to right (a
// widening clip that ends past the glyphs, so overhanging letters are never cut), then a hand-drawn arrow draws on beside
// it (stroke reveal, then its head), slightly tilted like a margin scribble. Between beats the arrow nudges toward what
// it points at. Arrow points down, down-left, down-right, left, right or up; `none` drops it.
// noteParts() is shared: terminal-card draws its `note` slot with it (above the window, in the card's own layout).
// Original code; the draw-on order was checked against the HyperFrames registry items hw-arrow and hw-title (catalog).
import { voice, corner, cornerPad, CORNERS, pulse } from './_lib/reel.mjs';

// one gently wobbled stroke pointing down in a 60 x 100 box (head at the bottom); other directions rotate it
const SHAFT = 'M30 6 C 24 30, 37 52, 30 88';
const HEAD = 'M16 72 L30 90 L45 70';
const ROT = { down: 0, 'down-left': 35, 'down-right': -35, left: 90, right: -90, up: 180 };
export const ARROWS = ['down', 'down-left', 'down-right', 'left', 'right', 'up', 'none'];

// the note itself as an inline element: { html, css, js, h } (h: its height in px, for callers that lay out around it)
export function noteParts(p, { text, arrow = 'down', tilt = -4, at = 0.3 }, { look, m, tokens, u, dur, esc }) {
  const c = look.palette, size = Math.round(look.type_scale.h2 * 0.9 * u), ah = Math.round(size * 1.1);
  const write = Math.min(0.9, 0.25 + text.length * 0.035), draw = tokens.curves['ease-out-quart'].gsap;
  const svg = arrow === 'none' ? '' : `<svg id="${p}-arrow" class="${p}-arrow" viewBox="0 0 60 100" width="${Math.round(ah * 0.6)}" height="${ah}" aria-hidden="true"><g transform="rotate(${ROT[arrow]} 30 50)" fill="none" stroke="${c.accent}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path id="${p}-shaft" d="${SHAFT}" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/><path id="${p}-head" d="${HEAD}" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></g></svg>`;
  const drawn = at + write * 0.8 + 0.46;
  const nudges = svg ? [0.45, 1.45, 2.45].map((x) => drawn + x).filter((t) => t < dur - 0.45).map((t) => pulse(`#${p}-arrow`, { at: t, m, to: 1.18, d: 0.4 })).join('\n') : '';
  return {
    h: Math.max(size, ah),
    // tilt is a CSS rotate (not a timeline set), so it holds on a lead sub-timeline that starts past t=0 too
    html: `<div id="${p}-note" class="${p}-note"><span id="${p}-txt" class="${p}-txt">${esc(text)}</span>${svg}</div>`,
    css: `.${p}-note{display:inline-flex;align-items:center;gap:${Math.round(size * 0.18)}px;rotate:${tilt}deg}
.${p}-txt{${voice(look, 'hand')};font-size:${size}px;line-height:1.1;padding:0 0.08em;color:${c.accent};white-space:nowrap;clip-path:inset(-30% 106% -30% -6%)}
.${p}-arrow{transform-origin:50% 20%}`,
    js: `tl.fromTo("#${p}-txt",{clipPath:"inset(-30% 106% -30% -6%)"},{clipPath:"inset(-30% -12% -30% -6%)",duration:${write.toFixed(3)},ease:"${draw}"},${at});
${svg ? `tl.fromTo("#${p}-shaft",{attr:{"stroke-dashoffset":100}},{attr:{"stroke-dashoffset":0},duration:0.32,ease:"${draw}"},${(at + write * 0.8).toFixed(3)});
tl.fromTo("#${p}-head",{attr:{"stroke-dashoffset":100}},{attr:{"stroke-dashoffset":0},duration:0.18,ease:"${draw}"},${(at + write * 0.8 + 0.28).toFixed(3)});` : ''}
${nudges}`,
  };
}

export default {
  id: 'hand-note',
  camSafe: true,
  vars: {
    text: { type: 'string', required: true, maxLength: 32 },
    arrow: { type: 'enum', options: ARROWS, default: 'down' },
    position: { type: 'enum', options: CORNERS, default: 'top-left' },
    tilt: { type: 'number', default: -4 },
    at: { type: 'number', default: 0.3 },
  },
  render(ctx) {
    const { p, vars } = ctx, [jx, ay] = corner(vars.position);
    const n = noteParts(p, { text: vars.text, arrow: vars.arrow, tilt: vars.tilt, at: vars.at }, ctx);
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.95">${n.html}</div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:${jx};align-items:${ay};padding:${cornerPad(vars.position)}}
${n.css}`,
      js: n.js,
    };
  },
};
