// Bar chart, horizontal (reads in 9:16 and 16:9): a surface card with an optional title; each row's label rises, its bar
// grows from zero in reading order, and its value lands in a right-aligned column. The largest bar takes the accent, the rest the
// look's mid colour. Data is the spec's only: labels "A | B | C", values "12, 30, 18".
// Technique adapted from the HyperFrames registry component animated-bar-chart and block data-chart (staggered reveal).
import { list, numbers } from './_lib/legible.mjs';

export default {
  id: 'bar-chart',
  vars: {
    labels: { type: 'string', required: true, maxLength: 160 },
    values: { type: 'string', required: true, maxLength: 80 },
    title: { type: 'string', default: '', maxLength: 48 },
    suffix: { type: 'string', default: '', maxLength: 6 },
  },
  render({ p, vars, look, m, W, H, u, esc }) {
    const { palette: c, fonts: f } = look;
    const labels = list('bar-chart', 'labels', vars.labels, 6);
    const vals = numbers('bar-chart', 'values', vars.values, labels.length);
    if (vals.some((v) => v < 0)) throw new Error('block bar-chart: values must be 0 or more');
    const max = Math.max(...vals) || 1, top = vals.indexOf(Math.max(...vals));
    const cap = Math.round(look.type_scale.caption * u), body = Math.round(look.type_scale.body * u);
    const rowStep = m.ui_s * 0.7, t0 = 0.15 + (vars.title ? m.ui_s : 0);
    const rows = labels.map((l, i) => `<div class="${p}-row">
  <div id="${p}-l${i}" class="${p}-lab">${esc(l)}</div>
  <div class="${p}-track"><div id="${p}-b${i}" class="${p}-bar" style="width:${((vals[i] / max) * 100).toFixed(2)}%;background:${i === top ? c.accent : c.mid}"></div><div id="${p}-v${i}" class="${p}-val">${esc(String(vals[i]))}${esc(vars.suffix)}</div></div>
</div>`).join('');
    const js = [`tl.fromTo("#${p}-card",{opacity:0,y:${Math.round(24 * u)}},{opacity:1,y:0,duration:${m.ui_s * 1.5},ease:"${m.enter}"},0);`];
    if (vars.title) js.push(`tl.fromTo("#${p}-title",{opacity:0,y:${Math.round(14 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},0.1);`);
    labels.forEach((_, i) => {
      const t = t0 + i * rowStep;
      js.push(`tl.fromTo("#${p}-l${i}",{opacity:0,y:${Math.round(10 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},${t.toFixed(3)});
tl.fromTo("#${p}-b${i}",{scaleX:0},{scaleX:1,duration:${m.enter_s},ease:"${m.enter}"},${(t + 0.05).toFixed(3)});
tl.fromTo("#${p}-v${i}",{opacity:0,x:${Math.round(-12 * u)}},{opacity:1,x:0,duration:${m.ui_s},ease:"${m.enter}"},${(t + 0.05 + m.enter_s * 0.6).toFixed(3)});`);
    });
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.9"><div id="${p}-card" class="${p}-card">
  ${vars.title ? `<div id="${p}-title" class="${p}-title">${esc(vars.title)}</div>` : ''}
  ${rows}
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0 ${H > W ? 7 : 16}%}
.${p}-card{display:flex;flex-direction:column;gap:${Math.round(26 * u)}px;width:100%;background:${c.surface};border-radius:${Math.round(28 * u)}px;padding:${Math.round(48 * u)}px ${Math.round(48 * u)}px ${Math.round(56 * u)}px;box-shadow:0 ${Math.round(18 * u)}px ${Math.round(60 * u)}px rgba(0,0,0,0.28)}
.${p}-title{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(look.type_scale.h2 * 0.8 * u)}px;line-height:1.1;color:${c.ink};margin-bottom:${Math.round(6 * u)}px}
.${p}-row{display:flex;flex-direction:column;gap:${Math.round(8 * u)}px}
.${p}-lab{font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${cap}px;color:${c.ink}}
.${p}-track{display:flex;align-items:center;gap:${Math.round(16 * u)}px;height:${Math.round(body * 1.15)}px;padding-right:${Math.round(body * 3.2)}px;position:relative}
.${p}-bar{height:100%;min-width:${Math.round(6 * u)}px;border-radius:${Math.round(10 * u)}px;transform-origin:left center}
.${p}-val{position:absolute;right:0;font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${body}px;color:${c.ink};font-variant-numeric:tabular-nums;white-space:nowrap}`,
      js: js.join('\n'),
    };
  },
};
