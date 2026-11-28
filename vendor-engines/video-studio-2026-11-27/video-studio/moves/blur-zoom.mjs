// Transition: zoom-through with blur, no flash. The camera flies forward through the cut: on the outgoing shot the stage
// (ground, glows, dot grid, plates) rushes past the lens (z toward the viewer) under a growing blur and a thin wash of the
// ground colour; the next shot's stage opens already pushed in and blurred and settles back into focus.
// The blocks ride the same blur but not the push: their safe box scales by the inverse of the camera's perspective scale
// about the frame centre, so they hold their exact size instead of growing past the safe zone, and dip only to `fade`
// (0.65) opacity. The incoming shot's blocks start `lead_s` into their entrance (build.mjs runs them on a lead
// sub-timeline, as on the first shot), so the hero is already there on the cut: a zoom-through, never an empty frame.
// Touches z and filter on the camera wrapper (no camera move uses them) and scale/opacity on the safe box, so it stacks on any
// camera; immediateRender:false on the out tweens keeps a middle shot's incoming tweens from being overwritten.
// Original code; envelope checked against the HyperFrames registry items zoom-through-transition and cinematic-zoom.
export default {
  id: 'blur-zoom',
  kind: 'transition',
  lead_s: 0.45,
  params: { window_s: 0.3, in_s: 0.45, z_out: 300, z_in: 260, blur_px: 14, wash: 0.25, fade: 0.65 },
  wash({ p, look }) {
    return { html: `<div id="${p}-bw" class="${p}-bw"></div>`, css: `.${p}-bw{position:absolute;inset:0;z-index:50;pointer-events:none;opacity:0;background:radial-gradient(circle at 50% 45%, ${look.palette.bg}00 0%, ${look.palette.bg} 85%)}` };
  },
  // the blocks' counter-move: scale (P-z)/P about the frame centre cancels the camera's perspective scale P/(P-z) on
  // every frame (both are linear in the eased progress); a z counter-move only cancelled at the ends and dipped to ~97%
  // mid-way, which read as a scale jump on a big card just before the cut
  blocks(ctx, z0, z1, o0, o1, dur, ease, at, first) {
    const P = Math.round(ctx.W), k = (z) => +((P - z) / P).toFixed(4), sb = ctx.sb;
    const org = sb ? `${Math.round(ctx.W / 2 - sb.x)}px ${Math.round(ctx.H / 2 - sb.y)}px` : '50% 50%';
    return `(function(){var sb=document.getElementById("${ctx.shot.id}-safe");if(!sb)return;sb.style.transformOrigin="${org}";
tl.fromTo(sb,{scale:${k(z0)},opacity:${o0}},{scale:${k(z1)},opacity:${o1},duration:${dur},ease:"${ease}"${first ? '' : ',immediateRender:false'}},${at});})();`;
  },
  out(ctx) {
    const { window_s: w, z_out, blur_px, wash, fade } = this.params, at = (ctx.dur - 1 / ctx.fps - w).toFixed(4), P = Math.round(ctx.W);
    // sine.in, not expo.in: expo put ~half the push into the last frame, so a big card jumped 2 frames before the cut
    const e = ctx.tokens.curves['ease-in-sine'].gsap;
    return { ...this.wash(ctx), js: `tl.fromTo("${ctx.cam}",{z:0,transformPerspective:${P},filter:"blur(0px)"},{z:${z_out},transformPerspective:${P},filter:"blur(${Math.round(blur_px * ctx.u)}px)",duration:${w},ease:"${e}",immediateRender:false},${at});
tl.fromTo("#${ctx.p}-bw",{opacity:0},{opacity:${wash},duration:${w},ease:"${e}"},${at});
${this.blocks(ctx, 0, z_out, 1, fade, w, e, at, false)}` };
  },
  in(ctx) {
    const { in_s: w, z_in, blur_px, wash, fade } = this.params, P = Math.round(ctx.W);
    const e = ctx.tokens.curves['ease-out-expo'].gsap;
    return { ...this.wash(ctx), js: `tl.fromTo("${ctx.cam}",{z:${z_in},transformPerspective:${P},filter:"blur(${Math.round(blur_px * ctx.u)}px)"},{z:0,transformPerspective:${P},filter:"blur(0px)",duration:${w},ease:"${e}"},0);
tl.fromTo("#${ctx.p}-bw",{opacity:${wash}},{opacity:0,duration:${w},ease:"${e}"},0);
${this.blocks(ctx, z_in, 0, fade, 1, w, e, 0, true)}` };
  },
};
