// Text slam: one to three huge words, each thrown down from oversize onto its own line on its own beat, with a short
// seeded impact shake after each landing. Usable as a shot's text style (takes `say`). One slam per film is plenty.
// Land-and-shake envelope adapted from the HyperFrames registry component headline-slam.
import { halo, scrim, fit, place } from './_lib/legible.mjs';

export default {
  id: 'text-slam',
  vars: {
    say: { type: 'string', required: true, maxLength: 28 },
    position: { type: 'enum', options: ['lower', 'center', 'upper'], default: 'center' },
  },
  render({ p, vars, look, m, W, H, u, fps, rng, esc }) {
    const { palette: c, fonts: f } = look;
    const words = vars.say.split(/\s+/).filter(Boolean);
    if (words.length > 3) throw new Error(`block text-slam: ${words.length} words, max 3 (one slam per word)`);
    const size = Math.min(fit(look.type_scale.display * 1.3 * u, 0.82 * W, Math.max(...words.map((w) => w.length)), 0.76), Math.round((0.5 * H) / words.length));
    const beat = m.ui_s + 0.1, land = m.ui_s, fr = 1 / fps;
    const js = [`tl.fromTo("#${p}-box",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},0);`];
    words.forEach((_, i) => {
      const t0 = 0.1 + i * beat, hit = t0 + land;
      js.push(`tl.fromTo("#${p}-w${i}",{opacity:0,scale:2.4},{opacity:1,scale:1,duration:${land},ease:"${m.enter}"},${t0.toFixed(3)});`);
      // impact shake: three frames out, settle back; amplitudes seeded per shot
      const a = () => Math.round((rng() - 0.5) * 22 * u);
      js.push(`tl.fromTo("#${p}-sh",{x:0,y:0},{x:${a()},y:${a()},duration:${fr.toFixed(4)},ease:"${m.enter}",immediateRender:false},${hit.toFixed(3)});
tl.to("#${p}-sh",{x:${a()},y:${a()},duration:${fr.toFixed(4)},ease:"${m.enter}"},${(hit + fr).toFixed(4)});
tl.to("#${p}-sh",{x:0,y:0,duration:${(fr * 3).toFixed(4)},ease:"${m.enter}"},${(hit + 2 * fr).toFixed(4)});`);
    });
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="1"><div id="${p}-sh" class="${p}-sh"><div id="${p}-box" class="${p}-box">${words
        .map((w, i) => `<div id="${p}-w${i}" class="${p}-w">${esc(w)}</div>`).join('')}</div></div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:${place(vars.position)};padding-left:6%;padding-right:6%}
.${p}-box{display:flex;flex-direction:column;align-items:center;${scrim(look, u, 0.5)};padding:${Math.round(6 * u)}px ${Math.round(18 * u)}px}
.${p}-w{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${size}px;line-height:0.98;color:${c.ink};text-transform:uppercase;white-space:nowrap;${halo(look, u)}}`,
      js: js.join('\n'),
    };
  },
};
