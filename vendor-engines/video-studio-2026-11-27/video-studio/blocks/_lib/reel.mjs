// Shared by the reel-kit blocks (not a block). Original code.
// Type voices: a look may name fonts.accent / mono / hand beside display and body (looks/cream-reel.json). A look without
// them still works: accent falls back to the display face in italic, mono to JetBrains Mono (bundled), hand to body.
const FALLBACK = { display: 'sans-serif', body: 'sans-serif', accent: 'serif', mono: 'monospace', hand: 'cursive' };
export function voice(look, name) {
  const f = look.fonts, v = f[name] || (name === 'accent' ? { ...f.display, style: 'italic' } : name === 'mono' ? { family: 'JetBrains Mono', weight: 400 } : f.body);
  const fam = `'${v.family}'${v.fallback ? ',' + v.fallback : ''},${FALLBACK[name]}`;
  return `font-family:${fam};font-weight:${v.weight};font-style:${v.style || 'normal'};letter-spacing:${v.tracking || 'normal'}`;
}

export const hexA = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');

// Spec text may not hold < > { } (schema rule against markup). Code lines and tags that need them write the look-alike
// glyphs ‹ › (U+2039/203A) and ⦃ ⦄ (U+2983/2984); unfence turns them back into the real characters before escaping.
export const unfence = (s) => String(s).replace(/‹/g, '<').replace(/›/g, '>').replace(/⦃/g, '{').replace(/⦄/g, '}');

// "*word*" marks accent words: returns [{ text, accent }] runs.
export const runs = (s) => String(s).split(/(\*[^*]+\*)/).filter(Boolean).map((r) => (/^\*.+\*$/.test(r) ? { text: r.slice(1, -1), accent: true } : { text: r, accent: false }));
// HTML for a marked string with escaping; accent runs get class `cls`.
export const marked = (s, esc, cls) => runs(s).map((r) => (r.accent ? `<span class="${cls}">${esc(unfence(r.text))}</span>` : esc(unfence(r.text)))).join('');

// An asset var arrives as a URL; a video gets the timed clip markup build.mjs uses for plates (muted, playsinline,
// data-start/duration). Keep a clip at least as long as its shot: block media skip the plate loop handling.
const VIDEO = /\.(mp4|webm|mov|m4v)$/i;
export function mediaTag(url, id, cls, dur) {
  return VIDEO.test(url)
    ? `<video id="${id}" class="clip ${cls}" data-start="0" data-duration="${dur}" src="${url}" muted playsinline></video>`
    : `<img id="${id}" class="${cls}" src="${url}" alt="" />`;
}

// A media-less placeholder face drawn from the look (never a flat fill): warm gradient, two soft glows, a few bars.
export const placeholderFace = (look, rng) => {
  const c = look.palette, b = look.backdrop.blobs;
  const a = Math.round(rng() * 360), x = Math.round(20 + rng() * 60), y = Math.round(20 + rng() * 60);
  return `background:radial-gradient(circle at ${x}% ${y}%, ${hexA(b[0], 0.9)} 0%, transparent 55%),radial-gradient(circle at ${100 - x}% ${100 - y}%, ${hexA(c.accent, 0.35)} 0%, transparent 50%),linear-gradient(${a}deg, ${b[1]}, ${c.surface})`;
};

// Type floor: HyperFrames' craft check wants reading text >= 28 px at a 1080 short side (2.6%). Every kit size goes through it.
export const floor = (px, u) => Math.max(Math.round(28 * u), Math.round(px));

// Padding for a corner/edge placement. Kit blocks set camSafe, so build.mjs already keeps their box inside the safe
// zone through the camera move; this is air off the box edge. 2.5% (~24 px): at 1% a top-corner hand note left the
// Reels zone during blur-zoom, whose z push magnifies the camera's drift offset.
export const cornerPad = () => '2.5%';

// Box position inside the safe box: [justify-content, align-items] for flex.
export const corner = (pos) => ({
  'top-left': ['flex-start', 'flex-start'], 'top-right': ['flex-end', 'flex-start'], 'top': ['center', 'flex-start'],
  'center': ['center', 'center'], 'bottom-left': ['flex-start', 'flex-end'], 'bottom-right': ['flex-end', 'flex-end'], 'bottom': ['center', 'flex-end'],
})[pos];
export const CORNERS = ['top-left', 'top', 'top-right', 'center', 'bottom-left', 'bottom', 'bottom-right'];

