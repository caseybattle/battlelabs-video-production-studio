// Transition: impact frame (reel-effects-71 pack 1 #17, adapted for a cut). Radial speed lines and a white-hot flash
// slam in over the outgoing shot's last frames; the next shot opens inside the same flash, holds the lines for three
// frames, then they burn off while the camera shakes for three frames. The shake moves xPercent / rotation on the shake
// wrapper around the camera (ctx.shake), so it stacks on any camera move, roll included. Lines are seeded, so out and in match.
const lines = (W, H) => {
  let s = 1234567; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const cx = 50, cy = 28.125, out = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2 + r() * 0.05, w = 0.25 + r() * 0.9, r0 = 14 + r() * 10;
    const x0 = cx + Math.cos(a) * r0, y0 = cy + Math.sin(a) * r0 * 0.75, x1 = cx + Math.cos(a) * 90, y1 = cy + Math.sin(a) * 70;
    const n = (v) => v.toFixed(2);
    const px = -Math.sin(a) * w, py = Math.cos(a) * w;
    out.push(`<polygon points="${n(x0)},${n(y0)} ${n(x1 + px)},${n(y1 + py)} ${n(x1 - px)},${n(y1 - py)}"/>`);
  }
  return out.join('');
};

export default {
  id: 'impact-frame',
  kind: 'transition',
  params: { window_s: 0.14, hold_frames: 3, fade_s: 0.28, shake_pct: 1.4, flash: 0.85 },
  layer({ p, look, W, H }) {
    return {
      html: `<div id="${p}-if" class="${p}-if"><div id="${p}-fl" class="${p}-fl"></div><svg id="${p}-sl" class="${p}-sl" viewBox="0 0 100 56.25" preserveAspectRatio="xMidYMid slice"><g fill="${look.palette.bg}">${lines(W, H)}</g></svg></div>`,
      css: `.${p}-if{position:absolute;inset:0;z-index:50;pointer-events:none}
.${p}-fl{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%, #FFFFFF 0%, #FFFFFF 30%, ${look.palette.accent} 100%);opacity:0}
.${p}-sl{position:absolute;inset:0;width:100%;height:100%;opacity:0}`,
    };
  },
  out(ctx) {
    const { window_s: w, flash } = this.params, last = ctx.dur - 1 / ctx.fps, at = (last - w).toFixed(4);
    const e = ctx.tokens.curves['ease-in-expo'].gsap;
    return { ...this.layer(ctx), js: `tl.fromTo("#${ctx.p}-fl",{opacity:0},{opacity:${flash},duration:${w},ease:"${e}"},${at});
tl.fromTo("#${ctx.p}-sl",{opacity:0,scale:1.25},{opacity:1,scale:1,duration:${w},ease:"${e}"},${at});` };
  },
  in(ctx) {
    const { hold_frames: hf, fade_s: f, shake_pct: s, flash } = this.params;
    const hold = hf / ctx.fps, fr = 1 / ctx.fps, e = ctx.tokens.curves['ease-out-expo'].gsap, q = ctx.tokens.curves['ease-out-quart'].gsap;
    const pts = [[0, 0], [s, -0.6], [-s * 0.7, 0.45], [s * 0.35, -0.2]];
    const shakes = pts.slice(1).map(([x, r], i) => `tl.fromTo("${ctx.shake || ctx.cam}",{xPercent:${pts[i][0].toFixed(3)},rotation:${pts[i][1]}},{xPercent:${x.toFixed(3)},rotation:${r},duration:${fr.toFixed(4)},ease:"${q}",immediateRender:false},${(hold + i * fr).toFixed(4)});`).join('\n');
    return { ...this.layer(ctx), js: `tl.fromTo("#${ctx.p}-fl",{opacity:${flash}},{opacity:0,duration:${f},ease:"${e}"},${(hold * 0.5).toFixed(4)});
tl.fromTo("#${ctx.p}-sl",{opacity:1,scale:1},{opacity:0,scale:1.12,duration:${f},ease:"${e}"},${hold.toFixed(4)});
${shakes}
tl.fromTo("${ctx.shake || ctx.cam}",{xPercent:${(s * 0.35).toFixed(3)},rotation:-0.2},{xPercent:0,rotation:0,duration:${(fr * 2).toFixed(4)},ease:"${q}",immediateRender:false},${(hold + 3 * fr).toFixed(4)});` };
  },
};
