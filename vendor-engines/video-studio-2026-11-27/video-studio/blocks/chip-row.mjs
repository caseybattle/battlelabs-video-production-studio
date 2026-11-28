// Chip row: one to four small monospace pill chips in the look's ink with ground-coloured text, popping in one after
// another (scale + lift on a snappy spring). *word* inside a chip sits in a small accent box in ground-coloured text (a
// lightened accent run on the dark pill was near-invisible after the grade). Chips are "first | second | third". Between beats a pulse runs along the chips and the row drifts.
// Original code; rail layout checked against the HyperFrames registry item state-chip-rail (catalog).
import { voice, marked, corner, cornerPad, floor, CORNERS, drift, pulse } from './_lib/reel.mjs';
import { list, onAccent } from './_lib/legible.mjs';

// after the chips land: a pulse wave along them every ~1.2 s, and a slow drift of the whole row
function beats(p, n, { vars, m, dur }) {
  const landed = vars.at + (n - 1) * vars.gap_s + m.ui_s * 1.6;
  const waves = [0.35, 1.55, 2.75].map((d) => landed + d).filter((t) => t + n * 0.12 + 0.36 < dur);
  const pulses = waves.flatMap((t) => Array.from({ length: n }, (_, i) => pulse(`#${p}-c${i}`, { at: t + i * 0.12, m, to: 1.07 })));
  return [...pulses, drift(`#${p}-row`, { at: Math.min(landed, dur - 0.5), dur, m, amp: 5, period: 1.2 })].join('\n');
}

export default {
  id: 'chip-row',
  camSafe: true,
  vars: {
    chips: { type: 'string', required: true, maxLength: 120 },
    layout: { type: 'enum', options: ['row', 'stack'], default: 'row' },
    position: { type: 'enum', options: CORNERS, default: 'bottom' },
    at: { type: 'number', default: 0.3 },
    gap_s: { type: 'number', default: 0.14 },
  },
  render({ p, vars, look, m, tokens, u, W, dur, esc }) {
    const c = look.palette, items = list('chip-row', 'chips', vars.chips, 4);
    const [jx, ay] = corner(vars.position), fs = floor(look.type_scale.caption * 0.95 * u, u);
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.95"><div id="${p}-row" class="${p}-row">${items.map((t, i) => `<div id="${p}-c${i}" class="${p}-chip">${marked(t, esc, `${p}-a`)}</div>`).join('')}</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:${jx};align-items:${ay};padding:${cornerPad(vars.position)}}
.${p}-row{display:flex;flex-direction:${vars.layout === 'stack' ? 'column' : 'row'};flex-wrap:wrap;justify-content:center;align-items:center;gap:${Math.round(14 * u)}px;max-width:${Math.round(W * 0.98)}px}
.${p}-chip{display:inline-block;white-space:nowrap;background:${c.ink};color:${c.bg};${voice(look, 'mono')};font-size:${fs}px;line-height:1;padding:${Math.round(fs * 0.5)}px ${Math.round(fs * 0.85)}px;border-radius:${Math.round(fs)}px;box-shadow:0 ${Math.round(6 * u)}px ${Math.round(18 * u)}px rgba(40,20,10,0.22)}
.${p}-a{color:${onAccent(c)};background:${c.accent};padding:0 0.32em;margin:0 -0.06em;border-radius:0.4em;font-weight:700}`,
      js: `tl.fromTo(".${p}-chip",{opacity:0,scale:0.6,y:${Math.round(18 * u)}},{opacity:1,scale:1,y:0,duration:${(m.ui_s * 1.6).toFixed(3)},ease:"${tokens.springs.snappy.gsap}",stagger:${vars.gap_s}},${vars.at});
${beats(p, items.length, { vars, m, dur })}`,
    };
  },
};
