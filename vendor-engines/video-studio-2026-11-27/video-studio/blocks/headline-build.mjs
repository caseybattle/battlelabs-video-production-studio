// Headline build: a headline lands one word at a time at a speaking pace (each word rises a little out of a soft blur),
// accent words switch voice to the look's italic serif in the accent colour, and an optional letter-spaced monospace
// kicker (bold ink: thin accent mono read faint on cream) with an accent dot builds above it first. Usable as a shot's
// text style (takes `say`). `backing: card` sets the headline on a white rounded card, for headlines over gameplay.
// Markup in `say`: *word* (or *several words*) = accent voice; "|" forces a line break.
// Between beats: an accent underline sweeps under the accent words, the kicker dot pulses and the headline drifts slowly.
// Original code. Pacing idea checked against the HyperFrames registry items per-word-crossfade and per-word-rise (catalog).
import { voice, runs, unfence, floor, drift, pulse } from './_lib/reel.mjs';
import { fit, place } from './_lib/legible.mjs';

export default {
  id: 'headline-build',
  camSafe: true,
  vars: {
    say: { type: 'string', required: true, maxLength: 120 },
    kicker: { type: 'string', default: '', maxLength: 32 },
    backing: { type: 'enum', options: ['none', 'card'], default: 'none' },
    enter: { type: 'enum', options: ['build', 'none'], default: 'build' }, // none: kicker and words in full from frame 0
    position: { type: 'enum', options: ['upper', 'center', 'lower'], default: 'upper' },
    size: { type: 'enum', options: ['h1', 'display', 'h2'], default: 'h1' },
    at: { type: 'number', default: 0.15 },
    pace: { type: 'number', default: 0.2 },
  },
  render({ p, vars, look, m, u, W, dur, esc }) {
    const c = look.palette;
    const lines = vars.say.split('|').map((l) => l.trim()).filter(Boolean);
    // words with their voice: [{ text, accent, line }]
    const words = lines.flatMap((l, li) => runs(l).flatMap((r) => r.text.split(/\s+/).filter(Boolean).map((t) => ({ text: unfence(t), accent: r.accent, line: li }))));
    const longest = Math.max(...lines.map((l) => l.replace(/\*/g, '').length));
    // forced lines must fit on one line each; free text may wrap, so size it for ~16 chars a line
    const size = fit(look.type_scale[vars.size] * u, 0.94 * W, lines.length > 1 ? longest : Math.min(longest, 16), 0.56);
    const ks = floor(look.type_scale.caption * 0.9 * u, u), ul = Math.max(3, Math.round(size * 0.05));
    const still = vars.enter === 'none';
    const kick = vars.kicker.trim() ? vars.kicker.trim().split(/\s+/) : [];
    const lineHtml = lines.map((_, li) => `<p id="${p}-l${li}" class="${p}-line">${words.map((w, k) => (w.line === li ? `<span id="${p}-w${k}" class="${p}-w${w.accent ? ` ${p}-a` : ''}">${esc(w.text)}</span>` : '')).join(' ')}</p>`).join('');
    // the kicker leads by at most 0.16 s, so the headline itself is in early (the first frame is the thumbnail)
    const t0 = vars.at, kickEnd = t0 + Math.min(0.16, kick.length * 0.08), start = kick.length ? kickEnd : t0;
    const landed = start + (words.length - 1) * vars.pace + m.ui_s * 1.3;
    const accents = words.map((w, k) => (w.accent ? k : -1)).filter((k) => k >= 0);
    const pulses = kick.length ? [0.5, 1.4, 2.3].map((d) => landed + d).filter((x) => x < dur - 0.45).map((at) => pulse(`#${p}-dot`, { at, m, to: 1.5 })).join('\n') : '';
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.9"><div id="${p}-box" class="${p}-box">${kick.length ? `<div id="${p}-kick" class="${p}-kick"><span id="${p}-dot" class="${p}-dot"></span>${kick.map((k, i) => `<span id="${p}-k${i}" class="${p}-kw">${esc(k)}</span>`).join('')}</div>` : ''}${lineHtml}</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;padding:0 1%;align-items:${place(vars.position)}}
.${p}-box{display:flex;flex-direction:column;align-items:center;gap:${Math.round(size * 0.02)}px${vars.backing === 'card' ? `;background:${c.surface};padding:${Math.round(size * 0.32)}px ${Math.round(size * 0.45)}px;border-radius:${Math.round(size * 0.3)}px;box-shadow:0 ${Math.round(18 * u)}px ${Math.round(44 * u)}px rgba(90,42,16,0.2)` : ''}}
.${p}-kick{display:flex;align-items:center;gap:${Math.round(ks * 0.7)}px;margin-bottom:${Math.round(size * 0.22)}px;${voice(look, 'mono')};font-size:${ks}px;letter-spacing:0.22em;text-transform:uppercase;font-weight:700;color:${c.ink}}
.${p}-dot{width:${Math.round(ks * 0.55)}px;height:${Math.round(ks * 0.55)}px;border-radius:50%;background:${c.accent}}
.${p}-kw{display:inline-block}
.${p}-line{margin:0;text-align:center;${voice(look, 'display')};font-size:${size}px;line-height:1.02;color:${c.ink}}
.${p}-w{display:inline-block}
.${p}-a{${voice(look, 'accent')};color:${c.accent};font-size:${Math.round(size * 1.1)}px;line-height:0.9;padding-right:0.04em;background:linear-gradient(${c.accent},${c.accent}) no-repeat 0 96% / 0% ${ul}px}`,
      js: `${!still && kick.length ? `tl.fromTo("#${p}-dot",{scale:0,opacity:0},{scale:1,opacity:1,duration:${m.ui_s},ease:"${m.pop}"},${t0.toFixed(3)});
tl.fromTo(".${p}-kw",{opacity:0,x:${Math.round(-8 * u)}},{opacity:1,x:0,duration:${m.ui_s},ease:"${m.enter}",stagger:0.08},${(t0 + 0.06).toFixed(3)});` : ''}
${still ? '' : `tl.fromTo(".${p}-w",{opacity:0,y:${Math.round(size * 0.28)},filter:"blur(${Math.round(8 * u)}px)"},{opacity:1,y:0,filter:"blur(0px)",duration:${(m.ui_s * 1.3).toFixed(3)},ease:"${m.enter}",stagger:${vars.pace}},${start.toFixed(3)});`}
[${accents.join(',')}].forEach(function(k){tl.fromTo("#${p}-w"+k,{scale:0.88},{scale:1,duration:${(m.ui_s * 2).toFixed(3)},ease:"${m.pop}",immediateRender:false},${start.toFixed(3)}+k*${vars.pace}+0.04);});
${accents.length ? `tl.fromTo(".${p}-a",{backgroundSize:"0% ${ul}px"},{backgroundSize:"100% ${ul}px",duration:0.45,ease:"${m.enter}",stagger:0.12},${(landed + 0.05).toFixed(3)});` : ''}
${pulses}
${drift(`#${p}-box`, { at: Math.min(landed, dur - 0.5), dur, m, amp: -6, period: 1.4 })}`,
    };
  },
};
