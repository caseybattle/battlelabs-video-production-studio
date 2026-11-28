// Kinetic rise: a line of text whose words rise from below, blur to sharp, in a stagger. Usable as a shot's text style (takes `say`).
// Technique adapted from the HyperFrames registry component per-word-rise. Legibility: look-driven scrim + halo (blocks/_lib/legible.mjs);
// `backing: card` swaps the feathered scrim for a solid card in the look's surface colour, for lines over busy plates
// (letter grids, UI) where a 60% scrim still lets the plate's own type read through.
import { halo, scrim, place as placeOf } from './_lib/legible.mjs';

export default {
  id: 'kinetic-rise',
  vars: {
    say: { type: 'string', required: true, maxLength: 120 },
    position: { type: 'enum', options: ['lower', 'center', 'upper'], default: 'lower' },
    backing: { type: 'enum', options: ['scrim', 'card'], default: 'scrim' },
    enter: { type: 'enum', options: ['rise', 'none'], default: 'rise' }, // none: backing and words in full from frame 0
  },
  render({ p, vars, look, m, u, esc }) {
    const words = vars.say.split(/\s+/).filter(Boolean);
    const card = vars.backing === 'card';
    // the card is opaque, so it runs a size smaller to hide less of the plate (Archivo Black is ~0.8 em a char)
    const size = Math.round(look.type_scale.h2 * (card ? 0.85 : 1) * u);
    const { palette: c, fonts: f } = look;
    const place = placeOf(vars.position);
    const back = card
      ? `background:${c.surface};border-radius:${Math.round(32 * u)}px;box-shadow:0 ${Math.round(10 * u)}px ${Math.round(30 * u)}px rgba(0,0,0,0.25);padding:${Math.round(14 * u)}px ${Math.round(26 * u)}px`
      : `${scrim(look, u)};padding:${Math.round(10 * u)}px ${Math.round(24 * u)}px`;
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="1"><div id="${p}-scrim" class="${p}-scrim"><p id="${p}-line" class="${p}-line">${words
        .map((w, i) => `<span id="${p}-w${i}" class="${p}-w">${esc(w)}</span>`).join(' ')}</p></div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:${place};padding-left:10%;padding-right:10%}
.${p}-scrim{${back}}
.${p}-line{margin:0;text-align:center;font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${size}px;line-height:1.12;color:${c.ink};${card ? 'text-shadow:none' : halo(look, u)}}
.${p}-w{display:inline-block}`,
      js: vars.enter === 'none' ? '' : `tl.fromTo("#${p}-scrim",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},0.1);
tl.fromTo(".${p}-w",{opacity:0,y:${Math.round(size * 0.6)},filter:"blur(${Math.round(10 * u)}px)"},{opacity:1,y:0,filter:"blur(0px)",duration:${m.enter_s},ease:"${m.enter}",stagger:${m.stagger}},0.2);`,
    };
  },
};
