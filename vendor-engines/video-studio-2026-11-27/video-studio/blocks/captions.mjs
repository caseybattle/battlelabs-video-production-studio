// Block captions, fed by the compiler (not named in a spec): build.mjs reads audio.vo.words, calls cues() for the
// timing and render(ctx) with ctx.captions = [{ text, t0, t1 }] over the whole film. One group on screen at a time.
// Technique from the HyperFrames caption authoring guide (media-use skill references/captions/authoring.md): break on
// sentence ends and pauses, lower-middle on portrait, absolute full-width container, a hard kill (tl.set) after each exit.
// Timing rule (blueprint section 3): a group appears 0.3-0.5 s before its first spoken word.
// min sits a little over 0.3 s so the measured appearance (the fade-in crosses half opacity ~40 ms in) stays inside the rule
export const LEAD = { min: 0.34, max: 0.5, want: 0.42 };
const MAX_WORDS = 3, MAX_CHARS = 16, PAUSE = 0.3, HOLD = 0.4;

// words: [{ w, start, end }] in film seconds (VO offset already added). Returns [{ text, t0, t1, onset, end, words: [{ w, start }] }].
// A group also ends at a comma, semicolon or colon (a spoken list reads one item per group) and at a shot cut (`cuts`,
// film seconds; build.mjs passes every shot start), so a caption never straddles two cards (2026-11-23).
export function cues(words, length, cuts = []) {
  const groups = [];
  for (const wd of words) {
    const g = groups[groups.length - 1], text = wd.w.trim();
    if (!text) continue;
    const cut = g && cuts.some((c) => c > g.starts[g.starts.length - 1] + 0.1 && c <= wd.start + 0.1);
    const brk = !g || cut || wd.start - g.end >= PAUSE || /[.!?,;:]$/.test(g.words[g.words.length - 1]) || g.words.length >= MAX_WORDS || (g.words.join(' ') + ' ' + text).length > MAX_CHARS;
    if (brk) groups.push({ words: [text], starts: [wd.start], onset: wd.start, end: wd.end });
    else { g.words.push(text); g.starts.push(wd.start); g.end = wd.end; }
  }
  return groups.map((g, i) => {
    const prev = groups[i - 1];
    // lead 0.4 s; shrink toward 0.3 s when the previous group is still being spoken, never below 0.3 s
    let lead = LEAD.want;
    if (prev && prev.end > g.onset - lead) lead = Math.max(LEAD.min, g.onset - prev.end);
    return { text: g.words.join(' '), onset: +g.onset.toFixed(3), end: +g.end.toFixed(3), t0: Math.max(0, +(g.onset - lead).toFixed(3)), words: g.words.map((w, k) => ({ w, start: +g.starts[k].toFixed(3) })) };
  }).map((g, i, a) => ({ ...g, t1: +Math.min(length, a[i + 1] ? Math.min(a[i + 1].t0, g.end + HOLD) : g.end + HOLD).toFixed(3) }));
}

// Caption geometry (one place): pill font size and the band's distance from the frame bottom.
// landscape: 112 px keeps the pill's bottom inside 10% title-safe (was 100: the pill edge sat 8 px outside it)
const wordBox = (look) => look.captions?.style === 'word-box';
const geom = (look, W, H, u) => ({ size: Math.round(look.type_scale.h2 * (wordBox(look) ? 1.05 : 0.85) * u), bottom: Math.round(H > W ? H * 0.36 : 112 * u) });
// Top of the caption band (px from the frame top), room for two lines: build.mjs ends the blocks' safe box above it.
export function bandTop(look, W, H, u) {
  const { size, bottom } = geom(look, W, H, u);
  return Math.floor(H - bottom - 2 * size * 1.1 - 28 * u - 16 * u);
}

export default {
  id: 'captions',
  compilerOnly: true,
  vars: {},
  render(ctx) {
    const { p, look, m, W, H, u, esc, captions = [] } = ctx;
    const f = look.fonts.display, { size, bottom } = geom(look, W, H, u);
    // Portrait: inside the clear band all three platform overlays share (HyperFrames safeAreas: TikTok's lower band is
    // x 120-780 of 1080 and ends at y 1260 of 1920; Shorts ends at y 1248), so the box sits left of centre, above y ~1230.
    // Landscape: centred in the lower band.
    const port = H > W;
    const left = port ? Math.round(W * 0.111) : 0, right = port ? Math.round(W * 0.278) : 0;
    // word-box on a reels or shorts film centres on the frame (12% sides, clear of the right-hand action rail); TikTok's
    // lower band ends at 72% of the width, so with TikTok in the zone set it keeps the left-of-centre box above
    const side = Math.round(W * 0.12);
    if (wordBox(look)) return renderWordBox(ctx, ctx.centre ? { size, bottom, left: side, right: side } : { size, bottom, left, right });
    const html = captions.map((c, i) => `<div id="${p}-g${i}" class="${p}-g"><span class="${p}-pill">${esc(c.text)}</span></div>`).join('\n');
    const css = `.${p}-g{position:absolute;left:${left}px;right:${right}px;bottom:${bottom}px;display:flex;justify-content:center;opacity:0;visibility:hidden}
.${p}-pill{max-width:${W - left - right}px;padding:${Math.round(14 * u)}px ${Math.round(28 * u)}px;border-radius:${Math.round(22 * u)}px;background:${look.palette.ink};color:${look.palette.surface};font-family:"${f.family}";font-weight:${f.weight};font-size:${size}px;line-height:1.1;text-align:center;overflow:visible}`;
    const pop = Math.min(0.12, m.ui_s / 2);
    // one line per cue, so a long film's captions file stays under HyperFrames' 300-line composition lint
    const js = captions.map((c, i) => `tl.set("#${p}-g${i}", { visibility: "visible" }, ${c.t0}); tl.fromTo("#${p}-g${i}", { opacity: 0, y: ${Math.round(18 * u)} }, { opacity: 1, y: 0, duration: ${pop}, ease: "${m.enter}" }, ${c.t0}); tl.set("#${p}-g${i}", { opacity: 0, visibility: "hidden" }, ${c.t1});`).join('\n');
    return { html, css, js };
  },
};

