// Broadcast meter (heat-broadcast look): a flat panel with a label and a value, and one horizontal bar that fills to `fill`
// (0-1) in its kind's colour. Optional `zone` (0-1): a red zone from the left with its own label (speed too low), and
// optional `mark` (0-1): a tick line with a label (the $20,000 cap, the first savings goal). Value counts are the
// spec's text, never computed. Original code.
import { kindCol, POS, place } from './_lib/hx.mjs';

export default {
  id: 'hx-bar',
  vars: {
    label: { type: 'string', required: true, maxLength: 48 },
    value: { type: 'string', default: '', maxLength: 24 },
    fill: { type: 'number', required: true },
    kind: { type: 'enum', options: ['loss', 'ok', 'accent', 'ink'], default: 'accent' },
    zone: { type: 'number', default: -1 },
    zone_label: { type: 'string', default: '', maxLength: 40 },
    mark: { type: 'number', default: -1 },
    mark_label: { type: 'string', default: '', maxLength: 32 },
    foot: { type: 'string', default: '', maxLength: 60 },
    at: { type: 'number', default: 0.2 },
    fill_s: { type: 'number', default: 1.4 },
    foot_at: { type: 'number', default: -1 },
    position: { type: 'enum', options: POS, default: 'center' },
    width: { type: 'number', default: 0.6 },
  },
  render({ p, vars, look, m, W, u, esc }) {
    const c = look.palette, f = look.fonts;
    const col = kindCol(look, vars.kind), loss = kindCol(look, 'loss');
    const bw = Math.round(vars.width * W), bh = Math.round(34 * u);
    const pct = (x) => `${(Math.max(0, Math.min(1, x)) * 100).toFixed(2)}%`;
    const a = vars.at, done = a + 0.2 + vars.fill_s;
    const js = [
      `tl.fromTo("#${p}-panel",{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0% 0 0)",duration:${m.ui_s},ease:"${m.enter}"},${Math.max(0, a - 0.1).toFixed(3)});`,
      `tl.fromTo("#${p}-fill",{scaleX:0},{scaleX:1,duration:${vars.fill_s},ease:"${m.camera}"},${(a + 0.2).toFixed(3)});`,
    ];
    if (vars.value) js.push(`tl.fromTo("#${p}-val",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},${(a + 0.2).toFixed(3)});`);
    if (vars.zone >= 0) js.push(`tl.fromTo("#${p}-zone",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},${(a + 0.3).toFixed(3)});`);
    if (vars.mark >= 0) js.push(`tl.fromTo("#${p}-mark",{opacity:0,y:${Math.round(-10 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},${(a + 0.4).toFixed(3)});`);
    if (vars.foot) js.push(`tl.fromTo("#${p}-foot",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},${(vars.foot_at >= 0 ? vars.foot_at : done).toFixed(3)});`);
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.95"><div id="${p}-panel" class="${p}-panel">
<div class="${p}-head"><span class="${p}-lab">${esc(vars.label)}</span>${vars.value ? `<span id="${p}-val" class="${p}-val" style="color:${col}">${esc(vars.value)}</span>` : ''}</div>
<div class="${p}-track">${vars.zone >= 0 ? `<div id="${p}-zone" class="${p}-zone" style="width:${pct(vars.zone)}"></div>` : ''}<div id="${p}-fill" class="${p}-fill" style="width:${pct(vars.fill)}"></div>${vars.mark >= 0 ? `<div id="${p}-mark" class="${p}-mark" style="left:${pct(vars.mark)}"><span class="${p}-ml">${esc(vars.mark_label)}</span></div>` : ''}</div>
${vars.zone >= 0 && vars.zone_label ? `<div class="${p}-zl" style="width:${pct(vars.zone)}">${esc(vars.zone_label)}</div>` : ''}
${vars.foot ? `<div id="${p}-foot" class="${p}-foot">${esc(vars.foot)}</div>` : ''}
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;${place(vars.position)}}
.${p}-panel{width:${bw}px;display:flex;flex-direction:column;gap:${Math.round(16 * u)}px;background:${c.bg}f0;border-left:${Math.round(8 * u)}px solid ${c.accent};padding:${Math.round(28 * u)}px ${Math.round(34 * u)}px}
.${p}-head{display:flex;align-items:baseline;justify-content:space-between;gap:${Math.round(20 * u)}px}
.${p}-lab{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(56 * u)}px;line-height:1;color:${c.ink};text-transform:uppercase}
.${p}-val{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(64 * u)}px;line-height:1;font-variant-numeric:tabular-nums}
.${p}-track{position:relative;height:${bh}px;background:${c.surface};margin-top:${vars.mark >= 0 ? Math.round(44 * u) : 0}px}
.${p}-zone{position:absolute;left:0;top:0;bottom:0;background:${loss}55;border-right:${Math.round(3 * u)}px solid ${loss}}
.${p}-fill{position:absolute;left:0;top:${Math.round(8 * u)}px;bottom:${Math.round(8 * u)}px;background:${col};transform-origin:left center}
.${p}-mark{position:absolute;top:-${Math.round(44 * u)}px;bottom:-${Math.round(6 * u)}px;width:${Math.round(4 * u)}px;margin-left:-${Math.round(2 * u)}px;background:${c.ink}}
.${p}-ml{position:absolute;right:${Math.round(10 * u)}px;top:0;white-space:nowrap;font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${Math.round(30 * u)}px;line-height:1;color:${c.ink}}
.${p}-zl{font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${Math.round(30 * u)}px;color:${loss};white-space:nowrap}
.${p}-foot{font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${Math.round(34 * u)}px;color:${c.ink}}`,
      js: js.join('\n'),
    };
  },
};
