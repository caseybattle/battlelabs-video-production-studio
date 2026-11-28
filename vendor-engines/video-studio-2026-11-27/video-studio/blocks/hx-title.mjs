// Section opener (heat-broadcast look): a giant condensed number in the brand orange sits on the left from the cut,
// a flat orange rule wipes in beside it, then the title builds word by word in off-white, left-aligned, up to three
// lines. Flat: no glow, no scrim, no gradient (it sits on the plain ground or on a solid panel over footage). Original code.
import { fit } from './_lib/legible.mjs';

export default {
  id: 'hx-title',
  vars: {
    number: { type: 'string', required: true, maxLength: 3 },
    title: { type: 'string', required: true, maxLength: 64 },
    sub: { type: 'string', default: '', maxLength: 60 },
    at: { type: 'number', default: 0.1 },
    panel: { type: 'boolean', default: false },
    sting: { type: 'boolean', default: false },
  },
  render({ p, vars, look, m, W, H, u, esc, sb }) {
    const c = look.palette, f = look.fonts;
    const numSize = Math.round(Math.min(H * 0.4, 230 * u));
    const words = vars.title.split(/\s+/).filter(Boolean);
    const colW = W - numSize * 0.62 * Math.max(1, vars.number.length) - 80 * u;
    const longest = Math.max(...words.map((w) => w.length));
    const tSize = fit(look.type_scale.h1 * 0.82 * u, colW, Math.max(longest, Math.ceil(vars.title.length / 3)), 0.5);
    const a = vars.at;
    const js = [
      // the number is on screen from the cut (no rise): an opener never starts on an empty dark frame (qa black-silence)
      `tl.fromTo("#${p}-num",{scale:1.06},{scale:1,duration:${m.enter_s},ease:"${m.enter}"},0);`,
      `tl.fromTo("#${p}-rule",{scaleX:0},{scaleX:1,duration:${m.enter_s},ease:"${m.enter}"},${(a + 0.15).toFixed(3)});`,
      `tl.fromTo(".${p}-w",{opacity:0,y:${Math.round(tSize * 0.4)}},{opacity:1,y:0,duration:${m.enter_s},ease:"${m.enter}",stagger:${(m.stagger * 1.6).toFixed(3)}},${(a + 0.25).toFixed(3)});`,
    ];
    if (vars.sub) js.push(`tl.fromTo("#${p}-sub",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},${(a + 0.6).toFixed(3)});`);
    // sting: a flat orange plate covers the whole frame on the cut and wipes off to the right in 0.3 s (broadcast
    // stinger), so an opener never starts on an empty dark frame
    if (vars.sting) js.unshift(`tl.fromTo("#${p}-sting",{clipPath:"inset(0 0% 0 0%)"},{clipPath:"inset(0 0% 0 100%)",duration:${m.ui_s},ease:"${m.exit}"},0);`);
    if (vars.panel) js.unshift(`tl.fromTo("#${p}-panel",{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0% 0 0)",duration:${m.ui_s},ease:"${m.enter}"},${Math.max(0, a - 0.1).toFixed(3)});`);
    return {
      html: `${vars.sting ? `<div id="${p}-sting" class="${p}-sting"></div>` : ''}<div id="${p}" class="${p}-wrap" data-depth="0.9"><div id="${p}-panel" class="${p}-panel">
<div class="${p}-mask"><div id="${p}-num" class="${p}-num">${esc(vars.number)}</div></div>
<div class="${p}-col"><div id="${p}-rule" class="${p}-rule"></div>
<div class="${p}-title">${words.map((w, i) => `<span id="${p}-w${i}" class="${p}-w">${esc(w)}</span>`).join(' ')}</div>
${vars.sub ? `<div id="${p}-sub" class="${p}-sub">${esc(vars.sub)}</div>` : ''}</div>
</div></div>`,
      css: `.${p}-sting{position:absolute;left:${-Math.round(sb?.x ?? 0)}px;top:${-Math.round(sb?.y ?? 0)}px;width:${Math.round(1920 * u)}px;height:${Math.round(1080 * u)}px;background:${c.accent};z-index:5}
.${p}-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:flex-start}
.${p}-panel{display:flex;align-items:center;gap:${Math.round(44 * u)}px;${vars.panel ? `background:${c.bg};padding:${Math.round(36 * u)}px ${Math.round(56 * u)}px ${Math.round(36 * u)}px ${Math.round(40 * u)}px;` : ''}}
.${p}-mask{overflow:hidden;line-height:0.86}
.${p}-num{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${numSize}px;line-height:0.86;color:${c.accent};font-variant-numeric:tabular-nums;letter-spacing:-0.02em}
.${p}-col{display:flex;flex-direction:column;align-items:flex-start;gap:${Math.round(22 * u)}px;max-width:${Math.round(colW)}px}
.${p}-rule{width:${Math.round(140 * u)}px;height:${Math.round(10 * u)}px;background:${c.accent};transform-origin:left center}
.${p}-title{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${tSize}px;line-height:1.0;color:${c.ink};text-transform:uppercase;text-wrap:balance}
.${p}-w{display:inline-block}
.${p}-sub{font-family:'${f.body.family}';font-weight:600;font-size:${Math.round(look.type_scale.body * u)}px;color:${c.mid}}`,
      js: js.join('\n'),
    };
  },
};
