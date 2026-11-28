// Transition: a warm light leak blooms over the outgoing shot and peaks on its last frame, so the cut happens inside the
// flare; the next shot opens at the same peak and the leak burns off while drifting on. Colours come from the look (accent
// plus a white-hot core), blended with screen so it brightens and never greys the frame. For memory beats and time jumps.
// Layout and envelope adapted from the HyperFrames registry block organic-light-leak-overlay (soft blobs, sine drift).
export default {
  id: 'light-leak',
  kind: 'transition',
  params: { window_s: 0.6, peak: 0.6, drift_pct: 12 },
  leak({ p, look, W, H }) {
    const a = look.palette.accent, s = Math.max(W, H);
    const blob = (x, y, d, col, stop) => `<div class="${p}-lb" style="left:${Math.round(x * W - (d * s) / 2)}px;top:${Math.round(y * H - (d * s) / 2)}px;width:${Math.round(d * s)}px;height:${Math.round(d * s)}px;background:radial-gradient(circle, ${col} 0%, ${col}00 ${stop}%)"></div>`;
    return {
      html: `<div id="${p}-ll" class="${p}-ll">${blob(0.15, 0.3, 1.1, a, 62)}${blob(0.75, 0.65, 1.0, a, 58)}${blob(0.45, 0.45, 0.5, '#FFF6E6', 60)}</div>`,
      css: `.${p}-ll{position:absolute;inset:0;z-index:50;mix-blend-mode:screen;pointer-events:none}
.${p}-lb{position:absolute;border-radius:50%}`,
    };
  },
  js(ctx, op0, op1, x0, x1, curve, at) {
    const w = this.params.window_s;
    const ease = ctx.tokens.curves[curve].gsap, drift = ctx.tokens.curves['ease-in-out-sine'].gsap;
    return `tl.fromTo("#${ctx.p}-ll",{opacity:${op0}},{opacity:${op1},duration:${w},ease:"${ease}"},${at});
tl.fromTo(".${ctx.p}-lb",{xPercent:function(i){return ${x0}*(i%2?-1:1);}},{xPercent:function(i){return ${x1}*(i%2?-1:1);},duration:${w},ease:"${drift}"},${at});`;
  },
  out(ctx) {
    const { window_s: w, peak, drift_pct: d } = this.params, last = ctx.dur - 1 / ctx.fps;
    return { ...this.leak(ctx), js: this.js(ctx, 0, peak, -d, 0, 'ease-in-quart', (last - w).toFixed(4)) };
  },
  in(ctx) {
    const { peak, drift_pct: d } = this.params;
    return { ...this.leak(ctx), js: this.js(ctx, peak, 0, 0, d, 'ease-out-quart', 0) };
  },
};
