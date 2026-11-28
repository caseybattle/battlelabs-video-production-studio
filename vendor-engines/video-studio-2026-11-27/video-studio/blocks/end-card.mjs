// End card: headline rises, optional sub fades in, an accent CTA capsule pops on a spring then breathes (finite repeats).
// Layout and envelope adapted from the HyperFrames registry component cta-lockup.
import { onAccent, halo, scrim } from './_lib/legible.mjs';
import { mediaTag, drift } from './_lib/reel.mjs';
// 2026-11-23 options: `mark` (image asset) pops in above the headline first; `head_at`, `sub_at`, `cta_at` time the
// stages so a card can build with the VO (name, then sub, then the pill on "Follow"). Defaults keep the old timing.

export default {
  id: 'end-card',
  vars: {
    headline: { type: 'string', required: true, maxLength: 40 },
    cta: { type: 'string', required: true, maxLength: 24 },
    sub: { type: 'string', default: '', maxLength: 60 },
    // large: for phone feeds. Headline words stacked one per line at up to 1.2x display size, sub and CTA fitted to the
    // width, less side padding. The CTA never wraps in either size (its size is fitted to one line instead).
    size: { type: 'enum', options: ['standard', 'large'], default: 'standard' },
    // backing (opt-in, v3): a feathered scrim in the look's bg colour behind the whole column, so a busy plate (a sun,
    // neon edges) never sits behind the headline, sub or button
    backing: { type: 'boolean', default: false },
    mark: { type: 'asset' },
    mark_size: { type: 'number', default: 300 }, // px at 1080
    head_at: { type: 'number', default: 0.1 },
    sub_at: { type: 'number', default: 0.4 },
    cta_at: { type: 'number', default: 0.55 },
    sub_size: { type: 'enum', options: ['m', 'l'], default: 'm' }, // l: the sub line at h2 size, fitted to the width (2026-11-23)
  },
  render({ p, vars, look, m, W, u, dur, esc }) {
    const words = vars.headline.split(/\s+/);
    const longest = Math.max(...words.map((w) => w.length));
    const big = vars.size === 'large', inner = (big ? 0.92 : 0.8) * W;
    const size = Math.round(big ? Math.min(look.type_scale.display * 1.2 * u, inner / (longest * 0.68)) : Math.min(look.type_scale.h1 * u, (0.8 * W) / (longest * 0.66)));
    const padX = Math.round((big ? 40 : 56) * u), padY = Math.round((big ? 30 : 24) * u);
    // Archivo Black averages ~0.64 em a character (measured on "Free on Google" in the first preview)
    const ctaSize = Math.round(Math.min((big ? look.type_scale.h2 : look.type_scale.body) * u, (inner - 2 * padX) / (vars.cta.length * 0.64)));
    const subSize = Math.round(big || vars.sub_size === 'l' ? Math.min(look.type_scale.h2 * u, inner / (Math.max(1, vars.sub.length) * 0.52)) : look.type_scale.body * u);
    const { palette: c, fonts: f } = look;
    const ctaInk = onAccent(c), h = halo(look, u);
    const popAt = vars.cta_at, popDur = m.ui_s * 2, breath = 0.6;
    // odd repeat count so the yoyo ends back at scale 1, and it finishes before the shot ends (no repeat:-1)
    const reps = Math.floor((dur - popAt - popDur - 0.2) / breath / 2) * 2 - 1;
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.9"><div class="${p}-inner">
  ${vars.mark ? mediaTag(vars.mark, `${p}-mark`, `${p}-mark`, dur) : ''}
  <h2 id="${p}-head" class="${p}-head">${words.map((w, i) => `<span id="${p}-w${i}" class="${p}-w">${esc(w)}</span>`).join(' ')}</h2>
  ${vars.sub ? `<div id="${p}-sub" class="${p}-sub">${esc(vars.sub)}</div>` : ''}
  <div id="${p}-cta" class="${p}-cta">${esc(vars.cta)}</div>
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:${big ? '4%' : '10%'}}
.${p}-inner{display:flex;flex-direction:column;align-items:center;gap:${Math.round(36 * u)}px;text-align:center${vars.backing ? `;${scrim(look, u, 0.88)};padding:${Math.round(40 * u)}px ${Math.round(70 * u)}px ${Math.round(150 * u)}px` : ''}}
.${p}-mark{display:block;width:${Math.round(vars.mark_size * u)}px;height:auto;filter:drop-shadow(0 ${Math.round(10 * u)}px ${Math.round(18 * u)}px rgba(60,30,10,0.22))}
.${p}-head{margin:0;font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${size}px;line-height:${big ? 0.98 : 1.05};color:${c.ink};${h}}
.${p}-w{display:${big ? 'block' : 'inline-block'}}
.${p}-sub{font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${subSize}px;color:${c.ink};${h}}
.${p}-cta{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${ctaSize}px;white-space:nowrap;color:${ctaInk};background:${c.accent};padding:${padY}px ${padX}px;border-radius:999px;box-shadow:0 ${Math.round(10 * u)}px ${Math.round(30 * u)}px rgba(0,0,0,0.25)}`,
      js: `tl.fromTo(".${p}-w",{opacity:0,y:${Math.round(size * 0.5)}},{opacity:1,y:0,duration:${m.enter_s},ease:"${m.enter}",stagger:${m.stagger}},${vars.head_at});
${vars.mark ? `tl.fromTo("#${p}-mark",{opacity:0,scale:0.5,rotation:-8},{opacity:1,scale:1,rotation:0,duration:${(m.ui_s * 1.8).toFixed(3)},ease:"${m.pop}"},${Math.max(0, vars.head_at - 0.1).toFixed(3)});
${drift(`#${p}-mark`, { at: Math.min(vars.head_at + 0.6, dur - 0.5), dur, m, amp: -8, period: 1.5 })}` : ''}
${vars.sub ? `tl.fromTo("#${p}-sub",{opacity:0,y:${Math.round(16 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},${vars.sub_at});` : ''}
tl.fromTo("#${p}-cta",{opacity:0,scale:0.6},{opacity:1,scale:1,duration:${popDur},ease:"${m.pop}"},${popAt});
${reps > 0 ? `tl.to("#${p}-cta",{scale:1.04,duration:${breath},ease:"sine.inOut",yoyo:true,repeat:${reps}},${popAt + popDur});` : ''}`,
    };
  },
};