// Word-box style (a look sets captions.style: "word-box"; cream-reel does). Original code. No pill: bold display-face
// words straight on the ground, tight tracking. The whole group fades in early in a dark warm grey (ink mixed 80% into the ground, (still >= 0.5
// so even a short group reads and visibly arrives on time), then each word lands on its own spoken onset: grey -> ink with a small pop.
// Key words sit in an accent rounded box with white text (pale box with accent text until they land); neighbouring key words share one box.
// Key words: audio.vo.keywords (case-insensitive, punctuation ignored); none given -> the group's longest word of 4+ letters.
const bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
function renderWordBox({ p, look, m, tokens, u, esc, captions = [], keywords = [] }, { size, bottom, left, right }) {
  const c = look.palette, f = look.fonts.display, keys = new Set(keywords.flatMap((k) => k.split(/\s+/)).map(bare).filter(Boolean));
  const a = (hex, al) => hex + Math.round(al * 255).toString(16).padStart(2, '0');
  const pop = Math.min(0.12, m.ui_s / 2), land = m.ui_s * 0.9, spring = tokens.springs.snappy.gsap;
  const mix = (x, y, t) => '#' + [1, 3, 5].map((k) => Math.round(parseInt(x.slice(k, k + 2), 16) * t + parseInt(y.slice(k, k + 2), 16) * (1 - t)).toString(16).padStart(2, '0')).join('');
  const pre = mix(c.ink, c.bg, 0.8);
  const html = [], js = [];
  captions.forEach((cap, i) => {
    const words = cap.words || cap.text.split(' ').map((w) => ({ w, start: cap.onset }));
    let isKey = words.map((x) => keys.has(bare(x.w)));
    if (!keys.size) { const best = words.reduce((b, x, k) => (bare(x.w).length > bare(words[b].w).length ? k : b), 0); isKey = words.map((_, k) => k === best && bare(words[best].w).length >= 4); }
    // units: a run of key words is one box, every other word is its own unit
    const units = [];
    words.forEach((x, k) => { const last = units[units.length - 1]; if (isKey[k] && last?.key) last.words.push(x.w); else units.push({ key: isKey[k], words: [x.w], start: x.start }); });
    html.push(`<div id="${p}-g${i}" class="${p}-g">${units.map((un, k) => `<span id="${p}-g${i}u${k}" class="${p}-u${un.key ? ` ${p}-k` : ''}">${esc(un.words.join(' '))}</span>`).join(' ')}</div>`);
    const tw = units.map((un, k) => {
      const sel = `#${p}-g${i}u${k}`, at = Math.max(cap.t0 + pop, un.start - 0.04).toFixed(3);
      // key words (2026-11-23): the box fill and the text colour switch in ONE frame. A colour tween took the text through
      // the box's own colour on the way (accent text -> white while pale box -> accent), so for a frame or two the word
      // nearly vanished into the box (Word Pop 15.73 "fire.", 25.30 "Google Play."). Text stays at full opacity; the
      // landing still reads as motion through the spring scale below.
      const fill = un.key ? `tl.set("${sel}",{color:"${c.surface}",backgroundColor:"${c.accent}"},${at});`
        : `tl.fromTo("${sel}",{color:"${pre}"},{color:"${c.ink}",duration:${land},ease:"${m.enter}"},${at});`;
      return `${fill} tl.fromTo("${sel}",{scale:1.12,y:${Math.round(6 * u)}},{scale:1,y:0,duration:${land},ease:"${spring}",immediateRender:false},${at});`;
    }).join(' ');
    // one line per cue (HyperFrames' 300-line composition lint)
    js.push(`tl.set("#${p}-g${i}", { visibility: "visible" }, ${cap.t0}); tl.fromTo("#${p}-g${i}", { opacity: 0, y: ${Math.round(14 * u)} }, { opacity: 1, y: 0, duration: ${pop}, ease: "${m.enter}" }, ${cap.t0}); ${tw} tl.set("#${p}-g${i}", { opacity: 0, visibility: "hidden" }, ${cap.t1});`);
  });
  const css = `.${p}-g{position:absolute;left:${left}px;right:${right}px;bottom:${bottom}px;display:flex;flex-wrap:wrap;justify-content:center;align-items:baseline;gap:0 ${Math.round(size * 0.24)}px;opacity:0;visibility:hidden}
.${p}-u{display:inline-block;color:${pre};font-family:"${f.family}";font-weight:${f.weight};letter-spacing:${f.tracking || '-0.03em'};font-size:${size}px;line-height:1.15;white-space:nowrap}
.${p}-k{color:${c.accent};background:${a(c.accent, 0.14)};padding:0 ${Math.round(size * 0.2)}px ${Math.round(size * 0.06)}px;border-radius:${Math.round(size * 0.2)}px}`;
  return { html: html.join('\n'), css, js: js.join('\n') };
}
