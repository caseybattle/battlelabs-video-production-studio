// Before / after split: two surface panels, stacked in portrait and side by side in landscape. The "before" panel slides in
// with a muted tag, an accent divider draws between them, then the "after" panel arrives from the far side with an accent
// tag and edge and settles on a spring. Text only: both states are the spec's copy.
// Two-state layout adapted from the HyperFrames registry component comparison-split.
import { onAccent } from './_lib/legible.mjs';

export default {
  id: 'before-after',
  vars: {
    before: { type: 'string', required: true, maxLength: 80 },
    after: { type: 'string', required: true, maxLength: 80 },
    before_label: { type: 'string', default: 'Before', maxLength: 16 },
    after_label: { type: 'string', default: 'After', maxLength: 16 },
  },
  render({ p, vars, look, m, W, H, u, esc }) {
    const { palette: c, fonts: f } = look;
    const tall = H > W;
    const longest = Math.max(vars.before.length, vars.after.length);
    const size = Math.round(look.type_scale.h2 * u * (longest > 40 ? 0.7 : 0.85));
    const off = Math.round(60 * u), t1 = 0.1, t2 = t1 + m.ui_s * 1.5, t3 = t2 + m.ui_s;
    const panel = (k, label, text, tagBg, tagInk) => `<div id="${p}-${k}" class="${p}-panel ${p}-${k}">
    <div class="${p}-tag" style="background:${tagBg};color:${tagInk}">${esc(label)}</div>
    <div class="${p}-txt">${esc(text)}</div>
  </div>`;
    const axis = tall ? 'y' : 'x';
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.9"><div class="${p}-split">
  ${panel('b', vars.before_label, vars.before, c.mid, c.surface)}
  <div id="${p}-div" class="${p}-div"></div>
  ${panel('a', vars.after_label, vars.after, c.accent, onAccent(c))}
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:${tall ? '0 7%' : '0 8%'}}
.${p}-split{display:flex;flex-direction:${tall ? 'column' : 'row'};align-items:stretch;gap:${Math.round(28 * u)}px;width:100%}
.${p}-panel{flex:1;display:flex;flex-direction:column;align-items:flex-start;gap:${Math.round(20 * u)}px;background:${c.surface};border-radius:${Math.round(26 * u)}px;padding:${Math.round(44 * u)}px;box-shadow:0 ${Math.round(16 * u)}px ${Math.round(50 * u)}px rgba(0,0,0,0.25)}
.${p}-a{box-shadow:0 0 0 ${Math.round(5 * u)}px ${c.accent},0 ${Math.round(16 * u)}px ${Math.round(50 * u)}px rgba(0,0,0,0.25)}
.${p}-b .${p}-txt{opacity:0.72}
.${p}-tag{padding:${Math.round(6 * u)}px ${Math.round(18 * u)}px;border-radius:999px;font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(look.type_scale.caption * u)}px}
.${p}-txt{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${size}px;line-height:1.12;color:${c.ink}}
.${p}-div{flex:none;${tall ? `height:${Math.round(8 * u)}px;width:30%;align-self:center` : `width:${Math.round(8 * u)}px;height:30%;align-self:center`};border-radius:${Math.round(4 * u)}px;background:${c.accent}}`,
      js: `tl.fromTo("#${p}-b",{opacity:0,${axis}:${-off}},{opacity:1,${axis}:0,duration:${m.enter_s},ease:"${m.enter}"},${t1});
tl.fromTo("#${p}-div",{${tall ? 'scaleX' : 'scaleY'}:0},{${tall ? 'scaleX' : 'scaleY'}:1,duration:${m.ui_s * 1.5},ease:"${m.enter}"},${t2.toFixed(3)});
tl.fromTo("#${p}-a",{opacity:0,${axis}:${off}},{opacity:1,${axis}:0,duration:${m.enter_s},ease:"${m.enter}"},${t3.toFixed(3)});
tl.fromTo("#${p}-a",{scale:0.96},{scale:1,duration:${m.ui_s * 2},ease:"${m.pop}",immediateRender:false},${(t3 + m.enter_s * 0.5).toFixed(3)});`,
    };
  },
};
