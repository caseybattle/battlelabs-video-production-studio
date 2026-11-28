// Broadcast list panel (heat-broadcast look): a flat dark panel with an orange edge wipes in, an optional condensed title lands,
// then up to six rows arrive on the voice, each with a square icon tile in its kind's colour (bad = red cross,
// ok = green tick, info = orange arrow, num = orange row number, warn = !, lock, plain) and an optional right-hand value.
// `strike` times (one per row, -1 = none) draw a red line through a row, dim it and land its value ("GONE"), which is how
// the #15 checklist empties. One row with no title makes a callout tag. Placement: 9-way `position`. Original code.
import { kindCol, ICON, POS, place, split } from './_lib/hx.mjs';
import { numbers } from './_lib/legible.mjs';

export default {
  id: 'hx-list',
  vars: {
    title: { type: 'string', default: '', maxLength: 60 },
    items: { type: 'string', required: true, maxLength: 400 },
    kinds: { type: 'string', default: '' },
    values: { type: 'string', default: '', maxLength: 120 },
    at: { type: 'string', required: true },
    strike: { type: 'string', default: '' },
    position: { type: 'enum', options: POS, default: 'left' },
    width: { type: 'number', default: 0 },
    size: { type: 'enum', options: ['sm', 'md', 'lg'], default: 'md' },
    title_at: { type: 'number', default: -1 },
  },
  render({ p, vars, look, m, W, u, esc }) {
    const c = look.palette, f = look.fonts;
    const items = split(vars.items).filter(Boolean);
    if (!items.length || items.length > 6) throw new Error(`block hx-list: items needs 1-6 entries (got ${items.length})`);
    const kinds = vars.kinds ? split(vars.kinds) : items.map(() => 'plain');
    if (kinds.length !== items.length) throw new Error(`block hx-list: kinds has ${kinds.length} entries, items ${items.length}`);
    const vals = vars.values ? split(vars.values) : items.map(() => '');
    if (vals.length !== items.length) throw new Error(`block hx-list: values has ${vals.length} entries, items ${items.length}`);
    const at = numbers('hx-list', 'at', vars.at, items.length);
    const st = vars.strike ? numbers('hx-list', 'strike', vars.strike, items.length) : items.map(() => -1);
    const fs = Math.round(({ sm: 34, md: 40, lg: 48 })[vars.size] * u);
    const ic = Math.round(fs * 1.3);
    const ts = Math.round(fs * 1.45);
    const tAt = vars.title_at >= 0 ? vars.title_at : Math.max(0.05, Math.min(...at) - 0.1);   // default: the title lands with the first row
    const t0 = Math.min(vars.title ? tAt : Infinity, ...at) - 0.12;
    const rows = items.map((t, i) => {
      const k = kinds[i], col = kindCol(look, k);
      const icon = k === 'num' ? `<span class="${p}-n">${i + 1}</span>` : `<svg viewBox="0 0 24 24" class="${p}-svg">${ICON[k] || ICON.plain}</svg>`;
      const vcol = st[i] >= 0 ? kindCol(look, 'bad') : col;
      return `<div id="${p}-r${i}" class="${p}-row"><div id="${p}-i${i}" class="${p}-ic" style="background:${col}">${icon}</div><div class="${p}-tw"><span class="${p}-tx">${esc(t)}</span>${st[i] >= 0 ? `<div id="${p}-x${i}" class="${p}-x"></div>` : ''}</div>${vals[i] ? `<span id="${p}-v${i}" class="${p}-v" style="color:${vcol}">${esc(vals[i])}</span>` : ''}</div>`;
    }).join('\n');
    const js = [`tl.fromTo("#${p}-panel",{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0% 0 0)",duration:${m.ui_s},ease:"${m.enter}"},${Math.max(0, t0).toFixed(3)});`];
    if (vars.title) js.push(`tl.fromTo("#${p}-title",{opacity:0,y:${Math.round(ts * 0.3)}},{opacity:1,y:0,duration:${m.enter_s},ease:"${m.enter}"},${tAt.toFixed(3)});`);
    items.forEach((_, i) => {
      js.push(`tl.fromTo("#${p}-r${i}",{opacity:0,x:${Math.round(-20 * u)}},{opacity:1,x:0,duration:${m.enter_s},ease:"${m.enter}"},${at[i].toFixed(3)});`);
      js.push(`tl.fromTo("#${p}-i${i}",{scale:0.4},{scale:1,duration:${(m.ui_s * 1.4).toFixed(3)},ease:"${m.pop}"},${(at[i] + 0.06).toFixed(3)});`);
      if (vals[i] && st[i] < 0) js.push(`tl.fromTo("#${p}-v${i}",{opacity:0},{opacity:1,duration:${m.ui_s},ease:"${m.enter}"},${(at[i] + 0.2).toFixed(3)});`);
      if (st[i] >= 0) {
        js.push(`tl.fromTo("#${p}-x${i}",{scaleX:0},{scaleX:1,duration:${m.ui_s},ease:"${m.enter}"},${st[i].toFixed(3)});`);
        js.push(`tl.fromTo("#${p}-r${i} .${p}-tx",{opacity:1},{opacity:0.45,duration:${m.ui_s},ease:"${m.enter}",immediateRender:false},${(st[i] + 0.1).toFixed(3)});`);
        if (vals[i]) js.push(`tl.fromTo("#${p}-v${i}",{opacity:0,scale:1.3},{opacity:1,scale:1,duration:${(m.ui_s * 1.3).toFixed(3)},ease:"${m.pop}"},${(st[i] + 0.15).toFixed(3)});`);
      }
    });
    const w = vars.width > 0 ? `width:${Math.round(vars.width * W)}px;` : `max-width:${Math.round(0.62 * W)}px;`;
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.95"><div id="${p}-panel" class="${p}-panel">
${vars.title ? `<div id="${p}-title" class="${p}-title">${esc(vars.title)}</div>` : ''}
${rows}
</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;${place(vars.position)}}
.${p}-panel{${w}display:flex;flex-direction:column;gap:${Math.round(14 * u)}px;background:${c.bg}f0;border-left:${Math.round(8 * u)}px solid ${c.accent};padding:${Math.round(26 * u)}px ${Math.round(32 * u)}px}
.${p}-title{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${ts}px;line-height:1;color:${c.ink};text-transform:uppercase;margin-bottom:${Math.round(6 * u)}px}
.${p}-row{display:flex;align-items:center;gap:${Math.round(18 * u)}px}
.${p}-ic{flex:none;width:${ic}px;height:${ic}px;border-radius:${Math.round(4 * u)}px;display:flex;align-items:center;justify-content:center}
.${p}-svg{width:70%;height:70%;fill:none;stroke:${c.bg};stroke-width:3.4;stroke-linecap:round;stroke-linejoin:round}
.${p}-n{font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(ic * 0.72)}px;color:${c.bg};line-height:1}
.${p}-tw{position:relative;flex:1 1 auto;min-width:0}
.${p}-tx{font-family:'${f.body.family}';font-weight:${f.body.weight};font-size:${fs}px;line-height:1.15;color:${c.ink}}
.${p}-x{position:absolute;left:-${Math.round(6 * u)}px;right:-${Math.round(6 * u)}px;top:52%;height:${Math.round(6 * u)}px;background:${kindCol(look, 'bad')};transform-origin:left center}
.${p}-v{flex:none;margin-left:${Math.round(18 * u)}px;font-family:'${f.display.family}';font-weight:${f.display.weight};font-size:${Math.round(fs * 1.15)}px;letter-spacing:0.02em;text-transform:uppercase}`,
      js: js.join('\n'),
    };
  },
};
