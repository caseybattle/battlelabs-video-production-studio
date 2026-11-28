// Terminal card: a dark rounded window (title bar with three dots, a title and a path) settles in; a prompt types into an
// outlined input row, then code lines type one after another, character by character, behind a caret (line numbers in
// the gutter, comments dimmed, quoted strings in a light accent tint). When the typing ends the caret keeps blinking.
// Optional live preview: a white card overlapping the window's right edge builds while the code types (title at ~15%,
// media at ~35%, tag chip at ~55% of the typing, so the tag stays long enough to read); its picture pushes in slowly
// and the card floats. Optional `note`: a handwritten note with an arrow, placed above the window (12 px gap) in this
// block's own layout, so it never collides with the window. A mascot can perch on the preview card (the card's top padding grows by its feet, so
// it never covers the title), or on the window when there is no preview (PERCH vars). The whole stage is content-width and centred; the code size fits both the
// width left of the preview and the box height; `size` raises the cap (30 px per 1080) for short terminals (l: 44 px,
// fill: the largest that fits, up to 64 px), so a 2-3 line terminal reads on a phone.
// Code text may not hold < > { } in a spec: write ‹ › and ⦃ ⦄ and they print as < > { } (blocks/_lib/reel.mjs unfence).
// Original code; the clip-by-whole-characters typing was checked against the HyperFrames registry items code-typing
// and terminal-simulator (catalog).
import { voice, hexA, unfence, marked, mediaTag, placeholderFace, floor, kenBurns, drift, perch, PERCH } from './_lib/reel.mjs';
import { list } from './_lib/legible.mjs';
import { noteParts, ARROWS } from './hand-note.mjs';

