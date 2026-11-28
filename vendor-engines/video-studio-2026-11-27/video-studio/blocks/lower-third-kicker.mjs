// Lower third, cardless: an optional kicker in the accent (or ink when the accent is too light for the ground), a heavy
// name rising, an accent rule drawing under it and the role fading in last. On a feathered look-driven scrim for footage.
// Kicker is set in the display face, not letter-spaced mono (no "mono eyebrow").
// Layout adapted from the HyperFrames registry block lt-kicker-name.
import { halo, scrim, accentText } from './_lib/legible.mjs';

export default {
  id: 'lower-third-kicker',
  vars: {
    name: { type: 'string', required: true, maxLength: 32 },
    kicker: { type: 'string', default: '', maxLength: 24 },
    role: { type: 'string', default: '', maxLength: 48 },
  },
  render({ p, vars, look, m, W, H, u, esc }) {
    const { palette: c, fonts: f } = look;
    const nameSize = Math.round(Math.min(look.type_scale.h2 * u, (0.8 * W) / (vars.name.length * 0.62)));
    const small = Math.round(look.type_scale.caption * u);
    const bottom = H > W ? '24%' : '12%';
    let t = 0.1;
    const at = () => { const x = t.toFixed(3); t += m.ui_s * 0.6; return x; };
    const js = [`tl.fromTo("#${p}-box",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},0);`];
    if (vars.kicker) js.push(`tl.fromTo("#${p}-k",{opacity:0,y:${Math.round(14 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},${at()});`);
    js.push(`tl.fromTo("#${p}-n",{opacity:0,y:${Math.round(nameSize * 0.4)}},{opacity:1,y:0,duration:${m.enter_s},ease:"${m.enter}"},${at()});`);
    js.push(`tl.fromTo("#${p}-rule",{scaleX:0},{scaleX:1,duration:${m.enter_s},ease:"${m.enter}"},${at()});`);
    if (vars.role) js.push(`tl.fromTo("#${p}-r",{opacity:0,y:${Math.round(10 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},${at()});`);
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.95"><div id="${p}-box" class="${p}-box">
  ${vars.kicker ? `<div id="${p}-k" class="${p}-k">${esc(vars.kicker)}</div>` : ''}
  <div id="${p}-n" class="${p}-n">${esc(vars.name)}</div>
  <div id="${p}-rule" class="${p}-rule"></div>
  ${vars.role ? `<div id="${p}-r" class="${p}-r">${esc(vars.role)}</div>` : ''}
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:flex-start;padding:0 8% ${bottom}}
.${p}-box{display:flex;flex-direction:column;align-items:flex-start;gap:${Math.round(10 * u)}px;${scrim(look, u, 0.55)};padding:${Math.round(12 * u)}px ${Math.round(16 * u)}px}
.${p}-k{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${small}px;color:${accentText(c)};${halo(look, u)}}
.${p}-n{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${nameSize}px;line-height:1.05;color:${c.ink};white-space:nowrap;${halo(look, u)}}
.${p}-rule{width:${Math.round(0.16 * Math.min(W, H) * 1.5)}px;height:${Math.round(6 * u)}px;border-radius:${Math.round(3 * u)}px;background:${c.accent};transform-origin:left center}
.${p}-r{font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${small}px;color:${c.ink};${halo(look, u)}}`,
      js: js.join('\n'),
    };
  },
};
