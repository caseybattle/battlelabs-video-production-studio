// Tag stack: an optional headline, then up to five tags that land one by one on the voice (each tag has its own time).
// A tag is a solid card with a drawn icon disc (ok = check, bad = cross, warn = !, info = arrow, plain = dot) and a
// coloured edge from the look's semantic colours. Columns sit left or right of a 3D hero so they never cover it; `row`
// lays up to four tags across the bottom of the safe box (labels under objects) with the headline at the top. An optional small foot line (sources).
// Row rhythm and marker pop adapted from the HyperFrames registry block mk-specs-list (and success-check for the tick).
import { halo, list, numbers } from './_lib/legible.mjs';

const ICON = {
  ok: '<path d="M6 12.5l4 4 8-9" />',
  bad: '<path d="M7 7l10 10M17 7L7 17" />',
  warn: '<path d="M12 6v8" /><path d="M12 17.6v0.4" />',
  info: '<path d="M6 12h11M13 7l5 5-5 5" />',
  plain: '<circle cx="12" cy="12" r="2.2" />',
};

export default {
  id: 'tag-stack',
  vars: {
    heading: { type: 'string', default: '', maxLength: 48 },
    heading_at: { type: 'number', default: 0.15 },
    items: { type: 'string', required: true, maxLength: 260 },
    kinds: { type: 'string', default: '' },
    at: { type: 'string', required: true },
    side: { type: 'enum', options: ['left', 'right', 'row'], default: 'left' },
    valign: { type: 'enum', options: ['top', 'center', 'bottom'], default: 'center' },
    size: { type: 'enum', options: ['md', 'lg'], default: 'md' },
    foot: { type: 'string', default: '', maxLength: 90 },
    foot_at: { type: 'number', default: 0.6 },
  },
  render({ p, vars, look, m, W, H, u, rng, esc }) {
    const { palette: c, fonts: f } = look;
    const sem = { ok: '#3EE08F', warn: '#FFB23E', info: '#27E1FF', ...(look.semantic || {}) };
    const items = list('tag-stack', 'items', vars.items, 5);
    const kinds = vars.kinds ? list('tag-stack', 'kinds', vars.kinds, 5) : items.map(() => 'plain');
    const at = numbers('tag-stack', 'at', vars.at, items.length);
    if (kinds.length !== items.length) throw new Error(`block tag-stack: kinds has ${kinds.length} entries, items ${items.length}`);
    for (const k of kinds) if (!ICON[k]) throw new Error(`block tag-stack: kind "${k}" is not one of ${Object.keys(ICON).join(', ')}`);
    const col = (k) => ({ ok: sem.ok, bad: c.accent, warn: sem.warn, info: sem.info, plain: c.mid })[k];
    const row = vars.side === 'row';
    const fs = Math.round(look.type_scale.h2 * (vars.size === 'lg' ? 0.82 : 0.68) * u);
    const hs = Math.round(look.type_scale.h1 * (vars.size === 'lg' ? 0.95 : 0.8) * u);
    const dir = vars.side === 'right' ? 1 : -1;
    const words = vars.heading ? vars.heading.split(/\s+/).filter(Boolean) : [];
    const just = row ? 'center' : vars.side === 'right' ? 'flex-end' : 'flex-start';
    const alignV = row ? 'flex-end' : { top: 'flex-start', center: 'center', bottom: 'flex-end' }[vars.valign];
    const tags = items.map((t, i) => `<div id="${p}-t${i}" class="${p}-tag" style="border-left-color:${col(kinds[i])}"><div id="${p}-i${i}" class="${p}-ic" style="background:${col(kinds[i])}"><svg viewBox="0 0 24 24" class="${p}-svg">${ICON[kinds[i]]}</svg></div><span class="${p}-tx">${esc(t)}</span></div>`).join('\n');
    const js = [];
    words.forEach((_, i) => js.push(`tl.fromTo("#${p}-h${i}",{opacity:0,y:${Math.round(hs * 0.5)},filter:"blur(${Math.round(8 * u)}px)"},{opacity:1,y:0,filter:"blur(0px)",duration:${m.enter_s},ease:"${m.enter}"},${(vars.heading_at + i * m.stagger).toFixed(3)});`));
    items.forEach((_, i) => {
      const t = at[i];
      js.push(`tl.fromTo("#${p}-t${i}",{opacity:0,${row ? `y:${Math.round(40 * u)}` : `x:${Math.round(dir * 24 * u)}`},filter:"blur(${Math.round(8 * u)}px)"},{opacity:1,${row ? 'y:0' : 'x:0'},filter:"blur(0px)",duration:${m.enter_s},ease:"${m.enter}"},${t.toFixed(3)});
tl.fromTo("#${p}-i${i}",{scale:0,rotation:${Math.round((rng() - 0.5) * 60)}},{scale:1,rotation:0,duration:${(m.ui_s * 1.6).toFixed(3)},ease:"${m.pop}"},${(t + 0.12).toFixed(3)});`);
      if (kinds[i] === 'bad') js.push(`tl.fromTo("#${p}-t${i}",{x:0},{x:${Math.round(10 * u)},duration:0.05,ease:"${m.enter}",repeat:3,yoyo:true,immediateRender:false},${(t + m.enter_s + 0.02).toFixed(3)});`);
    });
    if (vars.foot) js.push(`tl.fromTo("#${p}-foot",{opacity:0},{opacity:0.82,duration:${m.ui_s},ease:"${m.enter}"},${vars.foot_at});`);
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.95"><div id="${p}-col" class="${p}-col">
${words.length ? `<div id="${p}-head" class="${p}-head">${words.map((w, i) => `<span id="${p}-h${i}" class="${p}-hw">${esc(w)}</span>`).join(' ')}</div>` : ''}
<div id="${p}-list" class="${p}-list">${tags}</div>
</div>${vars.foot ? `<div id="${p}-foot" class="${p}-foot">${esc(vars.foot)}</div>` : ''}</div>`,
      css: `.${p}-wrap{position:absolute;inset:0;padding:${Math.round(22 * u)}px ${Math.round(28 * u)}px;display:flex;justify-content:${just};align-items:${alignV}}
.${p}-col{display:flex;flex-direction:column;align-items:${row ? 'center' : vars.side === 'right' ? 'flex-end' : 'flex-start'};gap:${Math.round(18 * u)}px;max-width:${row ? '100%' : Math.round(0.56 * W) + 'px'};${row ? `position:absolute;inset:${Math.round(22 * u)}px ${Math.round(28 * u)}px;justify-content:${words.length ? 'space-between' : 'flex-end'};padding-bottom:${Math.round(8 * u)}px` : ''}}
.${p}-head{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${hs}px;line-height:1.05;color:${c.ink};${vars.heading.length <= 24 ? 'white-space:nowrap;' : ''}text-align:${vars.side === 'right' ? 'right' : row ? 'center' : 'left'};${halo(look, u)}}
.${p}-hw{display:inline-block}
.${p}-list{display:flex;flex-direction:${row ? 'row' : 'column'};gap:${Math.round((row ? 28 : 14) * u)}px;align-items:${row ? 'flex-end' : vars.side === 'right' ? 'flex-end' : 'flex-start'}}
.${p}-tag{display:flex;align-items:center;gap:${Math.round(16 * u)}px;background:${c.surface}e6;border-left:${Math.round(8 * u)}px solid ${c.accent};border-radius:${Math.round(16 * u)}px;padding:${Math.round(14 * u)}px ${Math.round(26 * u)}px ${Math.round(14 * u)}px ${Math.round(16 * u)}px;box-shadow:0 ${Math.round(12 * u)}px ${Math.round(36 * u)}px ${c.bg}b3}
.${p}-ic{flex:none;width:${Math.round(fs * 1.15)}px;height:${Math.round(fs * 1.15)}px;border-radius:50%;display:flex;align-items:center;justify-content:center}
.${p}-svg{width:72%;height:72%;fill:none;stroke:${c.bg};stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round}
.${p}-tx{font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${fs}px;line-height:1.15;color:${c.ink};white-space:nowrap}
.${p}-foot{position:absolute;left:${Math.round(28 * u)}px;bottom:${Math.round(10 * u)}px;font-family:'${f.body.family}';font-weight:600;font-size:${Math.round(look.type_scale.caption * 0.9 * u)}px;color:${c.ink};opacity:0;${halo(look, u)}}`,
      js: js.join('\n'),
    };
  },
};
