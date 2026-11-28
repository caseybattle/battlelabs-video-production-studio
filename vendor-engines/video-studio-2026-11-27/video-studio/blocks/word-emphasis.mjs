// Word-by-word emphasis: a line builds one word at a time (a speaking pace, not a stagger blur), and one emphasis word
// lands bigger inside an accent block with a spring. Usable as a shot's text style (takes `say`; emphasis defaults to the
// longest word). Dual-size emphasis idea adapted from the HyperFrames registry component caption-editorial-emphasis.
import { halo, scrim, onAccent, fit, place } from './_lib/legible.mjs';

const bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');

export default {
  id: 'word-emphasis',
  vars: {
    say: { type: 'string', required: true, maxLength: 90 },
    emphasis: { type: 'string', default: '', maxLength: 24 },
    position: { type: 'enum', options: ['lower', 'center', 'upper'], default: 'center' },
  },
  render({ p, vars, look, m, W, u, esc }) {
    const { palette: c, fonts: f } = look;
    const words = vars.say.split(/\s+/).filter(Boolean);
    let hit = vars.emphasis
      ? words.findIndex((w) => bare(w) === bare(vars.emphasis))
      : words.reduce((best, w, i) => (bare(w).length > bare(words[best]).length ? i : best), 0);
    if (hit < 0) throw new Error(`block word-emphasis: emphasis "${vars.emphasis}" is not a word of "${vars.say}"`);
    const BIG = 1.3;
    const size = fit(look.type_scale.h2 * 1.1 * u, 0.78 * W, Math.max(...words.map((w, i) => w.length * (i === hit ? BIG + 0.2 : 1))));
    const pace = Math.min(Math.max(m.stagger * 3, 0.12), 1.2 / words.length); // one word per beat, whole line within ~1.2 s
    const landE = 0.15 + hit * pace;
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="1"><div id="${p}-box" class="${p}-box"><p class="${p}-line">${words
        .map((w, i) => `<span id="${p}-w${i}" class="${p}-w${i === hit ? ` ${p}-em` : ''}">${esc(w)}</span>`).join(' ')}</p></div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:${place(vars.position)};padding-left:9%;padding-right:9%}
.${p}-box{${scrim(look, u, 0.55)};padding:${Math.round(10 * u)}px ${Math.round(20 * u)}px}
.${p}-line{margin:0;text-align:center;font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${size}px;line-height:1.3;color:${c.ink};${halo(look, u)}}
.${p}-w{display:inline-block}
.${p}-em{font-size:${BIG}em;line-height:1;background:${c.accent};color:${onAccent(c)};text-shadow:none;padding:0 0.18em 0.06em;border-radius:0.14em;margin:0 0.04em}`,
      js: `tl.fromTo("#${p}-box",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},0.05);
tl.fromTo(".${p}-w",{opacity:0,y:${Math.round(size * 0.35)},scale:0.9},{opacity:1,y:0,scale:1,duration:${m.ui_s * 1.5},ease:"${m.enter}",stagger:${pace.toFixed(3)}},0.15);
tl.fromTo("#${p}-w${hit}",{scale:0.6},{scale:1,duration:${m.ui_s * 2},ease:"${m.pop}",immediateRender:false},${landE.toFixed(3)});`,
    };
  },
};
