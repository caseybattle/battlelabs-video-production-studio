// Transition: a foreground occluder passes the lens. A slanted panel in the look's darkest colour, with accent edges,
// sweeps in from the right and covers the frame exactly on the last frame (ease-in-quart); the next shot opens fully
// covered and the panel carries on out to the left at the same speed (ease-out-quart). Not a stock wipe: one solid
// object crossing the frame, the way a passer-by or pillar hides a cut.
// Push envelope adapted from the HyperFrames registry component directional-wipe.
import { lum } from '../blocks/_lib/legible.mjs';

export default {
  id: 'occluder-wipe',
  kind: 'transition',
  params: { window_s: 0.5, skew_deg: -12, edge_pct: 1.4 },
  panel({ p, look, W, H }) {
    const c = look.palette;
    const dark = lum(c.bg) < lum(c.ink) ? c.bg : c.ink;
    const edge = Math.round((this.params.edge_pct / 100) * W);
    return {
      html: `<div id="${p}-oc" class="${p}-oc"><div class="${p}-ocs"></div></div>`,
      css: `.${p}-oc{position:absolute;left:${Math.round(-0.3 * W)}px;top:0;width:${Math.round(1.6 * W)}px;height:${H}px;z-index:50}
.${p}-ocs{position:absolute;inset:0;background:${dark};border-left:${edge}px solid ${c.accent};border-right:${edge}px solid ${c.accent};transform:skewX(${this.params.skew_deg}deg)}`,
    };
  },
  out(ctx) {
    const w = this.params.window_s, last = ctx.dur - 1 / ctx.fps;
    return { ...this.panel(ctx), js: `tl.fromTo("#${ctx.p}-oc",{x:${Math.round(1.7 * ctx.W)}},{x:0,duration:${w},ease:"${ctx.tokens.curves['ease-in-quart'].gsap}"},${(last - w).toFixed(4)});` };
  },
  in(ctx) {
    return { ...this.panel(ctx), js: `tl.fromTo("#${ctx.p}-oc",{x:0},{x:${Math.round(-1.7 * ctx.W)},duration:${this.params.window_s},ease:"${ctx.tokens.curves['ease-out-quart'].gsap}"},0);` };
  },
};
