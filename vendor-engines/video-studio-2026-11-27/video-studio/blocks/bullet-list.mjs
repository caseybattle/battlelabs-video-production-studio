// Bullet list: an optional heading, then up to five rows, one per beat: the marker pops (dot, drawn check or numbered
// accent disc), the row text slides in from the left behind it. Left-aligned on a look-driven scrim, so it holds over
// footage. Items are "first | second | third". Row rhythm adapted from the HyperFrames registry block mk-specs-list.
import { halo, scrim, onAccent, list, fit, place } from './_lib/legible.mjs';

export default {
  id: 'bullet-list',
  vars: {
    items: { type: 'string', required: true, maxLength: 220 },
    title: { type: 'string', default: '', maxLength: 40 },
    marker: { type: 'enum', options: ['dot', 'check', 'number'], default: 'dot' },
    position: { type: 'enum', options: ['lower', 'center', 'upper'], default: 'center' },
  },
  render({ p, vars, look, m, W, u, esc }) {
    const { palette: c, fonts: f } = look;
    const items = list('bullet-list', 'items', vars.items, 5);
    const size = fit(look.type_scale.body * 1.15 * u, 0.62 * W, Math.max(...items.map((x) => x.length)) * 0.55); // rows may wrap to 2 lines
    const mk = Math.round(size * 1.05);
    const marker = (i) => vars.marker === 'number'
      ? `<div id="${p}-m${i}" class="${p}-m ${p}-num">${i + 1}</div>`
      : vars.marker === 'check'
        ? `<div id="${p}-m${i}" class="${p}-m ${p}-num"><div class="${p}-tick"></div></div>`
        : `<div id="${p}-m${i}" class="${p}-m"><div class="${p}-dot"></div></div>`;
    const step = m.ui_s, t0 = 0.15 + (vars.title ? m.ui_s : 0);
    const js = [`tl.fromTo("#${p}-box",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},0);`];
    if (vars.title) js.push(`tl.fromTo("#${p}-title",{opacity:0,y:${Math.round(16 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},0.1);`);
    items.forEach((_, i) => {
      const t = t0 + i * step;
      js.push(`tl.fromTo("#${p}-m${i}",{opacity:0,scale:0.4},{opacity:1,scale:1,duration:${m.ui_s * 1.5},ease:"${m.pop}"},${t.toFixed(3)});
tl.fromTo("#${p}-t${i}",{opacity:0,x:${Math.round(-36 * u)}},{opacity:1,x:0,duration:${m.ui_s * 1.5},ease:"${m.enter}"},${(t + 0.06).toFixed(3)});`);
    });
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.9"><div id="${p}-box" class="${p}-box">
  ${vars.title ? `<div id="${p}-title" class="${p}-title">${esc(vars.title)}</div>` : ''}
  ${items.map((x, i) => `<div class="${p}-row">${marker(i)}<div id="${p}-t${i}" class="${p}-t">${esc(x)}</div></div>`).join('\n  ')}
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:${place(vars.position)};padding:0 9%}
.${p}-box{display:flex;flex-direction:column;align-items:flex-start;gap:${Math.round(26 * u)}px;max-width:100%;${scrim(look, u, 0.55)};padding:${Math.round(14 * u)}px ${Math.round(20 * u)}px}
.${p}-title{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(look.type_scale.h2 * u)}px;line-height:1.08;color:${c.ink};margin-bottom:${Math.round(8 * u)}px;${halo(look, u)}}
.${p}-row{display:flex;align-items:flex-start;gap:${Math.round(24 * u)}px}
.${p}-m{flex:none;display:flex;align-items:center;justify-content:center;width:${mk}px;height:${Math.round(size * 1.25)}px}
.${p}-num{height:${mk}px;margin-top:${Math.round(size * 0.15)}px;border-radius:50%;background:${c.accent};color:${onAccent(c)};font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(mk * 0.62)}px}
.${p}-dot{width:${Math.round(mk * 0.42)}px;height:${Math.round(mk * 0.42)}px;border-radius:50%;background:${c.accent};box-shadow:0 0 0 ${Math.round(4 * u)}px ${c.bg}}
.${p}-tick{width:${Math.round(mk * 0.24)}px;height:${Math.round(mk * 0.46)}px;border:solid ${onAccent(c)};border-width:0 ${Math.round(mk * 0.11)}px ${Math.round(mk * 0.11)}px 0;transform:translateY(-12%) rotate(45deg)}
.${p}-t{font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${size}px;line-height:1.25;color:${c.ink};${halo(look, u)}}`,
      js: js.join('\n'),
    };
  },
};
