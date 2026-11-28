// Film line: one short documentary-style line in a top-left (or bottom-left) corner over footage. An accent rule grows,
// then the words rise out of a mask after an optional delay (`at`), so a hero shot can hold clean before text lands.
// A soft corner shade in the look's bg colour (not a card, not a pill) keeps it legible over bright plates.
// Built for the gaming explainer v2 cut: one line per beat instead of tag stacks. Mask-rise envelope adapted from the
// HyperFrames registry component per-word-rise (as kinetic-rise).
// v3 options (all opt-in, defaults keep the v2 behaviour):
//   fixed: true  -> the line is locked to the frame (build.mjs puts it outside the camera), so push-ins, zoom-punches
//                   and motion cuts never carry it across the frame edge or out of title-safe
//   out: fade    -> it leaves in place: fades and softens over the last `out_s` s of the shot, ending on the last frame
//   backing: scrim -> a feathered scrim in the look's bg colour behind the words (for dark or busy plates)
//   size: hero   -> the rule-of-the-video size: about 1.8x standard, wraps to two lines
//   pop: true    -> the words are readable almost at once (opacity in over a third of the rise), the rise still eases
// v4 option (opt-in, default 0 keeps the v3 output byte for byte):
//   row: n       -> the line sits n line-steps below the first slot (upper) and drops its own corner shade, so a held
//                   line from the shot before (content.hold_s) and this one build a list instead of colliding
import { halo, scrim } from './_lib/legible.mjs';

const hexA = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');

export default {
  id: 'film-line',
  vars: {
    say: { type: 'string', required: true, maxLength: 48 },
    at: { type: 'number', default: 0.25 },
    position: { type: 'enum', options: ['upper', 'lower'], default: 'upper' },
    size: { type: 'enum', options: ['standard', 'large', 'hero'], default: 'standard' },
    fixed: { type: 'boolean', default: false },
    out: { type: 'enum', options: ['none', 'fade'], default: 'none' },
    out_s: { type: 'number', default: 0.35 },
    backing: { type: 'enum', options: ['shade', 'scrim'], default: 'shade' },
    pop: { type: 'boolean', default: false },
    row: { type: 'number', default: 0 },
  },
  render({ p, vars, look, m, W, u, dur, fps, esc }) {
    const { palette: c, fonts: f } = look;
    const hero = vars.size === 'hero';
    const size = hero
      ? Math.round(Math.min(look.type_scale.h2 * 1.5 * u, (0.8 * W) / (Math.ceil(vars.say.length * 0.55) * 0.6)))
      : Math.round(Math.min(look.type_scale.h2 * (vars.size === 'large' ? 1.05 : 0.82) * u, (0.78 * W) / (vars.say.length * 0.62)));
    const up = vars.position === 'upper';
    const row = Math.max(0, Math.round(vars.row));
    const at = Math.max(0, vars.at);
    const bar = Math.round((hero ? 11 : 8) * u);
    const sc = vars.backing === 'scrim';
    const rise = vars.pop ? at : at + 0.08;
    const js = [
      sc ? `tl.fromTo("#${p}-row",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},${at.toFixed(3)});`
        : `tl.fromTo("#${p}-shade",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},${at.toFixed(3)});`,
      `tl.fromTo("#${p}-bar",{scaleY:0},{scaleY:1,duration:${m.ui_s},ease:"${m.enter}"},${at.toFixed(3)});`,
      vars.pop
        ? `tl.fromTo("#${p}-line",{yPercent:110},{yPercent:0,duration:${m.enter_s},ease:"${m.enter}"},${rise.toFixed(3)});
tl.fromTo("#${p}-line",{opacity:0},{opacity:1,duration:${(m.enter_s / 3).toFixed(3)},ease:"${m.enter}"},${rise.toFixed(3)});`
        : `tl.fromTo("#${p}-line",{yPercent:110,opacity:0},{yPercent:0,opacity:1,duration:${m.enter_s},ease:"${m.enter}"},${rise.toFixed(3)});`,
    ];
    if (vars.out === 'fade') {
      const d = Math.max(0.1, vars.out_s), t0 = Math.max(rise + m.enter_s / 3, dur - 1 / fps - d);
      js.push(`tl.fromTo(["#${p}-shade","#${p}-row"],{opacity:1,filter:"blur(0px)"},{opacity:0,filter:"blur(${Math.round(10 * u)}px)",duration:${d},ease:"${m.exit}",immediateRender:false},${t0.toFixed(3)});`);
    }
    const scrimCss = sc ? `${scrim(look, u, 0.82)};padding:${Math.round(size * 0.3)}px ${Math.round(size * 0.45)}px;` : '';
    return {
      fixed: vars.fixed,
      html: `<div id="${p}" class="${p}-wrap" data-depth="1"><div id="${p}-shade" class="${p}-shade"></div><div id="${p}-row" class="${p}-row"><div id="${p}-bar" class="${p}-bar"></div><div class="${p}-mask"><p id="${p}-line" class="${p}-line">${esc(vars.say)}</p></div></div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0}
.${p}-shade{position:absolute;left:-12%;${up ? 'top:-14%' : 'bottom:-10%'};width:78%;height:${up ? (hero ? 62 : 46) : 40}%;${sc || row ? 'display:none;' : ''}background:radial-gradient(ellipse at ${up ? '0% 0%' : '0% 100%'}, ${hexA(c.bg, 0.85)} 0%, ${hexA(c.bg, 0.55)} 45%, ${hexA(c.bg, 0)} 75%)}
.${p}-row{position:absolute;left:0;${up ? (row ? `top:calc(2% + ${row * Math.round(size * 1.75)}px)` : 'top:2%') : (row ? `bottom:calc(3% + ${row * Math.round(size * 1.75)}px)` : 'bottom:3%')};display:flex;align-items:stretch;gap:${Math.round(22 * u)}px;max-width:${hero ? 86 : 82}%;${scrimCss}}
.${p}-bar{width:${bar}px;flex:none;background:${c.accent};border-radius:${Math.round(bar / 2)}px;transform-origin:50% 100%}
.${p}-mask{overflow:hidden;padding:${Math.round(size * 0.35)}px ${Math.round(size * 0.5)}px ${Math.round(size * 0.35)}px ${Math.round(size * 0.12)}px;margin:${-Math.round(size * 0.35)}px ${-Math.round(size * 0.5)}px ${-Math.round(size * 0.35)}px ${-Math.round(size * 0.12)}px}
.${p}-line{margin:0;font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${size}px;line-height:${hero ? 1.04 : 1.1};color:${c.ink};${halo(look, u)}}`,
      js: js.join('\n'),
    };
  },
};
