// Logo sting: the logo image slams down from oversize and lands with a short settle, an accent rule draws beneath it,
// then an optional wordmark rises letter by letter and a tagline fades in. One impact, no glow ring, no flash.
// Slam-to-scale impact adapted from the HyperFrames registry component logo-sting (ring and flash dropped).
import { halo, scrim, fit } from './_lib/legible.mjs';

export default {
  id: 'logo-sting',
  vars: {
    logo: { type: 'asset', required: true },
    name: { type: 'string', default: '', maxLength: 24 },
    tagline: { type: 'string', default: '', maxLength: 48 },
  },
  render({ p, vars, look, m, W, H, u, esc }) {
    const { palette: c, fonts: f } = look;
    const box = Math.round(0.36 * Math.min(W, H));
    const letters = Array.from(vars.name);
    const nameSize = fit(look.type_scale.h1 * u, 0.8 * W, letters.length, 0.66);
    const land = m.ui_s * 1.5, tRule = 0.1 + land, tName = tRule + m.ui_s * 0.5;
    const tTag = tName + letters.length * m.stagger + m.ui_s;
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.9"><div id="${p}-box" class="${p}-box">
  <img id="${p}-logo" class="${p}-logo" src="${esc(vars.logo)}" alt="" />
  <div id="${p}-rule" class="${p}-rule"></div>
  ${letters.length ? `<div class="${p}-name">${letters.map((ch, i) => `<span class="${p}-l">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('')}</div>` : ''}
  ${vars.tagline ? `<div id="${p}-tag" class="${p}-tag">${esc(vars.tagline)}</div>` : ''}
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0 8%}
.${p}-box{display:flex;flex-direction:column;align-items:center;gap:${Math.round(26 * u)}px;${scrim(look, u, 0.4)};padding:${Math.round(20 * u)}px ${Math.round(28 * u)}px}
.${p}-logo{display:block;width:${box}px;height:${box}px;object-fit:contain}
.${p}-rule{width:${Math.round(box * 0.6)}px;height:${Math.round(6 * u)}px;border-radius:${Math.round(3 * u)}px;background:${c.accent}}
.${p}-name{display:flex;font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${nameSize}px;line-height:1;color:${c.ink};white-space:nowrap;${halo(look, u)}}
.${p}-l{display:inline-block}
.${p}-tag{font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${Math.round(look.type_scale.body * u)}px;color:${c.ink};text-align:center;${halo(look, u)}}`,
      js: `tl.fromTo("#${p}-box",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},0);
tl.fromTo("#${p}-logo",{opacity:0,scale:1.6},{opacity:1,scale:1,duration:${land.toFixed(3)},ease:"${m.enter}"},0.1);
tl.fromTo("#${p}-logo",{y:0},{y:${Math.round(6 * u)},duration:${(m.ui_s * 0.3).toFixed(3)},ease:"${m.exit}",immediateRender:false},${(0.1 + land * 0.55).toFixed(3)});
tl.to("#${p}-logo",{y:0,duration:${m.ui_s},ease:"${m.pop}"},${(0.1 + land * 0.55 + m.ui_s * 0.3).toFixed(3)});
tl.fromTo("#${p}-rule",{scaleX:0},{scaleX:1,duration:${m.enter_s},ease:"${m.enter}"},${tRule.toFixed(3)});
${letters.length ? `tl.fromTo(".${p}-l",{opacity:0,y:${Math.round(nameSize * 0.5)}},{opacity:1,y:0,duration:${m.enter_s},ease:"${m.enter}",stagger:${m.stagger}},${tName.toFixed(3)});` : ''}
${vars.tagline ? `tl.fromTo("#${p}-tag",{opacity:0,y:${Math.round(12 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},${tTag.toFixed(3)});` : ''}`,
    };
  },
};
