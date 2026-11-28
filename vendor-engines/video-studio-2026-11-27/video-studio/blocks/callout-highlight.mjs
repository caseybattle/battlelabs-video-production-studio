// Callout highlight: a sentence rises in, then an accent marker band sweeps left to right behind one key phrase and the
// phrase's ink flips to the colour that reads on the accent. Usable as a shot's text style (takes `say`; highlights the
// last word unless `highlight` names a phrase from the sentence).
// Marker sweep adapted from the HyperFrames registry components marker-highlight and inline-highlight.
import { halo, scrim, onAccent, fit, place } from './_lib/legible.mjs';

const bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');

export default {
  id: 'callout-highlight',
  vars: {
    say: { type: 'string', required: true, maxLength: 90 },
    highlight: { type: 'string', default: '', maxLength: 32 },
    position: { type: 'enum', options: ['lower', 'center', 'upper'], default: 'center' },
  },
  render({ p, vars, look, m, W, u, esc }) {
    const { palette: c, fonts: f } = look;
    const words = vars.say.split(/\s+/).filter(Boolean);
    const want = (vars.highlight || words[words.length - 1]).split(/\s+/).map(bare).filter(Boolean);
    const s = words.findIndex((_, i) => want.every((w, k) => bare(words[i + k] || '') === w));
    if (s < 0) throw new Error(`block callout-highlight: highlight "${vars.highlight}" is not a phrase of "${vars.say}"`);
    const e = s + want.length;
    const phrase = words.slice(s, e).join(' ');
    const size = fit(look.type_scale.h2 * 1.05 * u, 0.78 * W, Math.max(phrase.length + 1, ...words.map((w) => w.length)));
    const span = (w, i) => `<span class="${p}-w">${esc(w)}</span>`;
    const tSweep = 0.2 + words.length * m.stagger + m.enter_s * 0.6;
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="1"><div id="${p}-box" class="${p}-box"><p class="${p}-line">${[
        ...words.slice(0, s).map(span),
        `<span class="${p}-ph"><span id="${p}-band" class="${p}-band"></span><span id="${p}-pt" class="${p}-pt">${words.slice(s, e).map(span).join(' ')}</span></span>`,
        ...words.slice(e).map(span),
      ].join(' ')}</p></div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:${place(vars.position)};padding-left:9%;padding-right:9%}
.${p}-box{${scrim(look, u, 0.55)};padding:${Math.round(10 * u)}px ${Math.round(22 * u)}px}
.${p}-line{margin:0;text-align:center;font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${size}px;line-height:1.3;color:${c.ink};${halo(look, u)}}
.${p}-w{display:inline-block}
.${p}-ph{position:relative;display:inline-block;white-space:nowrap;padding:0 0.12em}
.${p}-band{position:absolute;left:0;right:0;top:0.12em;bottom:0.02em;border-radius:0.12em;background:${c.accent};transform-origin:left center}
.${p}-pt{position:relative;text-shadow:none}`,
      js: `tl.fromTo("#${p}-box",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},0.05);
tl.fromTo(".${p}-w",{opacity:0,y:${Math.round(size * 0.4)}},{opacity:1,y:0,duration:${m.enter_s},ease:"${m.enter}",stagger:${m.stagger}},0.2);
tl.fromTo("#${p}-band",{scaleX:0},{scaleX:1,duration:${m.enter_s},ease:"${m.enter}"},${tSweep.toFixed(3)});
tl.fromTo("#${p}-pt",{color:"${c.ink}"},{color:"${onAccent(c)}",duration:${m.ui_s},ease:"${m.enter}"},${(tSweep + m.enter_s * 0.3).toFixed(3)});`,
    };
  },
};
