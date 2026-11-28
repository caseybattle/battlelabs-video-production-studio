// Source line: one small citation line pinned to the bottom-left of the safe box, fading in and holding (readable, never
// competing with the headline). Usable as a shot's text style (takes `say`), so any shot can carry its sources.
import { halo } from './_lib/legible.mjs';

export default {
  id: 'source-line',
  vars: {
    say: { type: 'string', required: true, maxLength: 120 },
    at: { type: 'number', default: 0.4 },
    align: { type: 'enum', options: ['left', 'center'], default: 'left' },
  },
  render({ p, vars, look, m, u, esc }) {
    const { palette: c, fonts: f } = look;
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="1"><div id="${p}-line" class="${p}-line">${esc(vars.say)}</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:${vars.align === 'center' ? 'center' : 'flex-start'}}
.${p}-line{font-family:'${f.body.family}';font-weight:600;font-size:${Math.round(look.type_scale.caption * 0.9 * u)}px;color:${c.ink};background:${c.bg}99;border-radius:${Math.round(10 * u)}px;padding:${Math.round(6 * u)}px ${Math.round(14 * u)}px;${halo(look, u)}}`,
      js: `tl.fromTo("#${p}-line",{opacity:0,y:${Math.round(10 * u)}},{opacity:0.9,y:0,duration:${m.ui_s},ease:"${m.enter}"},${vars.at});`,
    };
  },
};
