// Media card: one large framed picture or clip (gameplay, a screen recording, a photo) in a white rounded card with a
// soft warm shadow, filling the box width (~88% of a 9:16 frame on the reels stage) at the spec's aspect, shrunk to fit
// when the box is short. `enter: none` shows it full size from frame 0 (a hook that opens on a big, bright subject);
// `rise` lifts it in at `at`. An optional dark label (*word* = accent run) rides the top-left corner. Between beats the
// picture pushes in, the card floats and the label pulses. A mascot can perch on the card (PERCH vars).
// Video assets play as timed clips (blocks/_lib/reel.mjs mediaTag): give it a clip at least as long as the shot.
// Original code; replaces the pre-rendered alpha webm cards the reels were faking this with.
import { voice, hexA, marked, mediaTag, floor, kenBurns, drift, pulse, perch, PERCH } from './_lib/reel.mjs';
import { onAccent } from './_lib/legible.mjs';

const RATIO = { '9:16': 9 / 16, '4:5': 4 / 5, '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9 };

export default {
  id: 'media-card',
  camSafe: true,
  vars: {
    media: { type: 'asset', required: true },
    aspect: { type: 'enum', options: Object.keys(RATIO), default: '4:5' },
    width: { type: 'number', default: 1 }, // share of the box width (the box is already 88% of a reels frame)
    enter: { type: 'enum', options: ['none', 'rise'], default: 'rise' },
    align: { type: 'enum', options: ['center', 'top', 'bottom'], default: 'center' }, // 2026-11-23: where the card sits in the box's height
    offset_y: { type: 'number', default: 0 }, // px at 1080, + = down: nudges the card after align (keep it inside the safe box)
    at: { type: 'number', default: 0.05 },
    label: { type: 'string', default: '', maxLength: 28 },
    label_at: { type: 'number', default: 0.3 },
    ...PERCH,
  },
  render(ctx) {
    const { p, vars, look, m, tokens, u, W, H, dur, esc } = ctx;
    const c = look.palette, perchRoom = vars.perch ? vars.perch_size * u * 0.8 : 0;
    const r = RATIO[vars.aspect], maxW = W * Math.max(0.3, Math.min(1, vars.width)), maxH = H - perchRoom;
    const cw = Math.round(Math.min(maxW, maxH * r)), ch = Math.round(cw / r);
    const fs = floor(44 * u, u), still = vars.enter === 'none', t0 = still ? 0 : vars.at;
    const pr = perch(`${p}-card`, ctx);
    const landed = still ? 0.3 : t0 + m.enter_s;
    const beats = [
      kenBurns(`#${p}-m`, { dur, m }),
      drift(`#${p}-card`, { at: landed, dur, m, amp: -6, period: 1.4 }),
      ...(vars.label ? [vars.label_at + 1.0, vars.label_at + 2.2].filter((x) => x < dur - 0.45).map((at) => pulse(`#${p}-lab`, { at, m, to: 1.07 })) : []),
    ].join('\n');
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.8"><div id="${p}-card" class="${p}-card">${pr.html}<div class="${p}-mf">${mediaTag(vars.media, `${p}-m`, `${p}-media`, dur)}</div>${vars.label ? `<div id="${p}-lab" class="${p}-lab">${marked(vars.label, esc, `${p}-a`)}</div>` : ''}</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:${{ center: 'center', top: 'flex-start', bottom: 'flex-end' }[vars.align]};padding-top:${Math.round(perchRoom)}px}
.${p}-card{box-sizing:border-box;position:relative;width:${cw}px;height:${ch}px;${vars.offset_y ? `margin-top:${Math.round(vars.offset_y * u)}px;` : ''}background:${c.surface};padding:${Math.round(10 * u)}px;border-radius:${Math.round(34 * u)}px;box-shadow:0 ${Math.round(24 * u)}px ${Math.round(60 * u)}px ${hexA('#5A2A10', 0.22)},0 ${Math.round(3 * u)}px ${Math.round(8 * u)}px ${hexA('#5A2A10', 0.1)}}
.${p}-mf{width:100%;height:100%;overflow:hidden;border-radius:${Math.round(26 * u)}px;clip-path:inset(0 round ${Math.round(26 * u)}px);isolation:isolate}
.${p}-media{display:block;width:100%;height:100%;object-fit:cover}
.${p}-lab{position:absolute;left:${Math.round(28 * u)}px;top:${Math.round(28 * u)}px;${voice(look, 'mono')};font-size:${fs}px;line-height:1;padding:${Math.round(fs * 0.38)}px ${Math.round(fs * 0.62)}px;border-radius:${Math.round(fs * 0.4)}px;background:${c.ink};color:${c.bg};white-space:nowrap;opacity:0}
.${p}-a{color:${onAccent(c)};background:${c.accent};padding:0 0.28em;margin:0 -0.04em;border-radius:0.35em}
${pr.css}`,
      js: `${still ? '' : `tl.fromTo("#${p}-card",{opacity:0,scale:0.92,y:${Math.round(40 * u)}},{opacity:1,scale:1,y:0,duration:${m.enter_s},ease:"${m.enter}"},${t0});`}
${vars.label ? `tl.fromTo("#${p}-lab",{opacity:0},{opacity:1,duration:0.08,ease:"${m.enter}"},${vars.label_at});
tl.fromTo("#${p}-lab",{scale:0.6,y:${Math.round(10 * u)}},{scale:1,y:0,duration:${(m.ui_s * 1.6).toFixed(3)},ease:"${tokens.springs.snappy.gsap}"},${vars.label_at});` : ''}
${beats}
${pr.js}`,
    };
  },
};
