// Stacked lines: a left-aligned stack of short lines, each rising out of its own mask one after another, with an accent
// bar growing down the left edge first. Usable as a shot's text style (takes `say`): split lines with "|", or leave it
// to wrap into balanced lines. Line-by-line entrance adapted from the HyperFrames registry component line-by-line-slide.
import { halo, scrim, fit, place } from './_lib/legible.mjs';

// greedy wrap into lines of about `target` chars
const wrap = (s, target) => s.split(/\s+/).filter(Boolean).reduce((lines, w) => {
  const last = lines[lines.length - 1];
  if (last && (last + ' ' + w).length <= target) lines[lines.length - 1] = last + ' ' + w; else lines.push(w);
  return lines;
}, []);

export default {
  id: 'stacked-lines',
  vars: {
    say: { type: 'string', required: true, maxLength: 80 },
    position: { type: 'enum', options: ['lower', 'center', 'upper'], default: 'center' },
  },
  render({ p, vars, look, m, W, u, esc }) {
    const { palette: c, fonts: f } = look;
    const lines = vars.say.includes('|')
      ? vars.say.split('|').map((x) => x.trim()).filter(Boolean)
      : wrap(vars.say, Math.max(10, Math.ceil(vars.say.length / 3)));
    if (lines.length > 5) throw new Error(`block stacked-lines: ${lines.length} lines, max 5`);
    const size = fit(look.type_scale.h1 * u, 0.74 * W, Math.max(...lines.map((l) => l.length)));
    const step = m.ui_s * 0.75;
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="1"><div id="${p}-box" class="${p}-box"><div id="${p}-bar" class="${p}-bar"></div><div class="${p}-lines">${lines
        .map((l, i) => `<div class="${p}-mask"><div id="${p}-l${i}" class="${p}-l">${esc(l)}</div></div>`).join('')}</div></div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:${place(vars.position)};padding-left:9%;padding-right:9%}
.${p}-box{display:flex;align-items:stretch;gap:${Math.round(28 * u)}px;${scrim(look, u, 0.55)};padding:${Math.round(12 * u)}px ${Math.round(20 * u)}px}
.${p}-bar{width:${Math.round(10 * u)}px;border-radius:${Math.round(5 * u)}px;background:${c.accent};transform-origin:center top}
.${p}-lines{display:flex;flex-direction:column;align-items:flex-start}
.${p}-mask{overflow:hidden;padding:${Math.round(4 * u)}px ${Math.round(14 * u)}px ${Math.round(8 * u)}px 0}
.${p}-l{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${size}px;line-height:1.04;color:${c.ink};white-space:nowrap;${halo(look, u)}}`,
      js: `tl.fromTo("#${p}-box",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},0);
tl.fromTo("#${p}-bar",{scaleY:0},{scaleY:1,duration:${m.enter_s},ease:"${m.enter}"},0.05);
tl.fromTo(".${p}-l",{yPercent:110},{yPercent:0,duration:${m.enter_s},ease:"${m.enter}",stagger:${step.toFixed(3)}},0.15);`,
    };
  },
};