// colour one code line: comments dim, "strings" tinted. Escapes as it goes.
const paint = (line, esc, p) => {
  const cm = line.search(/(\/\/|#)/);
  const code = cm >= 0 ? line.slice(0, cm) : line, note = cm >= 0 ? line.slice(cm) : '';
  return code.split(/("[^"]*"|'[^']*')/).map((s, i) => (i % 2 ? `<span class="${p}-s">${esc(s)}</span>` : esc(s))).join('') + (note ? `<span class="${p}-cm">${esc(note)}</span>` : '');
};
// the accent mixed toward white, for strings on the dark window (stays inside the look's three colours)
const tint = (hex, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + 255 * t).toString(16).padStart(2, '0')).join('');

export default {
  id: 'terminal-card',
  camSafe: true,
  vars: {
    title: { type: 'string', default: 'terminal', maxLength: 24 },
    path: { type: 'string', default: '', maxLength: 24 },
    prompt: { type: 'string', required: true, maxLength: 60 },
    lines: { type: 'string', default: '', maxLength: 900 },
    cps: { type: 'number', default: 70 },
    size: { type: 'enum', options: ['m', 'l', 'fill'], default: 'm' }, // code type cap: m 30 px, l 44 px, fill = largest that fits up to 64 px
    at: { type: 'number', default: 0.2 },
    preview: { type: 'boolean', default: false },
    preview_title: { type: 'string', default: '', maxLength: 28 },
    preview_media: { type: 'asset' },
    preview_tag: { type: 'string', default: '', maxLength: 28 },
    // 2026-11-23 options (defaults keep the old block): preview_place below = the preview card sits under the window,
    // right-aligned and overlapping its lower edge (not sliding in beside it); edit_line/edit_text/edit_at = at edit_at a
    // highlight sweeps that code line and its text is retyped as edit_text; flash_at = the preview card flashes and pops
    // (a re-render) at that time
    preview_place: { type: 'enum', options: ['right', 'below'], default: 'right' },
    edit_line: { type: 'number', default: 0 },
    edit_text: { type: 'string', default: '', maxLength: 40 },
    edit_at: { type: 'number', default: -1 },
    flash_at: { type: 'number', default: -1 },
    note: { type: 'string', default: '', maxLength: 32 },
    note_arrow: { type: 'enum', options: ARROWS, default: 'down-right' },
    ...PERCH,
  },
  render(ctx) {
    const { p, vars, look, m, tokens, u, W, H, dur, rng, esc } = ctx;
    const c = look.palette, dark = '#201B18', panel = '#2A2420', text = '#EDE4DA';
    const code = vars.lines.trim() ? list('terminal-card', 'lines', vars.lines, 14).map(unfence) : [];
    const prompt = unfence(vars.prompt), pv = vars.preview;
    const note = vars.note.trim() ? noteParts(`${p}-n`, { text: vars.note.trim(), arrow: vars.note_arrow, at: vars.at + 0.15 }, ctx) : null;
    const gap12 = Math.round(12 * u), perchRoom = vars.perch && !pv ? vars.perch_size * u * 0.8 : 0;
    // widths: with a preview the window takes 78% and the card 36% of the box, overlapping by 14%; code stays left of it
    // the stage takes 97% of the box: the window's wide shadow otherwise reached the 6% edge line under the camera drift
    const below = pv && vars.preview_place === 'below', side = pv && !below;
    const Wc = Math.round(W * 0.97), tw = Math.round(Wc * (side ? 0.78 : below ? 0.94 : 1)), pw = Math.round(Wc * 0.36), over = side ? tw + pw - Wc : 0;
    const pvH = below ? Math.round(pw * 1.22 * 0.8) : 0; // a below-preview's height that the window must leave free (it overlaps the window by ~20%)
    const editTxt = vars.edit_line > 0 && vars.edit_text ? unfence(vars.edit_text) : '';
    const cap = { m: 30, l: 44, fill: 64 }[vars.size] * u; // fill tops out at 64 px: past that it stops reading as code
    // prompt row ends 12 px short of the preview card; mono advance 0.6 em, plus the › mark, gap, paddings and caret
    const pfs = floor(Math.min(cap * 32 / 30, (tw - over - 104 * u) / (0.6 * Math.max(vars.size === 'm' ? 20 : 10, prompt.length + 2) + 0.6)), u);
    // height: note + window chrome (bar, prompt row, paddings) + n code lines at 1.55 must fit the box
    const chrome = 150 * u + pfs * 1.6, bodyH = H - (note ? note.h + gap12 : 0) - chrome - perchRoom - pvH;
    // a code line = window padding + gutter (1.4 em number, 16 px gap) + chars at 0.6 em + caret 0.55 em, and it must end
    // 18 px short of the preview card (2026-11-23: the old fit ignored the gutter, so "sound: every move" ran under the card)
    const fs = floor(Math.min(cap, (tw - over - 64 * u) / (0.6 * Math.max(vars.size === 'm' ? 24 : 12, ...code.map((l) => l.length), editTxt.length) + 2.0), code.length ? bodyH / (code.length * 1.55) : 99), u);
    // typing schedule: prompt first, then each line (a short beat between lines)
    let t = vars.at + 0.35;
    const sched = [prompt, ...code].map((l) => { const s = t, d = Math.max(0.12, l.length / vars.cps); t = s + d + 0.06; return [+s.toFixed(3), +d.toFixed(3), l.length]; });
    // the whole typing pass must finish with ~25% of the shot left to read it: squeeze the schedule if cps is too slow
    // 75% of the shot as seen: a block on a lead sub-timeline gets dur + lead (build.mjs), so the squeeze keeps the old target
    const s0 = vars.at + 0.35, room = Math.max(0.6, (dur - (ctx.lead || 0)) * 0.75 - s0), k = Math.min(1, room / (t - s0));
    if (k < 1) sched.forEach((s) => { s[0] = +(s0 + (s[0] - s0) * k).toFixed(3); s[1] = +Math.max(0.08, s[1] * k).toFixed(3); });
    const end = s0 + (t - s0) * k, last = sched.length - 1;
    const ed = editTxt && vars.edit_line <= code.length ? Math.round(vars.edit_line) : 0;
    const lineHtml = code.map((l, k) => `<div id="${p}-l${k + 1}" class="${p}-ln">${k + 1 === ed ? `<i id="${p}-hl" class="${p}-hl"></i>` : ''}<span class="${p}-no">${k + 1}</span><span class="${p}-cw"><span id="${p}-c${k + 1}" class="${p}-code">${paint(l, esc, p) || '&#8203;'}</span>${k + 1 === ed ? `<span id="${p}-ed" class="${p}-code ${p}-edt">${paint(editTxt, esc, p)}</span>` : ''}<span id="${p}-k${k + 1}" class="${p}-caret"></span></span></div>`).join('');
    const face = vars.preview_media ? mediaTag(vars.preview_media, `${p}-pm`, `${p}-pmedia`, dur) : `<div class="${p}-pmedia" style="${placeholderFace(look, rng)}"></div>`;
    const pr = perch(pv ? `${p}-pv` : `${p}-win`, ctx);
    const preview = pv ? `<div id="${p}-pv" class="${p}-pv">${pr.html}${vars.preview_title ? `<div id="${p}-pt" class="${p}-pt">${marked(vars.preview_title, esc, `${p}-pa`)}</div>` : ''}<div id="${p}-pf" class="${p}-pf">${face}</div>${vars.preview_tag ? `<div id="${p}-ptag" class="${p}-ptag">${esc(vars.preview_tag)}</div>` : ''}</div>` : '';
    const pop = tokens.springs.snappy.gsap, at = (f) => (vars.at + 0.35 + (end - vars.at - 0.35) * f).toFixed(3);
    const blinkAt = sched[last][0] + sched[last][1] + 0.1, blinks = Math.max(0, Math.floor((dur - blinkAt - 0.1) / 0.5) * 2 - 1);
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.75"><div class="${p}-col">${note ? `<div class="${p}-noterow">${note.html}</div>` : ''}<div id="${p}-stage" class="${p}-stage"><div id="${p}-win" class="${p}-win">${pv ? '' : pr.html}
<div id="${p}-bar" class="${p}-bar"><i></i><i></i><i></i><span class="${p}-title">${esc(vars.title)}</span><span class="${p}-path">${esc(vars.path)}</span></div>
<div id="${p}-prow" class="${p}-prompt"><span class="${p}-gt">&#8250;</span><span class="${p}-cw"><span id="${p}-c0" class="${p}-code ${p}-pr">${esc(prompt)}</span><span id="${p}-k0" class="${p}-caret"></span></span></div>
<div class="${p}-body">${lineHtml}</div></div>${preview}</div></div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:center;padding-top:${Math.round(perchRoom)}px}
.${p}-col{display:flex;flex-direction:column;align-items:stretch;gap:${gap12}px;width:${pv ? Wc : tw}px}
.${p}-noterow{display:flex;justify-content:flex-start;padding-left:${Math.round(18 * u)}px}
.${p}-stage{position:relative;display:flex;align-items:center${below ? ';flex-direction:column' : ''}}
.${p}-win{box-sizing:border-box;position:relative;flex:none;width:${tw}px;background:${dark};border-radius:${Math.round(26 * u)}px;padding:${Math.round(16 * u)}px ${Math.round(18 * u)}px ${Math.round(22 * u)}px;box-shadow:0 ${Math.round(26 * u)}px ${Math.round(60 * u)}px ${hexA('#3A1A08', 0.32)},0 ${Math.round(4 * u)}px ${Math.round(10 * u)}px ${hexA('#3A1A08', 0.18)}}
.${p}-bar{display:flex;align-items:center;gap:${Math.round(8 * u)}px;padding:0 ${Math.round(4 * u)}px ${Math.round(14 * u)}px}
.${p}-bar i{display:block;width:${Math.round(12 * u)}px;height:${Math.round(12 * u)}px;border-radius:50%;background:${hexA(text, 0.35)}}
.${p}-bar i:first-child{background:${c.accent}}
.${p}-title{margin-left:${Math.round(10 * u)}px;${voice(look, 'body')};font-size:${floor(28 * u, u)}px;color:${text}}
.${p}-path{margin-left:auto;margin-right:${Math.round(over)}px;${voice(look, 'mono')};font-size:${floor(26 * u, u)}px;color:${hexA(text, 0.62)}}
.${p}-prompt{display:flex;align-items:center;gap:${Math.round(12 * u)}px;border:${Math.max(1, Math.round(2 * u))}px solid ${hexA(c.accent, 0.75)};background:${panel};border-radius:${Math.round(12 * u)}px;padding:${Math.round(14 * u)}px ${Math.round(16 * u)}px;margin-bottom:${Math.round(16 * u)}px;margin-right:${Math.round(over ? over + 12 * u : 0)}px}
.${p}-gt{${voice(look, 'mono')};font-size:${pfs}px;color:${hexA(text, 0.5)}}
.${p}-cw{position:relative;display:inline-block;white-space:pre}
.${p}-code{${voice(look, 'mono')};font-size:${fs}px;line-height:1.55;color:${text};white-space:pre;clip-path:inset(-10% 100% -10% 0)}
.${p}-pr{font-size:${pfs}px}
.${p}-caret{position:absolute;top:12%;bottom:12%;left:0;width:0.55em;${voice(look, 'mono')};font-size:${fs}px;background:${c.accent};opacity:0}
.${p}-prompt .${p}-caret{font-size:${pfs}px}
.${p}-ln{display:flex;gap:${Math.round(16 * u)}px;padding-left:${Math.round(4 * u)}px}
.${p}-ln{position:relative}
.${p}-hl{position:absolute;left:-${Math.round(8 * u)}px;right:-${Math.round(8 * u)}px;top:0;bottom:0;border-radius:${Math.round(8 * u)}px;background:${hexA(c.accent, 0.42)};opacity:0}
.${p}-edt{position:absolute;left:0;top:0;color:#FFFFFF;clip-path:inset(-10% 100% -10% 0)}
.${p}-no{${voice(look, 'mono')};font-size:${fs}px;line-height:1.55;color:${hexA(text, 0.5)};min-width:1.4em;text-align:right}
.${p}-s{color:${tint(c.accent, 0.55)}}
.${p}-cm{color:${hexA(text, 0.62)}}
.${p}-pv{box-sizing:border-box;position:relative;flex:none;width:${pw}px;${below ? `align-self:flex-end;margin-top:${-Math.round(pw * 0.24)}px;margin-right:${Math.round(Wc * 0.03)}px;z-index:2;` : `margin-left:${-Math.round(over)}px;`}background:${c.surface};border-radius:${Math.round(24 * u)}px;padding:${Math.round(16 * u)}px;${pv && vars.perch ? `padding-top:${Math.round(16 * u + vars.perch_size * u * 0.24)}px;` : ''}display:flex;flex-direction:column;align-items:center;gap:${Math.round(12 * u)}px;box-shadow:0 ${Math.round(18 * u)}px ${Math.round(44 * u)}px ${hexA('#3A1A08', 0.22)}}
.${p}-pt{${voice(look, 'display')};font-size:${Math.round(pw * 0.13)}px;line-height:1;color:${c.ink};text-align:center;white-space:nowrap}
.${p}-pa{${voice(look, 'accent')};color:${c.accent};font-size:1.08em}
.${p}-pf{width:100%;height:${Math.round(pw * 0.8)}px;overflow:hidden;border-radius:${Math.round(16 * u)}px;clip-path:inset(0 round ${Math.round(16 * u)}px);isolation:isolate}
.${p}-pmedia{display:block;width:100%;height:100%;object-fit:cover}
.${p}-ptag{${voice(look, 'body')};font-size:${floor(pw * 0.075, u)}px;color:${c.surface};background:${c.ink};padding:${Math.round(6 * u)}px ${Math.round(14 * u)}px;border-radius:${Math.round(20 * u)}px;white-space:nowrap}
${note ? note.css : ''}
${pr.css}`,
      js: `tl.fromTo("#${p}-win",{opacity:0,y:${Math.round(40 * u)},rotationX:10,transformPerspective:${Math.round(W * 2)}},{opacity:1,y:0,rotationX:0,transformPerspective:${Math.round(W * 2)},duration:${m.enter_s},ease:"${m.enter}"},${vars.at});
[${sched.map((s) => `[${s.join(',')}]`).join(',')}].forEach(function(s,k){var el=document.getElementById("${p}-c"+k),ca=document.getElementById("${p}-k"+k),o={n:0};
tl.fromTo(o,{n:0},{n:s[2],duration:s[1],ease:"${tokens.curves['ease-in-out-sine'].gsap}",onUpdate:function(){var n=Math.round(o.n);el.style.clipPath="inset(-10% calc(100% - "+n+"ch) -10% 0)";ca.style.left=n+"ch";}},s[0]);
tl.fromTo(ca,{opacity:0},{opacity:1,duration:0.04,ease:"${m.enter}"},s[0]);
if(k<${last})tl.fromTo(ca,{opacity:1},{opacity:0,duration:0.04,ease:"${m.exit}",immediateRender:false},s[0]+s[1]+0.05);});
${blinks > 0 ? `tl.fromTo("#${p}-k${last}",{opacity:1},{opacity:0.1,duration:0.25,ease:"${m.camera}",repeat:${blinks},yoyo:true,immediateRender:false},${blinkAt.toFixed(3)});` : ''}
${pv ? `tl.fromTo("#${p}-pv",{opacity:0,y:${Math.round(40 * u)},rotation:4},{opacity:1,y:0,rotation:2,duration:${m.enter_s},ease:"${m.enter}"},${at(0.08)});
${vars.preview_title ? `tl.fromTo("#${p}-pt",{opacity:0,y:${Math.round(14 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${m.enter}"},${at(0.15)});` : ''}
tl.fromTo("#${p}-pf",{opacity:0,scale:0.5},{opacity:1,scale:1,duration:${(m.ui_s * 1.6).toFixed(3)},ease:"${pop}"},${at(0.35)});
${vars.preview_tag ? `tl.fromTo("#${p}-ptag",{opacity:0,y:${Math.round(10 * u)}},{opacity:1,y:0,duration:${m.ui_s},ease:"${pop}"},${at(0.55)});` : ''}
${kenBurns(`#${p}-pf .${p}-pmedia`, { dur, m })}
${drift(`#${p}-pv`, { at: Math.min(+at(0.08) + m.enter_s, dur - 0.5), dur, m, amp: -7, period: 1.3 })}` : ''}
${ed ? `tl.fromTo("#${p}-hl",{opacity:0,scaleX:0.2,transformOrigin:"0% 50%"},{opacity:1,scaleX:1,duration:0.18,ease:"${m.enter}"},${vars.edit_at});
tl.fromTo("#${p}-hl",{opacity:1},{opacity:0.45,duration:0.5,ease:"${m.exit}",immediateRender:false},${(vars.edit_at + 0.5).toFixed(3)});
tl.fromTo("#${p}-c${ed}",{opacity:1},{opacity:0,duration:0.06,ease:"${m.exit}",immediateRender:false},${(vars.edit_at + 0.12).toFixed(3)});
(function(){var el=document.getElementById("${p}-ed"),o={n:0};tl.fromTo(o,{n:0},{n:${editTxt.length},duration:${Math.max(0.15, editTxt.length / 40).toFixed(3)},ease:"${tokens.curves['ease-in-out-sine'].gsap}",onUpdate:function(){el.style.clipPath="inset(-10% calc(100% - "+Math.round(o.n)+"ch) -10% 0)";}},${(vars.edit_at + 0.14).toFixed(3)});})();` : ''}
${pv && vars.flash_at >= 0 ? `tl.fromTo("#${p}-pf",{filter:"brightness(1)"},{filter:"brightness(1.9)",duration:0.1,ease:"${m.enter}",immediateRender:false},${vars.flash_at});
tl.fromTo("#${p}-pf",{filter:"brightness(1.9)"},{filter:"brightness(1)",duration:0.35,ease:"${m.exit}",immediateRender:false},${(vars.flash_at + 0.1).toFixed(3)});
tl.fromTo("#${p}-pv",{scale:1},{scale:1.06,duration:0.12,ease:"${m.enter}",immediateRender:false},${vars.flash_at});
tl.fromTo("#${p}-pv",{scale:1.06},{scale:1,duration:0.35,ease:"${tokens.springs.snappy.gsap}",immediateRender:false},${(vars.flash_at + 0.12).toFixed(3)});` : ''}
${note ? note.js : ''}
${pr.js}`,
    };
  },
};
