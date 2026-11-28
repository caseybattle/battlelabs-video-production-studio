// Receipt card: a white card with a soft shadow tilts in from 3D (a slight rotationX and lift, settling flat), its header
// (title in the display face, optional pale accent badge) lands, then rows build one by one: grey label on the left,
// bold value on the right, hairlines between. Values take *word* for the accent; `good` (row number, 1-based) shows that
// row's value in the look's semantic ok colour (green), once. Rows are labels "a | b | c" and values "x | y | z".
// Between beats a pulse runs down the values, the badge pulses and the card floats; a mascot can perch on the card's
// corner (PERCH vars). `size` s|m|l|fill scales the type and rows (fill: largest that fits the box), so a big card
// reads full, not empty. Original code; row rhythm checked against the HyperFrames registry items mk-specs-list and
// settings rows (catalog).
import { voice, hexA, marked, floor, drift, pulse, perch, PERCH } from './_lib/reel.mjs';
import { list, fit } from './_lib/legible.mjs';

export default {
  id: 'receipt-card',
  camSafe: true,
  vars: {
    title: { type: 'string', default: '', maxLength: 24 },
    badge: { type: 'string', default: '', maxLength: 20 },
    labels: { type: 'string', required: true, maxLength: 160 },
    values: { type: 'string', required: true, maxLength: 160 },
    good: { type: 'number', default: 0 },
    position: { type: 'enum', options: ['upper', 'center', 'lower'], default: 'center' },
    at: { type: 'number', default: 0.2 },
    pace: { type: 'number', default: 0.15 },
    size: { type: 'enum', options: ['s', 'm', 'l', 'fill'], default: 'm' },
    punch_at: { type: 'number', default: -1 }, // 2026-11-23: at this time the `good` value scales up and flashes (-1 = off)
    punch_scale: { type: 'number', default: 1.35 }, // type scale; fill = largest that fits the box
    ...PERCH,
  },
  render(ctx) {
    const { p, vars, look, m, tokens, u, W, H, dur, esc } = ctx;
    const c = look.palette, labels = list('receipt-card', 'labels', vars.labels, 5), values = list('receipt-card', 'values', vars.values, 5);
    if (labels.length !== values.length) throw new Error(`block receipt-card: ${labels.length} labels but ${values.length} values`);
    const cw = Math.round(W * 0.98), pad = Math.round(cw * 0.07);
    const longest = Math.max(...labels.map((l, k) => l.length + values[k].replace(/\*/g, '').length));
    // value size: the look's h2 * 0.8 times the size step, capped by the width (fit) and by the box height
    // (card height ~ 2 pad + title 1.25 vs + pad/2 + rows of 1.68 vs; rows grow with the type, so the card fills, not just widens)
    const perchRoom = vars.perch ? vars.perch_size * u * 0.8 : 0, n = labels.length, hasHead = !!(vars.title || vars.badge);
    const byH = (H - perchRoom - 2 * pad - (hasHead ? pad * 0.5 : 0)) / ((hasHead ? 1.25 : 0) + n * 1.68) * 0.96;
    const want = { s: 0.8, m: 1, l: 1.4, fill: 9 }[vars.size] * look.type_scale.h2 * 0.8 * u;
    const vs = Math.max(floor(28 * u, u), Math.round(Math.min(fit(want, cw - 2 * pad, longest + 4, 0.55), byH))), ls = floor(vs * 0.62, u);
    const ok = (look.semantic && look.semantic.ok) || c.accent, g = Math.round(vars.good) - 1, t0 = vars.at;
    const rows = labels.map((l, k) => `<div id="${p}-r${k}" class="${p}-row"><span class="${p}-lab">${esc(l)}</span><span id="${p}-v${k}" class="${p}-val"${k === g ? ` style="color:${ok}"` : ''}>${marked(values[k], esc, `${p}-a`)}</span></div>`).join('');
    const ay = { upper: 'flex-start', center: 'center', lower: 'flex-end' }[vars.position];
    const head = vars.title || vars.badge ? `<div id="${p}-head" class="${p}-head">${vars.title ? `<span class="${p}-title">${esc(vars.title)}</span>` : ''}${vars.badge ? `<span id="${p}-badge" class="${p}-badge">${esc(vars.badge)}</span>` : ''}</div>` : '';
    const rowStart = t0 + m.enter_s * 0.35 + (head ? 0.1 : 0), built = rowStart + 0.1 + (labels.length - 1) * vars.pace + m.ui_s * 1.6;
    const pr = perch(`${p}-card`, ctx);
    const waves = [0.4, 1.7].map((x) => built + x).filter((t) => t + labels.length * 0.12 + 0.36 < dur);
    const beats = [
      ...waves.flatMap((t) => labels.map((_, k) => (k === g && vars.punch_at >= 0 && Math.abs(t + k * 0.12 - vars.punch_at) < 0.8 ? '' : pulse(`#${p}-v${k}`, { at: t + k * 0.12, m, to: 1.08 })))),
      g >= 0 && vars.punch_at >= 0 ? `tl.fromTo("#${p}-v${g}",{scale:1},{scale:${vars.punch_scale},duration:0.14,ease:"${m.enter}",immediateRender:false},${vars.punch_at});
tl.fromTo("#${p}-v${g}",{scale:${vars.punch_scale}},{scale:1,duration:0.45,ease:"${tokens.springs.bouncy.gsap}",immediateRender:false},${(vars.punch_at + 0.14).toFixed(3)});
tl.fromTo("#${p}-v${g}",{textShadow:"0 0 0px ${hexA(ok, 0)}"},{textShadow:"0 0 ${Math.round(28 * u)}px ${hexA(ok, 0.9)}",duration:0.1,ease:"${m.enter}",immediateRender:false},${vars.punch_at});
tl.fromTo("#${p}-v${g}",{textShadow:"0 0 ${Math.round(28 * u)}px ${hexA(ok, 0.9)}"},{textShadow:"0 0 0px ${hexA(ok, 0)}",duration:0.4,ease:"${m.exit}",immediateRender:false},${(vars.punch_at + 0.1).toFixed(3)});` : '',
      vars.badge ? [1.05, 2.35].map((x) => built + x).filter((t) => t < dur - 0.45).map((at) => pulse(`#${p}-badge`, { at, m, to: 1.1 })).join('\n') : '',
      drift(`#${p}-card`, { at: t0 + m.enter_s + 0.02, dur, m, amp: -6, period: 1.4 }),
    ].join('\n');
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.85"><div id="${p}-card" class="${p}-card">${pr.html}${head}${rows}</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:${ay};padding-top:${Math.round(perchRoom)}px}
.${p}-card{box-sizing:border-box;position:relative;width:${cw}px;background:${c.surface};border-radius:${Math.round(34 * u)}px;padding:${pad}px;box-shadow:0 ${Math.round(24 * u)}px ${Math.round(60 * u)}px ${hexA('#5A2A10', 0.18)},0 ${Math.round(3 * u)}px ${Math.round(10 * u)}px ${hexA('#5A2A10', 0.08)},0 0 ${Math.round(80 * u)}px ${hexA(c.accent, 0.08)}}
.${p}-head{display:flex;align-items:center;justify-content:space-between;gap:${Math.round(16 * u)}px;padding-bottom:${Math.round(pad * 0.5)}px}
.${p}-title{${voice(look, 'display')};font-size:${Math.round(vs * 1.25)}px;line-height:1;color:${c.ink};white-space:nowrap}
.${p}-badge{${voice(look, 'body')};font-size:${Math.round(ls * 0.95)}px;color:${c.accent};background:${hexA(c.accent, 0.12)};padding:${Math.round(8 * u)}px ${Math.round(18 * u)}px;border-radius:${Math.round(30 * u)}px;white-space:nowrap}
.${p}-row{display:flex;align-items:baseline;justify-content:space-between;gap:${Math.round(20 * u)}px;padding:${Math.round(vs * 0.34)}px 0;border-top:${Math.max(1, Math.round(2 * u))}px solid ${hexA(c.mid, 0.18)}}
.${p}-lab{${voice(look, 'body')};font-weight:500;font-size:${ls}px;color:${c.mid};white-space:nowrap}
.${p}-val{display:inline-block;${voice(look, 'display')};font-size:${vs}px;line-height:1;color:${c.ink};white-space:nowrap;transform-origin:100% 60%}
.${p}-a{color:${c.accent}}
${pr.css}`,
      js: `tl.fromTo("#${p}-card",{opacity:0,y:${Math.round(50 * u)},rotationX:24,transformPerspective:${Math.round(W * 1.8)}},{opacity:1,y:0,rotationX:0,transformPerspective:${Math.round(W * 1.8)},duration:${m.enter_s},ease:"${m.enter}"},${t0});
${head ? `tl.fromTo("#${p}-head",{opacity:0,y:${Math.round(12 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},${(t0 + 0.2).toFixed(3)});` : ''}
tl.fromTo(".${p}-row",{opacity:0,x:${Math.round(-18 * u)}},{opacity:1,x:0,duration:${m.ui_s},ease:"${m.enter}",stagger:${vars.pace}},${rowStart.toFixed(3)});
tl.fromTo(".${p}-val",{scale:0.7,opacity:0},{scale:1,opacity:1,duration:${(m.ui_s * 1.6).toFixed(3)},ease:"${tokens.springs.snappy.gsap}",stagger:${vars.pace}},${(rowStart + 0.1).toFixed(3)});
${beats}
${pr.js}`,
    };
  },
};
