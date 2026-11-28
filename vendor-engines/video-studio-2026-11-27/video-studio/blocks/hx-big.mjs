// Big value (heat-broadcast look): one figure or short word set huge in the condensed face, in its kind's colour
// (loss = red, ok = green, accent = orange, ink = off-white), with an optional label under it and an optional lock icon.
// With `old`, the old value shows first, a red bar strikes it at `strike_at`, it drops away and the new value slams in
// (cold open: "CASH" struck, "$0" lands). On a flat panel when `panel` (for footage). Original code.
import { kindCol, ICON, POS, place } from './_lib/hx.mjs';
import { fit } from './_lib/legible.mjs';

export default {
  id: 'hx-big',
  vars: {
    value: { type: 'string', required: true, maxLength: 24 },
    kind: { type: 'enum', options: ['loss', 'ok', 'accent', 'ink'], default: 'accent' },
    label: { type: 'string', default: '', maxLength: 60 },
    old: { type: 'string', default: '', maxLength: 24 },
    strike_at: { type: 'number', default: 1.2 },
    at: { type: 'number', default: 0.15 },
    label_at: { type: 'number', default: -1 },
    icon: { type: 'enum', options: ['none', 'lock', 'bad', 'ok'], default: 'none' },
    position: { type: 'enum', options: POS, default: 'center' },
    size: { type: 'number', default: 1 },
    panel: { type: 'boolean', default: true },
  },
  render({ p, vars, look, m, W, H, u, esc }) {
    const c = look.palette, f = look.fonts;
    const col = kindCol(look, vars.kind);
    const chars = Math.max(vars.value.length, vars.old.length, 2);
    const vs = Math.round(fit(Math.min(H * 0.36, 240 * u) * vars.size, 0.8 * W, chars, 0.5));
    const land = vars.old ? vars.strike_at + 0.35 : vars.at;
    const la = vars.label_at >= 0 ? vars.label_at : land + 0.35;
    const js = [`tl.fromTo("#${p}-panel",{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0% 0 0)",duration:${m.ui_s},ease:"${m.enter}"},${Math.max(0, vars.at - 0.1).toFixed(3)});`];
    if (vars.old) {
      js.push(`tl.fromTo("#${p}-old",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},${vars.at});`);
      js.push(`tl.fromTo("#${p}-ox",{scaleX:0},{scaleX:1,duration:${(m.ui_s * 0.8).toFixed(3)},ease:"${m.enter}"},${vars.strike_at});`);
      js.push(`tl.fromTo("#${p}-ow",{opacity:1,y:0},{opacity:0,y:${Math.round(vs * 0.3)},duration:${m.exit_s},ease:"${m.exit}",immediateRender:false},${(vars.strike_at + 0.3).toFixed(3)});`);
    }
    js.push(`tl.fromTo("#${p}-val",{opacity:0,scale:1.25},{opacity:1,scale:1,duration:${(m.ui_s * 1.2).toFixed(3)},ease:"${m.pop}"},${land.toFixed(3)});`);
    if (vars.icon !== 'none') js.push(`tl.fromTo("#${p}-ic",{opacity:0,scale:0.5},{opacity:1,scale:1,duration:${(m.ui_s * 1.4).toFixed(3)},ease:"${m.pop}"},${(land + 0.2).toFixed(3)});`);
    if (vars.label) js.push(`tl.fromTo("#${p}-lab",{opacity:0,y:${Math.round(14 * u)}},{opacity:1,y:0,duration:${m.enter_s},ease:"${m.enter}"},${la.toFixed(3)});`);
    const icS = Math.round(vs * 0.55);
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.95"><div id="${p}-panel" class="${p}-panel">
<div class="${p}-stack">${vars.old ? `<div id="${p}-ow" class="${p}-ow"><span id="${p}-old" class="${p}-old">${esc(vars.old)}</span><div id="${p}-ox" class="${p}-ox"></div></div>` : ''}
<div class="${p}-line">${vars.icon !== 'none' ? `<div id="${p}-ic" class="${p}-ic"><svg viewBox="0 0 24 24" class="${p}-svg">${ICON[vars.icon]}</svg></div>` : ''}<span id="${p}-val" class="${p}-val">${esc(vars.value)}</span></div></div>
${vars.label ? `<div id="${p}-lab" class="${p}-lab">${esc(vars.label)}</div>` : ''}
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;${place(vars.position)}}
.${p}-panel{display:flex;flex-direction:column;align-items:center;gap:${Math.round(10 * u)}px;${vars.panel ? `background:${c.bg}f0;padding:${Math.round(28 * u)}px ${Math.round(56 * u)}px;border-bottom:${Math.round(8 * u)}px solid ${col};` : ''}}
.${p}-stack{display:grid}
.${p}-stack>*{grid-area:1/1;display:flex;align-items:center;justify-content:center}
.${p}-ow{position:relative}
.${p}-old{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${vs}px;line-height:1;color:${c.ink}}
.${p}-ox{position:absolute;left:-4%;right:-4%;top:48%;height:${Math.round(vs * 0.08)}px;background:${kindCol(look, 'loss')};transform-origin:left center}
.${p}-line{gap:${Math.round(24 * u)}px}
.${p}-val{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${vs}px;line-height:1;color:${col};font-variant-numeric:tabular-nums}
.${p}-ic{width:${icS}px;height:${icS}px;display:flex;align-items:center;justify-content:center}
.${p}-svg{width:100%;height:100%;fill:none;stroke:${col};stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.${p}-lab{font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${Math.round(look.type_scale.body * 1.05 * u)}px;color:${c.ink};text-align:center;max-width:${Math.round(0.7 * W)}px}`,
      js: js.join('\n'),
    };
  },
};
