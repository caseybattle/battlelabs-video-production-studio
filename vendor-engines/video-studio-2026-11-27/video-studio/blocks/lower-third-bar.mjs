// Lower third, two stacked bars: an ink name bar wipes in from the left, then an accent role bar wipes in under it, each
// label sliding in a beat behind its bar. Solid bars, so it reads over any footage. Sits above the platform UI zone in 9:16.
// Layout and wipe order adapted from the HyperFrames registry block lt-stack-bars.
import { onAccent } from './_lib/legible.mjs';

export default {
  id: 'lower-third-bar',
  vars: {
    name: { type: 'string', required: true, maxLength: 32 },
    role: { type: 'string', default: '', maxLength: 40 },
  },
  render({ p, vars, look, m, W, H, u, esc }) {
    const { palette: c, fonts: f } = look;
    const nameSize = Math.round(Math.min(look.type_scale.h2 * u, (0.8 * W) / (vars.name.length * 0.62)));
    const roleSize = Math.round(look.type_scale.caption * u);
    const bottom = H > W ? '24%' : '12%';
    const bar = (id, bg, ink, font, size, text) => `<div id="${p}-${id}" class="${p}-bar" style="background:${bg}"><span id="${p}-${id}t" style="color:${ink};font-family:'${font.family}';font-weight:${font.weight};font-size:${size}px">${esc(text)}</span></div>`;
    const t2 = 0.1 + m.ui_s;
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.95"><div class="${p}-stack">
  ${bar('n', c.ink, c.bg, f.display, nameSize, vars.name)}
  ${vars.role ? bar('r', c.accent, onAccent(c), f.body, roleSize, vars.role) : ''}
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:flex-start;padding:0 8% ${bottom}}
.${p}-stack{display:flex;flex-direction:column;align-items:flex-start;gap:${Math.round(6 * u)}px}
.${p}-bar{display:flex;align-items:center;padding:${Math.round(14 * u)}px ${Math.round(28 * u)}px;border-radius:${Math.round(6 * u)}px;line-height:1.1;white-space:nowrap}`,
      js: `tl.fromTo("#${p}-n",{clipPath:"inset(0% 100% 0% 0%)"},{clipPath:"inset(0% 0% 0% 0%)",duration:${m.ui_s * 1.5},ease:"${m.enter}"},0.1);
tl.fromTo("#${p}-nt",{opacity:0,x:${Math.round(-24 * u)}},{opacity:1,x:0,duration:${m.ui_s},ease:"${m.enter}"},${(0.1 + m.ui_s * 0.5).toFixed(3)});
${vars.role ? `tl.fromTo("#${p}-r",{clipPath:"inset(0% 100% 0% 0%)"},{clipPath:"inset(0% 0% 0% 0%)",duration:${m.ui_s * 1.5},ease:"${m.enter}"},${t2.toFixed(3)});
tl.fromTo("#${p}-rt",{opacity:0,x:${Math.round(-18 * u)}},{opacity:1,x:0,duration:${m.ui_s},ease:"${m.enter}"},${(t2 + m.ui_s * 0.5).toFixed(3)});` : ''}`,
    };
  },
};
