// Chapter card: an accent badge with the chapter number pops in, an accent rule draws, then the title rises word by word.
// Left-aligned, on a look-driven scrim so it holds over a plate. Badge-plus-headline layout adapted from the HyperFrames
// registry block lt-kicker-name (accent tag, heavy name, drawn rule), scaled up to a full-frame card.
import { halo, scrim, onAccent, fit } from './_lib/legible.mjs';

export default {
  id: 'chapter-card',
  vars: {
    number: { type: 'string', required: true, maxLength: 4 },
    title: { type: 'string', required: true, maxLength: 40 },
  },
  render({ p, vars, look, m, W, u, esc }) {
    const { palette: c, fonts: f } = look;
    const words = vars.title.split(/\s+/).filter(Boolean);
    const size = fit(look.type_scale.h1 * u, 0.74 * W, Math.max(...words.map((w) => w.length)));
    const badge = Math.round(look.type_scale.h1 * 1.25 * u);
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.9"><div id="${p}-col" class="${p}-col">
  <div id="${p}-badge" class="${p}-badge">${esc(vars.number)}</div>
  <div id="${p}-rule" class="${p}-rule"></div>
  <h1 class="${p}-title">${words.map((w, i) => `<span id="${p}-w${i}" class="${p}-w">${esc(w)}</span>`).join(' ')}</h1>
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:flex-start;padding:0 12%}
.${p}-col{display:flex;flex-direction:column;align-items:flex-start;gap:${Math.round(30 * u)}px;${scrim(look, u, 0.5)};padding:${Math.round(20 * u)}px}
.${p}-badge{display:flex;align-items:center;justify-content:center;min-width:${badge}px;height:${badge}px;padding:0 ${Math.round(22 * u)}px;border-radius:${Math.round(22 * u)}px;background:${c.accent};color:${onAccent(c)};font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(badge * 0.56)}px;font-variant-numeric:tabular-nums}
.${p}-rule{width:${Math.round(0.22 * W)}px;height:${Math.round(8 * u)}px;border-radius:${Math.round(4 * u)}px;background:${c.accent};transform-origin:left center}
.${p}-title{margin:0;font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${size}px;line-height:1.04;color:${c.ink};${halo(look, u)}}
.${p}-w{display:inline-block}`,
      js: `tl.fromTo("#${p}-col",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},0);
tl.fromTo("#${p}-badge",{opacity:0,scale:0.6},{opacity:1,scale:1,duration:${m.ui_s * 2},ease:"${m.pop}"},0.1);
tl.fromTo("#${p}-rule",{scaleX:0},{scaleX:1,duration:${m.enter_s},ease:"${m.enter}"},${(0.1 + m.ui_s).toFixed(3)});
tl.fromTo(".${p}-w",{opacity:0,y:${Math.round(size * 0.45)}},{opacity:1,y:0,duration:${m.enter_s},ease:"${m.enter}",stagger:${m.stagger}},${(0.2 + m.ui_s).toFixed(3)});`,
    };
  },
};
