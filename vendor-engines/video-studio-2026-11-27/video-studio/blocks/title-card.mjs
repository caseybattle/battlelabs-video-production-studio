// Title card: optional kicker, a display title that rises word by word, an accent rule that draws in.
import { halo } from './_lib/legible.mjs';

export default {
  id: 'title-card',
  vars: {
    title: { type: 'string', required: true, maxLength: 40 },
    kicker: { type: 'string', default: '', maxLength: 32 },
  },
  render({ p, vars, look, m, W, u, esc }) {
    const h = halo(look, u);
    const words = vars.title.split(/\s+/);
    const longest = Math.max(...words.map((w) => w.length));
    const size = Math.round(Math.min(look.type_scale.display * u, (0.8 * W) / (longest * 0.66)));
    const { palette: c, fonts: f } = look;
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.9"><div class="${p}-inner">
  ${vars.kicker ? `<div id="${p}-kicker" class="${p}-kicker">${esc(vars.kicker)}</div>` : ''}
  <h1 id="${p}-title" class="${p}-title">${words.map((w, i) => `<span id="${p}-w${i}" class="${p}-w">${esc(w)}</span>`).join(' ')}</h1>
  <div id="${p}-rule" class="${p}-rule"></div>
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:10%}
.${p}-inner{display:flex;flex-direction:column;align-items:center;gap:${Math.round(28 * u)}px;text-align:center}
.${p}-kicker{font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${Math.round(look.type_scale.body * u)}px;color:${c.ink};${h}}
.${p}-title{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${size}px;line-height:1.02;color:${c.ink};margin:0;${h}}
.${p}-w{display:inline-block}
.${p}-rule{width:${Math.round(0.18 * W)}px;height:${Math.round(10 * u)}px;border-radius:${Math.round(5 * u)}px;background:${c.accent}}`,
      js: `${vars.kicker ? `tl.fromTo("#${p}-kicker",{opacity:0,y:${Math.round(24 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},0.1);` : ''}
tl.fromTo(".${p}-w",{opacity:0,y:${Math.round(0.45 * size)}},{opacity:1,y:0,duration:${m.enter_s},ease:"${m.enter}",stagger:${m.stagger}},0.2);
tl.fromTo("#${p}-rule",{scaleX:0},{scaleX:1,duration:${m.enter_s},ease:"${m.enter}"},0.45);`,
    };
  },
};
