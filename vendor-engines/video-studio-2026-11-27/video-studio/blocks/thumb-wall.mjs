// Thumb wall: a 4 x 2 wall (or, with `tiles: 4`, a 2 x 2 wall of larger tiles that read on a phone) of thumbnails (image or video assets t1..t8) with small dark badges ("space", or "12.4K" with
// a drawn play triangle) assembles tile by tile on a diagonal, then, optionally, one tile (`hero`, 1-8) grows over the
// wall to become the hero while the rest fade back and soften. Tiles always span the box width; their height gives way
// when the box is short. Between beats the pictures push in slowly, a pulse walks the wall and the wall floats.
// Tiles without an asset show a warm placeholder face from the look. `room: top` keeps room above the wall for a
// counter-pill (sized from the pill's real height). Badges snap in once their tile is ~95% opaque (40% into its expo entrance) (a badge fading in with
// its tile read as low contrast to HyperFrames' check). Badge text is the spec's own (view counts are claims: list them in
// the spec's claims). Original code; the grid-then-hero idea was checked against the HyperFrames registry items
// mk-placeholder-grid and parallax-zoom (catalog).
import { voice, hexA, mediaTag, placeholderFace, floor, kenBurns, pulse, drift } from './_lib/reel.mjs';
import { list } from './_lib/legible.mjs';

const T = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((i) => [`t${i}`, { type: 'asset' }]));

