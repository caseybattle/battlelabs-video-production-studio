// Quote card: a surface card settles, an oversize quote mark pops, the quote reveals word by word at reading pace, then a
// rule draws and the attribution fades in. The opaque card keeps it readable over any plate. Copy is the spec's, verbatim.
// Reveal order adapted from the HyperFrames registry component testimonial-proof-card (no avatar, no stars, no UI chrome).
import { accentText } from './_lib/legible.mjs';

export default {
  id: 'quote-card',
  vars: {
    quote: { type: 'string', required: true, maxLength: 160 },
    author: { type: 'string', required: true, maxLength: 40 },
    role: { type: 'string', default: '', maxLength: 48 },
  },
  render({ p, vars, look, m, W, H, u, esc }) {
    const { palette: c, fonts: f } = look;
    const words = vars.quote.split(/\s+/).filter(Boolean);
    const size = Math.round(look.type_scale.body * u * (vars.quote.length > 90 ? 1 : 1.25));
    const stagger = Math.min(m.stagger, 1 / words.length);
    const tq = 0.1 + m.ui_s, tA = tq + stagger * words.length + m.ui_s;
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.9"><div id="${p}-card" class="${p}-card">
  <div id="${p}-mark" class="${p}-mark">&#8220;</div>
  <p class="${p}-q">${words.map((w, i) => `<span class="${p}-w">${esc(w)}</span>`).join(' ')}</p>
  <div id="${p}-rule" class="${p}-rule"></div>
  <div id="${p}-by" class="${p}-by"><span class="${p}-a">${esc(vars.author)}</span>${vars.role ? `<span class="${p}-role">${esc(vars.role)}</span>` : ''}</div>
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0 ${H > W ? 7 : 18}%}
.${p}-card{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:${Math.round(22 * u)}px;width:100%;background:${c.surface};border-radius:${Math.round(28 * u)}px;padding:${Math.round(look.type_scale.display * 0.75 * u)}px ${Math.round(56 * u)}px ${Math.round(52 * u)}px;box-shadow:0 ${Math.round(18 * u)}px ${Math.round(60 * u)}px rgba(0,0,0,0.28)}
.${p}-mark{position:absolute;left:${Math.round(40 * u)}px;top:${Math.round(-6 * u)}px;font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(look.type_scale.display * 1.2 * u)}px;line-height:1;color:${accentText({ ...c, bg: c.surface })}}
.${p}-q{margin:0;font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${size}px;line-height:1.28;color:${c.ink}}
.${p}-w{display:inline-block}
.${p}-rule{width:${Math.round(90 * u)}px;height:${Math.round(6 * u)}px;border-radius:${Math.round(3 * u)}px;background:${c.accent};transform-origin:left center}
.${p}-by{display:flex;flex-direction:column;gap:${Math.round(4 * u)}px;font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${Math.round(look.type_scale.caption * u)}px;color:${c.ink}}
.${p}-a{font-weight:700}
.${p}-role{opacity:0.75}`,
      js: `tl.fromTo("#${p}-card",{opacity:0,y:${Math.round(30 * u)},scale:0.97},{opacity:1,y:0,scale:1,duration:${m.enter_s},ease:"${m.enter}"},0);
tl.fromTo("#${p}-mark",{opacity:0,scale:0.5},{opacity:1,scale:1,duration:${m.ui_s * 2},ease:"${m.pop}"},${(0.1 + m.ui_s * 0.5).toFixed(3)});
tl.fromTo(".${p}-w",{opacity:0,y:${Math.round(size * 0.3)}},{opacity:1,y:0,duration:${m.ui_s * 1.5},ease:"${m.enter}",stagger:${stagger.toFixed(4)}},${tq.toFixed(3)});
tl.fromTo("#${p}-rule",{scaleX:0},{scaleX:1,duration:${m.ui_s * 1.5},ease:"${m.enter}"},${tA.toFixed(3)});
tl.fromTo("#${p}-by",{opacity:0,y:${Math.round(12 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},${(tA + m.ui_s * 0.5).toFixed(3)});`,
    };
  },
};
