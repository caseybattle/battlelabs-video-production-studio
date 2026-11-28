// Line chart: a surface card; faint gridlines and x labels settle, the series line draws on left to right, each point pops
// as the line reaches it, the area under the line fades in, and the last value lands in an accent tag. Min and max are
// labelled on the left. Data is the spec's only: labels "Mon | Tue | Wed", values "4, 9, 7".
// Technique adapted from the HyperFrames registry block mk-line-graph (dash draw-on, dots popping as the line arrives).
import { list, numbers, onAccent } from './_lib/legible.mjs';

export default {
  id: 'line-chart',
  vars: {
    labels: { type: 'string', required: true, maxLength: 160 },
    values: { type: 'string', required: true, maxLength: 120 },
    title: { type: 'string', default: '', maxLength: 48 },
    suffix: { type: 'string', default: '', maxLength: 6 },
  },
  render({ p, vars, look, m, tokens, W, H, u, esc }) {
    const { palette: c, fonts: f } = look;
    const labels = list('line-chart', 'labels', vars.labels, 12);
    const vals = numbers('line-chart', 'values', vars.values, labels.length);
    if (vals.length < 2) throw new Error('block line-chart: needs at least 2 points');
    const cap = Math.round(look.type_scale.caption * u);
    // plot box in px (inside the card)
    const cw = Math.round((H > W ? 0.86 : 0.68) * W) - Math.round(96 * u);
    const gw = cw - Math.round(cap * 3), gh = Math.round(Math.min(H * 0.32, gw * 0.62));
    const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
    const pad = Math.round(20 * u);
    const pts = vals.map((v, i) => [pad + (i / (vals.length - 1)) * (gw - 2 * pad), pad + (1 - (v - lo) / span) * (gh - 2 * pad)]);
    const len = pts.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]), 0);
    const d = pts.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' ');
    const area = `${d} L${pts[pts.length - 1][0].toFixed(1)} ${gh} L${pts[0][0].toFixed(1)} ${gh} Z`;
    const draw = tokens.durations['hero-long'] * 1.2, t0 = 0.2 + (vars.title ? m.ui_s : 0) + m.ui_s;
    const drawEase = tokens.curves['ease-in-out-cubic'].gsap;
    const sw = Math.round(7 * u), dot = Math.round(11 * u);
    const last = pts[pts.length - 1];
    const js = [`tl.fromTo("#${p}-card",{opacity:0,y:${Math.round(24 * u)}},{opacity:1,y:0,duration:${m.ui_s * 1.5},ease:"${m.enter}"},0);`];
    if (vars.title) js.push(`tl.fromTo("#${p}-title",{opacity:0,y:${Math.round(14 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},0.1);`);
    js.push(`tl.fromTo(".${p}-grid, .${p}-ax",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}",stagger:${m.stagger}},${(t0 - m.ui_s).toFixed(3)});`);
    js.push(`tl.fromTo("#${p}-line",{strokeDashoffset:${len.toFixed(1)}},{strokeDashoffset:0,duration:${draw.toFixed(3)},ease:"${drawEase}"},${t0.toFixed(3)});`);
    pts.forEach((_, i) => js.push(`tl.fromTo("#${p}-d${i}",{scale:0},{scale:1,duration:${m.ui_s},ease:"${m.pop}"},${(t0 + (draw * i) / (pts.length - 1) * 0.92).toFixed(3)});`));
    js.push(`tl.fromTo("#${p}-area",{opacity:0},{opacity:1,duration:${m.enter_s},ease:"${m.enter}"},${(t0 + draw * 0.6).toFixed(3)});`);
    js.push(`tl.fromTo("#${p}-tag",{opacity:0,scale:0.6},{opacity:1,scale:1,duration:${m.ui_s * 2},ease:"${m.pop}"},${(t0 + draw).toFixed(3)});`);
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.9"><div id="${p}-card" class="${p}-card">
  ${vars.title ? `<div id="${p}-title" class="${p}-title">${esc(vars.title)}</div>` : ''}
  <div class="${p}-plot">
    <div class="${p}-yax"><span class="${p}-ax">${esc(String(hi))}${esc(vars.suffix)}</span><span class="${p}-ax">${esc(String(lo))}${esc(vars.suffix)}</span></div>
    <div class="${p}-g" style="width:${gw}px;height:${gh}px">
      <svg class="${p}-svg" width="${gw}" height="${gh}" viewBox="0 0 ${gw} ${gh}">
        <defs><linearGradient id="${p}-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.accent}" stop-opacity="0.35"/><stop offset="1" stop-color="${c.accent}" stop-opacity="0"/></linearGradient></defs>
        ${[0, 0.5, 1].map((k) => `<line class="${p}-grid" x1="0" x2="${gw}" y1="${(pad + k * (gh - 2 * pad)).toFixed(1)}" y2="${(pad + k * (gh - 2 * pad)).toFixed(1)}" stroke="${c.mid}" stroke-opacity="0.35" stroke-width="${Math.max(1, Math.round(2 * u))}"/>`).join('')}
        <path id="${p}-area" d="${area}" fill="url(#${p}-fill)"/>
        <path id="${p}-line" d="${d}" fill="none" stroke="${c.accent}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${len.toFixed(1)}"/>
      </svg>
      ${pts.map((q, i) => `<div id="${p}-d${i}" class="${p}-dot" style="left:${(q[0] - dot).toFixed(1)}px;top:${(q[1] - dot).toFixed(1)}px"></div>`).join('')}
      <div id="${p}-tag" class="${p}-tag" style="right:${(gw - last[0] + dot * 2).toFixed(1)}px;${last[1] < gh / 2 ? `top:${(last[1] + dot).toFixed(1)}px` : `bottom:${(gh - last[1] + dot).toFixed(1)}px`}">${esc(String(vals[vals.length - 1]))}${esc(vars.suffix)}</div>
    </div>
  </div>
  <div class="${p}-xl" style="margin-left:${Math.round(cap * 3)}px;width:${gw}px">${labels.map((l, i) => {
    // inner labels only when every label fits its slot (0.62 em per char, as legible.fit); else just the two ends
    const fits = (gw - 2 * pad) / (labels.length - 1) >= Math.max(...labels.map((x) => x.length)) * cap * 0.62 + cap;
    if (!(i === 0 || i === labels.length - 1 || (labels.length <= 6 && fits))) return '';
    const bw = Math.round(240 * u), x = pts[i][0];
    const box = i === 0 ? `left:${Math.max(0, x - dot).toFixed(1)}px;text-align:left` : i === labels.length - 1 ? `right:${Math.max(0, gw - x - dot).toFixed(1)}px;text-align:right` : `left:${(x - bw / 2).toFixed(1)}px;text-align:center`;
    return `<span class="${p}-ax" style="position:absolute;top:0;width:${bw}px;${box}">${esc(l)}</span>`;
  }).join('')}</div>
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
.${p}-card{display:flex;flex-direction:column;gap:${Math.round(22 * u)}px;width:${cw + Math.round(96 * u)}px;background:${c.surface};border-radius:${Math.round(28 * u)}px;padding:${Math.round(44 * u)}px ${Math.round(48 * u)}px ${Math.round(40 * u)}px;box-shadow:0 ${Math.round(18 * u)}px ${Math.round(60 * u)}px rgba(0,0,0,0.28)}
.${p}-title{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(look.type_scale.h2 * 0.8 * u)}px;line-height:1.1;color:${c.ink}}
.${p}-plot{display:flex;align-items:stretch}
.${p}-yax{width:${Math.round(cap * 3)}px;display:flex;flex-direction:column;justify-content:space-between;padding:${pad - Math.round(cap * 0.6)}px 0}
.${p}-ax{font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${cap}px;color:${c.ink};opacity:0.8;white-space:nowrap}
.${p}-g{position:relative}
.${p}-svg{position:absolute;left:0;top:0;overflow:visible}
.${p}-dot{position:absolute;width:${dot * 2}px;height:${dot * 2}px;border-radius:50%;background:${c.surface};border:${Math.round(5 * u)}px solid ${c.accent};box-sizing:border-box}
.${p}-tag{position:absolute;padding:${Math.round(6 * u)}px ${Math.round(16 * u)}px;border-radius:${Math.round(10 * u)}px;background:${c.accent};color:${onAccent(c)};font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(look.type_scale.body * u)}px;white-space:nowrap;transform-origin:right bottom}
.${p}-xl{position:relative;height:${Math.round(cap * 1.3)}px}`,
      js: js.join('\n'),
    };
  },
};