export default {
  id: 'thumb-wall',
  camSafe: true,
  vars: {
    ...T,
    views: { type: 'string', default: '', maxLength: 120 },
    badge_icon: { type: 'enum', options: ['play', 'none'], default: 'play' },
    hero: { type: 'number', default: 0 },
    hero_at: { type: 'number', default: 2.3 }, // badges need ~1.8 s readable before the others dim (qa readcheck)
    room: { type: 'enum', options: ['none', 'top'], default: 'none' },
    tiles: { type: 'enum', options: ['8', '4'], default: '8' },
    lift: { type: 'number', default: 1.05 }, // 2026-11-23: scale each tile reaches in the pulse that walks the wall // 4: a 2 x 2 wall of t1..t4 (2026-11-23)
    at: { type: 'number', default: 0.15 },
  },
  render({ p, vars, look, m, tokens, u, W, H, dur, rng, esc }) {
    const c = look.palette, n = +vars.tiles, cols = n === 4 ? 2 : 4, rows = 2, gap = Math.round(12 * u);
    const views = vars.views.trim() ? list('thumb-wall', 'views', vars.views, 8) : [];
    // room for a counter-pill above: its number line (h1 * 1.44 with padding), its tag and the gap between them
    const top = vars.room === 'top' ? Math.round(look.type_scale.h1 * u * 1.44 + 64 * u + 0.02 * H) : 0, availH = H - top - Math.round(8 * u);
    const tw = Math.floor((W - gap * (cols - 1)) / cols), th = Math.min(Math.round(tw * 1.45), Math.floor((availH - gap) / rows));
    const gw = cols * tw + (cols - 1) * gap, gh = rows * th + gap, bs = floor(Math.min(tw, W / 4) * 0.13, u);
    const icon = vars.badge_icon === 'play' ? `<svg viewBox="0 0 10 10" width="${Math.round(bs * 0.7)}" height="${Math.round(bs * 0.7)}"><path d="M2 1 L9 5 L2 9 Z" fill="${c.surface}"/></svg>` : '';
    const tiles = Array.from({ length: n }, (_, k) => {
      const url = vars[`t${k + 1}`], face = url ? mediaTag(url, `${p}-m${k}`, `${p}-media`, dur) : `<div class="${p}-media" style="${placeholderFace(look, rng)}"></div>`;
      const badge = views[k] ? `<span class="${p}-badge">${icon}${esc(views[k])}</span>` : '';
      return `<div id="${p}-t${k}" class="${p}-tile" style="left:${(k % cols) * (tw + gap)}px;top:${Math.floor(k / cols) * (th + gap)}px">${face}${badge}</div>`;
    });
    const h = Math.round(vars.hero) - 1, t0 = vars.at, hasHero = h >= 0 && h < n;
    let heroJs = '';
    if (hasHero) {
      // grow the hero tile to the whole box height (over the counter room too: an extra drawn later rides its top edge),
      // centred on the box; capped by the wall width. Wall-height only left the hero ~40% of the frame wide. The grow is
      // ~3x, so it takes 0.9 s on an in-out curve (expo.out on enter_s jumped ~13 grey levels a frame: pop-hunt P1).
      const s = Math.min(gw / tw, (H * 0.97) / th), cx = (h % cols) * (tw + gap) + tw / 2, cy = Math.floor(h / cols) * (th + gap) + th / 2;
      heroJs = `tl.set("#${p}-t${h}",{zIndex:20},${vars.hero_at});
tl.fromTo("#${p}-t${h}",{x:0,y:0,scale:1},{x:${Math.round(gw / 2 - cx)},y:${Math.round(H / 2 - top - cy)},scale:${s.toFixed(3)},duration:0.9,ease:"${tokens.curves['ease-in-out-cubic'].gsap}",immediateRender:false},${vars.hero_at});
${views.some((v, k) => v && k !== h) ? `tl.fromTo(".${p}-tile:not(#${p}-t${h}) .${p}-badge",{opacity:1},{opacity:0,duration:0.1,ease:"${m.exit}",immediateRender:false},${vars.hero_at});` : ''}
tl.fromTo(".${p}-tile:not(#${p}-t${h})",{opacity:1,filter:"blur(0px)"},{opacity:0.15,filter:"blur(${Math.round(5 * u)}px)",duration:${m.enter_s},ease:"${m.enter}",immediateRender:false},${vars.hero_at});`;
    }
    // diagonal order: column + row
    const order = Array.from({ length: n }, (_, k) => k).sort((a, b) => (a % cols) + Math.floor(a / cols) - ((b % cols) + Math.floor(b / cols)) || a - b);
    const built = t0 + (n - 1) * 0.05 + m.enter_s * 0.8, waveEnd = hasHero ? vars.hero_at - 0.1 : dur - 0.4;
    // a pulse walks the wall on the diagonal once it is built (tiles other than the hero only, so no scale fights)
    const wave = order.map((k, i) => ({ k, at: built + 0.25 + i * 0.09 })).filter((x) => x.at + 0.36 < waveEnd && x.k !== h).map((x) => pulse(`#${p}-t${x.k}`, { at: x.at, m, to: Math.max(1, Math.min(1.3, vars.lift)) })).join('\n');
    return {
      html: `<div id="${p}" class="${p}-wrap" data-depth="0.7"><div id="${p}-grid" class="${p}-grid">${tiles.join('')}</div></div>`,
      css: `.${p}-wrap{position:absolute;inset:0;display:flex;justify-content:center;align-items:flex-start;padding-top:${top}px}
.${p}-grid{position:relative;z-index:0;width:${gw}px;height:${gh}px}
.${p}-tile{position:absolute;width:${tw}px;height:${th}px;border-radius:${Math.round(tw * 0.08)}px;overflow:hidden;background:${c.surface};border:${Math.max(2, Math.round(3 * u))}px solid ${c.surface};box-shadow:0 ${Math.round(10 * u)}px ${Math.round(26 * u)}px ${hexA('#5A2A10', 0.16)}}
.${p}-media{display:block;width:100%;height:100%;object-fit:cover;border-radius:${Math.round(tw * 0.06)}px}
.${p}-badge{opacity:0;position:absolute;left:${Math.round(bs * 0.45)}px;bottom:${Math.round(bs * 0.45)}px;display:flex;align-items:center;gap:${Math.round(bs * 0.25)}px;background:${hexA(c.ink, 0.88)};color:${c.surface};${voice(look, 'body')};font-size:${bs}px;line-height:1;padding:${Math.round(bs * 0.32)}px ${Math.round(bs * 0.5)}px;border-radius:${Math.round(bs * 0.4)}px;white-space:nowrap}`,
      js: `[${order.join(',')}].forEach(function(k,i){tl.fromTo("#${p}-t"+k,{opacity:0,scale:0.7,y:${Math.round(30 * u)},rotation:${'(i%2?2.5:-2.5)'}},{opacity:1,scale:1,y:0,rotation:0,duration:${(m.enter_s * 0.8).toFixed(3)},ease:"${m.enter}"},${t0}+i*0.05);
${views.length ? `var b=document.querySelector("#${p}-t"+k+" .${p}-badge");if(b)tl.fromTo(b,{opacity:0},{opacity:1,duration:0.08,ease:"${m.enter}"},${t0}+i*0.05+${(m.enter_s * 0.8 * 0.4).toFixed(3)});` : ''}});
${heroJs}
${kenBurns(`.${p}-media`, { dur, m })}
${wave}
${drift(`#${p}-grid`, { at: Math.min(built, dur - 0.5), dur, m, amp: -5, period: 1.4 })}`,
    };
  },
};
