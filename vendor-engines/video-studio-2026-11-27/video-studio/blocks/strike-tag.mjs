// Strike tag: a media tag ("old") sits on screen, an accent line strikes through it at `at`, the old tag lifts away
// softly and a new dark tag ("new", *word* = accent run) pops into the same spot. With `media` (image or video asset)
// the tag rides the top-left corner of a white-framed media card that fills the box, so the swap relabels what the
// viewer is watching; without it the tag stands alone at `position`, larger. The old tag is in early, full size and
// full contrast, so it reads before the strike. Between beats the new tag pulses, the picture pushes in and the card
// floats. A mascot can perch on the card (PERCH vars, media mode only).
// Minimum shot: qa readcheck needs old and new each on screen chars/15 + 1.5 s, so 8-10 character tags need ~4.5 s
// (at ~ old chars/15 + 1.3). The tags are divs, not spans: QA's text sampler lifts a span to its nearest id'd ancestor, which read both tags as
// one string ("one theme40 themes").
// The new text may not hold < > in a spec: write ‹/› for </> (blocks/_lib/reel.mjs unfence).
// Original code; the strike-then-swap order was checked against the HyperFrames registry items strikethrough-replace
// and text-state-swap (catalog).
import { voice, hexA, marked, unfence, mediaTag, corner, cornerPad, floor, CORNERS, kenBurns, drift, pulse, perch, PERCH } from './_lib/reel.mjs';
import { onAccent } from './_lib/legible.mjs';


export default {
  id: 'strike-tag',
  camSafe: true,
  vars: {
    old: { type: 'string', required: true, maxLength: 24 },
    new: { type: 'string', required: true, maxLength: 24 },
    media: { type: 'asset' },
    position: { type: 'enum', options: CORNERS, default: 'center' },
    at: { type: 'number', default: 1.4 }, // the old tag needs ~1.5 s on screen before the strike (qa readcheck)
    ...PERCH,
  },
  render(ctx) {
    const { p, vars, look, m, tokens, u, W, H, dur, esc } = ctx;
    const c = look.palette, card = !!vars.media;
    const fs = floor((card ? 44 : 52) * u, u), pad = `${Math.round(fs * 0.38)}px ${Math.round(fs * 0.62)}px`;
    const [jx, ay] = card ? ['center', 'center'] : corner(vars.position), t = vars.at;
    const tags = `<div class="${p}-tags"><div id="${p}-old" class="${p}-tag ${p}-old">${esc(unfence(vars.old))}<i id="${p}-line" class="${p}-line"></i></div><div id="${p}-new" class="${p}-tag ${p}-new">${marked(vars.new, esc, `${p}-a`)}</div></div>`;
    const perchRoom = card && vars.perch ? vars.perch_size * u * 0.8 : 0;
    const cw = Math.round(W * 0.98), ch = Math.round(Math.min(H * 0.98 - perchRoom, cw * 1.05));
    const pr = card ? perch(`${p}-card`, ctx) : { html: '', css: '', js: '' };
    const landed = t + 0.6 + m.ui_s * 1.6;
    const beats = [
      ...[0.5, 1.5].map((x) => landed + x).filter((x) => x < dur - 0.45).map((at) => pulse(`#${p}-new`, { at, m, to: 1.08 })),
      card ? kenBurns(`#${p}-m`, { dur, m }) : '',
      drift(card ? `#${p}-card` : `#${p}-tags`, { at: card ? 0.05 + m.enter_s + 0.02 : landed, dur, m, amp: -6, period: 1.4 }),
    ].join('\n');
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.8">${card ? `<div id="${p}-card" class="${p}-card">${pr.html}<div class="${p}-mf">${mediaTag(vars.media, `${p}-m`, `${p}-media`, dur)}</div>${tags}</div>` : tags}</div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:${jx};align-items:${ay};padding:${card ? `${Math.round(perchRoom)}px 0 0` : cornerPad(vars.position)}}
.${p}-card{box-sizing:border-box;position:relative;width:${cw}px;height:${ch}px;background:${c.surface};padding:${Math.round(8 * u)}px;border-radius:${Math.round(30 * u)}px;box-shadow:0 ${Math.round(20 * u)}px ${Math.round(50 * u)}px ${hexA('#5A2A10', 0.2)},0 ${Math.round(3 * u)}px ${Math.round(8 * u)}px ${hexA('#5A2A10', 0.1)}}
.${p}-mf{width:100%;height:100%;overflow:hidden;border-radius:${Math.round(24 * u)}px;clip-path:inset(0 round ${Math.round(24 * u)}px);isolation:isolate}
.${p}-media{display:block;width:100%;height:100%;object-fit:cover}
.${p}-tags{display:grid;${card ? `position:absolute;left:${Math.round(24 * u)}px;top:${Math.round(24 * u)}px;` : ''}}
.${p}-tag{grid-area:1/1;justify-self:start;position:relative;white-space:nowrap;font-size:${fs}px;line-height:1;padding:${pad};border-radius:${Math.round(fs * 0.4)}px}
.${p}-old{${voice(look, 'body')};background:${c.surface};color:${c.ink};box-shadow:0 ${Math.round(4 * u)}px ${Math.round(12 * u)}px ${hexA('#5A2A10', 0.22)}}
.${p}-line{position:absolute;left:8%;right:8%;top:50%;height:${Math.max(3, Math.round(fs * 0.1))}px;margin-top:-${Math.max(1, Math.round(fs * 0.05))}px;background:${c.accent};border-radius:2px;transform-origin:0 50%;transform:scaleX(0)}
.${p}-new{${voice(look, 'mono')};background:${c.ink};color:${c.bg};opacity:0}
.${p}-a{color:${onAccent(c)};background:${c.accent};padding:0 0.28em;margin:0 -0.04em;border-radius:0.35em}
${pr.css}`,
      js: `${card ? `tl.fromTo("#${p}-card",{opacity:0,scale:0.92,y:${Math.round(30 * u)}},{opacity:1,scale:1,y:0,duration:${m.enter_s},ease:"${m.enter}"},0.05);` : ''}
tl.fromTo("#${p}-old",{opacity:0,scale:0.8},{opacity:1,scale:1,duration:${(m.ui_s * 1.4).toFixed(3)},ease:"${tokens.springs.snappy.gsap}"},${card ? 0.2 : 0.05});
tl.fromTo("#${p}-line",{scaleX:0},{scaleX:1,duration:0.24,ease:"${tokens.curves['ease-out-quart'].gsap}"},${t});
tl.fromTo("#${p}-old",{opacity:1,y:0,filter:"blur(0px)"},{opacity:0,y:${Math.round(-16 * u)},filter:"blur(${Math.round(6 * u)}px)",duration:0.28,ease:"${m.exit}",immediateRender:false},${(t + 0.45).toFixed(3)});
// opacity snaps in fast (a half-faded accent run fails the contrast check); scale and lift take the spring
tl.fromTo("#${p}-new",{opacity:0},{opacity:1,duration:0.08,ease:"${m.enter}"},${(t + 0.6).toFixed(3)});
tl.fromTo("#${p}-new",{scale:0.6,y:${Math.round(10 * u)}},{scale:1,y:0,duration:${(m.ui_s * 1.6).toFixed(3)},ease:"${tokens.springs.snappy.gsap}"},${(t + 0.6).toFixed(3)});
${beats}
${pr.js}`,
    };
  },
};