// ---- motion between the beats (no hold where only the camera moves) ----
// A slow yoyo drift on one property from `at` to the shot end, starting from the settled value so nothing jumps.
// Period ~1.3 s; finite repeats so the timeline stays seekable.
export function drift(sel, { at, dur, m, prop = 'y', amp = 6, period = 1.3 }) {
  const span = dur - at - 0.05;
  if (span < 0.4) return '';
  const n = Math.max(0, Math.floor(span / period) - 1), d = (span / (n + 1)).toFixed(3);
  return `tl.fromTo(${JSON.stringify(sel)},{${prop}:0},{${prop}:${amp},duration:${d},ease:"${m.camera}",repeat:${n},yoyo:true,immediateRender:false},${at.toFixed(3)});`;
}
// Slow push on a picture inside its frame for the whole shot (the frame clips it): stills never sit dead. The push is
// ~2.5% a second (max 8%): a fixed 1.08 over a 0.9 s shot read as the card itself growing ~10%.
// Picture frames clip with clip-path inset(0 round r) + isolation as well as overflow:hidden: in the render a pushed-in
// <video> escaped overflow:hidden + border-radius (square corners, spilling over the white frame to ~4% from the edge).
// Kit cards that set a px width with padding use box-sizing:border-box, so the width is the card's real outer width
// (content-box ran a width-1 media card ~20 px past its box, to ~4% from the frame edge).
export const kenBurns = (sel, { dur, m, to = Math.min(1.08, 1 + 0.025 * dur) }) => `tl.fromTo(${JSON.stringify(sel)},{scale:1},{scale:${to},duration:${dur.toFixed(3)},ease:"${m.camera}"},0);`;
// One soft pulse (up and back) at `at`.
export const pulse = (sel, { at, m, prop = 'scale', from = 1, to = 1.06, d = 0.36 }) =>
  `tl.fromTo(${JSON.stringify(sel)},{${prop}:${from}},{${prop}:${to},duration:${(d / 2).toFixed(3)},ease:"${m.camera}",repeat:1,yoyo:true,immediateRender:false},${at.toFixed(3)});`;

// ---- perch: a mascot sitting on a card's corner (inside the card's own DOM, so it moves with it) ----
// Blocks with a card spread PERCH into their vars and call perch() with the card's prefix; the card needs position:relative.
export const PERCH = {
  perch: { type: 'asset' },
  perch_size: { type: 'number', default: 160 },
  perch_corner: { type: 'enum', options: ['top-right', 'top-left'], default: 'top-right' },
  perch_at: { type: 'number', default: 0.5 },
  perch_hop: { type: 'number', default: -1 },
};
export function perch(p, { vars, m, tokens, u, dur }) {
  if (!vars.perch) return { html: '', css: '', js: '' };
  const s = Math.round(vars.perch_size * u), side = vars.perch_corner === 'top-left' ? 'left' : 'right';
  const t0 = vars.perch_at, up = tokens.curves['ease-out-quart'].gsap, dn = tokens.curves['ease-in-quart'].gsap;
  const hop = vars.perch_hop >= 0 ? `tl.fromTo("#${p}-perch",{y:0},{y:${-Math.round(s * 0.35)},duration:0.2,ease:"${up}",immediateRender:false},${vars.perch_hop});
tl.fromTo("#${p}-perch",{y:${-Math.round(s * 0.35)}},{y:0,duration:0.2,ease:"${dn}",immediateRender:false},${(vars.perch_hop + 0.2).toFixed(3)});` : '';
  const bobFrom = t0 + 0.6, bobTo = vars.perch_hop >= 0 && vars.perch_hop > bobFrom ? vars.perch_hop - 0.05 : dur;
  return {
    html: mediaTag(vars.perch, `${p}-perch`, `${p}-perch`, dur),
    css: `.${p}-perch{position:absolute;${side}:${Math.round(s * 0.1)}px;top:${-Math.round(s * 0.78)}px;width:${s}px;height:auto;z-index:5;transform-origin:50% 100%;pointer-events:none;filter:drop-shadow(0 ${Math.round(6 * u)}px ${Math.round(8 * u)}px rgba(60,30,10,0.22))}`,
    js: `tl.fromTo("#${p}-perch",{opacity:0,scale:0.4,y:${Math.round(s * 0.3)}},{opacity:1,scale:1,y:0,duration:${(m.ui_s * 1.8).toFixed(3)},ease:"${tokens.springs.bouncy.gsap}"},${t0});
${drift(`#${p}-perch`, { at: bobFrom, dur: bobTo, m, prop: 'rotation', amp: vars.perch_corner === 'top-left' ? -4 : 4, period: 0.9 })}
${hop}`,
  };
}
