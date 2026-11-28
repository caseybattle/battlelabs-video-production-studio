// Stat count-up: a big number counts from `from` to `value` on the look's entrance curve, lands with a small spring, then
// its label rises. The number is whatever the spec supplies (no stat is ever baked in); tabular figures keep it from
// jittering. Prefix/suffix take symbols like "%", "x", "k" or a currency sign other than "$" (the spec schema rejects "$").
// Technique adapted from the HyperFrames registry components count-up and mk-progress-stat.
import { halo, scrim, fit, place } from './_lib/legible.mjs';

export const fmt = (v, d) => { const [i, f] = Math.abs(v).toFixed(d).split('.'); return (v < 0 ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (f ? '.' + f : ''); };

export default {
  id: 'stat-count',
  vars: {
    value: { type: 'number', required: true },
    label: { type: 'string', required: true, maxLength: 48 },
    from: { type: 'number', default: 0 },
    decimals: { type: 'number', default: 0 },
    prefix: { type: 'string', default: '', maxLength: 4 },
    suffix: { type: 'string', default: '', maxLength: 6 },
    position: { type: 'enum', options: ['lower', 'center', 'upper'], default: 'center' },
  },
  render({ p, vars, look, m, tokens, W, u, esc }) {
    const { palette: c, fonts: f } = look;
    const d = Math.max(0, Math.min(3, Math.round(vars.decimals)));
    const widest = Math.max(fmt(vars.value, d).length, fmt(vars.from, d).length) + vars.prefix.length + vars.suffix.length;
    const size = fit(look.type_scale.display * 1.6 * u, 0.82 * W, widest, 0.66);
    const count = tokens.durations['hero-long'] * 1.5, t0 = 0.25;
    const fmtJs = `function(v){var s=Math.abs(v).toFixed(${d}).split(".");return (v<0?"-":"")+s[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g,",")+(s[1]?"."+s[1]:"");}`;
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.9"><div id="${p}-box" class="${p}-box">
  <div id="${p}-num" class="${p}-num">${esc(vars.prefix)}<span id="${p}-v">${esc(fmt(vars.from, d))}</span>${esc(vars.suffix)}</div>
  <div id="${p}-label" class="${p}-label">${esc(vars.label)}</div>
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:${place(vars.position)};padding:0 8%}
.${p}-box{display:flex;flex-direction:column;align-items:center;gap:${Math.round(12 * u)}px;${scrim(look, u, 0.55)};padding:${Math.round(10 * u)}px ${Math.round(24 * u)}px}
.${p}-num{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${size}px;line-height:1;color:${c.ink};font-variant-numeric:tabular-nums;white-space:nowrap;${halo(look, u)}}
.${p}-label{font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${Math.round(look.type_scale.body * u)}px;color:${c.ink};text-align:center;max-width:${Math.round(0.8 * W)}px;${halo(look, u)}}`,
      js: `tl.fromTo("#${p}-box",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},0);
tl.fromTo("#${p}-num",{opacity:0,y:${Math.round(size * 0.2)}},{opacity:1,y:0,duration:${m.ui_s * 1.5},ease:"${m.enter}"},0.1);
(function(){var el=document.getElementById("${p}-v"),f=${fmtJs},o={v:${vars.from}};
tl.fromTo(o,{v:${vars.from}},{v:${vars.value},duration:${count.toFixed(3)},ease:"${m.enter}",onUpdate:function(){el.textContent=f(o.v);}},${t0});})();
tl.fromTo("#${p}-num",{scale:1.08},{scale:1,duration:${m.ui_s * 2},ease:"${m.pop}",immediateRender:false},${(t0 + count * 0.8).toFixed(3)});
tl.fromTo("#${p}-label",{opacity:0,y:${Math.round(16 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},${(t0 + m.ui_s).toFixed(3)});`,
    };
  },
};
