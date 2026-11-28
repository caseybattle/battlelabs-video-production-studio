// Broadcast chrome (heat-broadcast look): the persistent bug row, locked to the frame. Top-right: a 1-15 progress strip (one flat
// segment per mistake: done = off-white, current = brand orange, still to come = grey) with a "03 / 15" counter above it.
// Top-left: the source line in two short lines. Static by default, so it reads as one continuous layer across hard cuts;
// `enter_at` fades it in once, `pulse_at` pops the current segment when the count changes. The source line keeps one id
// (hx-chrome-src) in every shot on purpose: it is one continuous piece of text, and qa readcheck keys text by id. Original code.
import { split } from './_lib/hx.mjs';

export default {
  id: 'hx-chrome',
  vars: {
    n: { type: 'number', default: 0 },
    total: { type: 'number', default: 15 },
    strip: { type: 'boolean', default: true },
    sources: { type: 'string', default: '', maxLength: 200 },
    enter_at: { type: 'number', default: -1 },
    pulse_at: { type: 'number', default: -1 },
  },
  render({ p, vars, look, m, u, esc }) {
    const c = look.palette, f = look.fonts;
    const n = Math.round(vars.n), N = Math.round(vars.total);
    const segW = Math.round(24 * u), segH = Math.round(9 * u), gap = Math.round(5 * u);
    const segs = Array.from({ length: N }, (_, i) => {
      const k = i + 1, col = k < n ? c.ink : k === n ? c.accent : c.mid;
      const op = k < n ? 0.85 : k === n ? 1 : 0.35;
      return `<div id="${p}-s${k}" class="${p}-seg" style="background:${col};opacity:${op}"></div>`;
    }).join('');
    const pad = (x) => String(x).padStart(2, '0');
    const lines = split(vars.sources).filter(Boolean);
    const js = [];
    if (vars.enter_at >= 0) js.push(`tl.fromTo("#${p}-in",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},${vars.enter_at});`);
    if (vars.pulse_at >= 0 && n >= 1) js.push(`tl.fromTo("#${p}-s${n}",{scaleY:0.2},{scaleY:1,duration:${m.ui_s * 1.6},ease:"${m.pop}"},${vars.pulse_at});
tl.fromTo("#${p}-num",{opacity:0,y:${Math.round(12 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},${vars.pulse_at});`);
    return {
      fixed: true,
      html: `<div id="${p}" class="${p}-wrap" data-depth="1"><div id="${p}-in" class="${p}-in">
${lines.length ? `<div id="hx-chrome-src" class="${p}-src">${lines.map((l) => `<div>${esc(l)}</div>`).join('')}</div>` : ''}
${vars.strip && n >= 1 ? `<div id="${p}-bug" class="${p}-bug"><div id="${p}-num" class="${p}-num"><span class="${p}-cur">${pad(n)}</span><span class="${p}-tot"> / ${pad(N)}</span></div><div class="${p}-row">${segs}</div></div>` : ''}
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;pointer-events:none}
.${p}-in{position:absolute;inset:0}
.${p}-src{position:absolute;left:0;top:${Math.round(10 * u)}px;font-family:'${f.body.family}';font-weight:600;font-size:${Math.round(28 * u)}px;line-height:1.25;color:${c.ink};opacity:0.62;white-space:nowrap;text-shadow:0 ${Math.round(2 * u)}px ${Math.round(6 * u)}px rgba(0,0,0,0.6)}
.${p}-bug{position:absolute;right:0;top:${Math.round(10 * u)}px;display:flex;flex-direction:column;align-items:flex-end;gap:${Math.round(8 * u)}px}
.${p}-num{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(40 * u)}px;line-height:1;color:${c.ink};font-variant-numeric:tabular-nums}
.${p}-cur{color:${c.accent}}
.${p}-tot{color:${c.mid}}
.${p}-row{display:flex;gap:${gap}px}
.${p}-seg{width:${segW}px;height:${segH}px;transform-origin:center bottom}`,
      js: js.join('\n'),
    };
  },
};
