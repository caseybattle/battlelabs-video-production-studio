// Transition: a velocity-matched motion cut. The outgoing subject accelerates out of frame sideways (ease-in-power4) and
// reaches full travel on the last frame; the incoming shot's subject enters from the opposite edge at the same speed and
// decelerates into place (ease-out-power4). Layers travel by depth squared, so the near subject moves and the ground
// barely shifts (no exposed edges). Uses xPercent on [data-depth], which no camera move touches.
// Technique adapted from the HyperFrames registry component cut-the-curve (velocity-matched directional hard cut).
export default {
  id: 'match-cut-motion',
  kind: 'transition',
  params: { window_s: 0.4, travel_pct: 95, direction: 'left' },
  tween(ctx, from, to, curve, at) {
    const k = this.params.direction === 'left' ? -1 : 1;
    const v = (t) => `function(i,el){var d=parseFloat(el.dataset.depth);return ${k * t}*d*d;}`;
    return `tl.fromTo("${ctx.cam} [data-depth]",{xPercent:${v(from)}},{xPercent:${v(to)},duration:${this.params.window_s},ease:"${ctx.tokens.curves[curve].gsap}"},${at});`;
  },
  out(ctx) {
    const last = ctx.dur - 1 / ctx.fps;
    return { html: '', css: '', js: this.tween(ctx, 0, this.params.travel_pct, 'ease-in-power4', (last - this.params.window_s).toFixed(4)) };
  },
  in(ctx) {
    return { html: '', css: '', js: this.tween(ctx, -this.params.travel_pct, 0, 'ease-out-power4', 0) };
  },
};
