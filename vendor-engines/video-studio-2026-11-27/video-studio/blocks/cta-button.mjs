// CTA button: an optional lead line rises, then an accent capsule button pops on a spring, and a beat later it takes one
// press (dips, springs back) while its chevron nudges forward. No platform badges, play icons or store chrome (policy:
// no fake UI, no glow ring); the label is the spec's copy. Capsule and spring pop follow the house end-card (registry
// cta-lockup); the press replaces cta-lockup's breathing loop.
import { halo, scrim, onAccent, place } from './_lib/legible.mjs';

export default {
  id: 'cta-button',
  vars: {
    label: { type: 'string', required: true, maxLength: 24 },
    lead: { type: 'string', default: '', maxLength: 48 },
    arrow: { type: 'boolean', default: true },
    position: { type: 'enum', options: ['lower', 'center', 'upper'], default: 'center' },
  },
  render({ p, vars, look, m, W, u, esc }) {
    const { palette: c, fonts: f } = look;
    const size = Math.round(Math.min(look.type_scale.h2 * 0.9 * u, (0.6 * W) / (vars.label.length * 0.62)));
    const ink = onAccent(c);
    const tPop = 0.15 + (vars.lead ? m.ui_s * 1.5 : 0), tPress = tPop + m.ui_s * 2 + 0.35;
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.95"><div id="${p}-box" class="${p}-box">
  ${vars.lead ? `<div id="${p}-lead" class="${p}-lead">${esc(vars.lead)}</div>` : ''}
  <div id="${p}-btn" class="${p}-btn"><span>${esc(vars.label)}</span>${vars.arrow ? `<span id="${p}-ar" class="${p}-ar"><span class="${p}-chev"></span></span>` : ''}</div>
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:${place(vars.position)};padding:0 8%}
.${p}-box{display:flex;flex-direction:column;align-items:center;gap:${Math.round(34 * u)}px;${scrim(look, u, 0.45)};padding:${Math.round(14 * u)}px ${Math.round(22 * u)}px}
.${p}-lead{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(look.type_scale.h2 * 0.8 * u)}px;line-height:1.1;text-align:center;color:${c.ink};${halo(look, u)}}
.${p}-btn{display:flex;align-items:center;gap:${Math.round(size * 0.45)}px;padding:${Math.round(size * 0.5)}px ${Math.round(size * 1.05)}px;border-radius:999px;background:${c.accent};color:${ink};font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${size}px;line-height:1;white-space:nowrap;box-shadow:0 ${Math.round(12 * u)}px ${Math.round(34 * u)}px rgba(0,0,0,0.28),inset 0 -${Math.round(6 * u)}px 0 rgba(0,0,0,0.12)}
.${p}-ar{display:flex;align-items:center;justify-content:center;width:${Math.round(size * 0.6)}px;height:${Math.round(size * 0.6)}px}
.${p}-chev{width:${Math.round(size * 0.36)}px;height:${Math.round(size * 0.36)}px;border:solid ${ink};border-width:${Math.round(size * 0.11)}px ${Math.round(size * 0.11)}px 0 0;transform:translateX(-18%) rotate(45deg)}`,
      js: `tl.fromTo("#${p}-box",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},0);
${vars.lead ? `tl.fromTo("#${p}-lead",{opacity:0,y:${Math.round(20 * u)}},{opacity:1,y:0,duration:${m.enter_s},ease:"${m.enter}"},0.1);` : ''}
tl.fromTo("#${p}-btn",{opacity:0,scale:0.55},{opacity:1,scale:1,duration:${m.ui_s * 2},ease:"${m.pop}"},${tPop.toFixed(3)});
tl.to("#${p}-btn",{scale:0.94,duration:${(m.ui_s * 0.5).toFixed(3)},ease:"${m.exit}"},${tPress.toFixed(3)});
tl.to("#${p}-btn",{scale:1,duration:${m.ui_s * 1.5},ease:"${m.pop}"},${(tPress + m.ui_s * 0.5).toFixed(3)});
${vars.arrow ? `tl.fromTo("#${p}-ar",{x:0},{x:${Math.round(size * 0.22)},duration:${(m.ui_s * 0.5).toFixed(3)},ease:"${m.exit}"},${tPress.toFixed(3)});
tl.to("#${p}-ar",{x:0,duration:${m.ui_s * 1.5},ease:"${m.pop}"},${(tPress + m.ui_s * 0.5).toFixed(3)});` : ''}`,
    };
  },
};
