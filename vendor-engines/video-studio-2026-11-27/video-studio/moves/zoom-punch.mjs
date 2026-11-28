// Transition: a zoom-through punch. The outgoing camera rushes forward (z toward the lens, under a growing blur) and a
// neon flash peaks on its last frame; the next shot opens on the same flash, already pushed in and blurred, and snaps
// back into focus as the camera settles. Moves only z and filter on the camera wrapper, which no camera move touches,
// so it stacks on any camera. Envelope from the HyperFrames registry items zoom-through-transition / cinematic-zoom.
export default {
  id: 'zoom-punch',
  kind: 'transition',
  params: { window_s: 0.32, in_s: 0.42, z: 420, blur_px: 18, flash: 0.75 },
  flash({ p, look }) {
    return {
      html: `<div id="${p}-zf" class="${p}-zf"></div>`,
      css: `.${p}-zf{position:absolute;inset:0;z-index:50;pointer-events:none;mix-blend-mode:screen;opacity:0;background:radial-gradient(circle at 50% 50%, #FFFFFF 0%, ${look.palette.accent} 38%, ${look.palette.bg} 100%)}`,
    };
  },
  out(ctx) {
    const { window_s: w, z, blur_px: b, flash } = this.params, last = ctx.dur - 1 / ctx.fps, at = (last - w).toFixed(4);
    const e = ctx.tokens.curves['ease-in-expo'].gsap;
    return { ...this.flash(ctx), js: `tl.fromTo("${ctx.cam}",{z:0,transformPerspective:${Math.round(ctx.W)},filter:"blur(0px)"},{z:${z},transformPerspective:${Math.round(ctx.W)},filter:"blur(${Math.round(b * ctx.u)}px)",duration:${w},ease:"${e}",immediateRender:false},${at});
tl.fromTo("#${ctx.p}-zf",{opacity:0},{opacity:${flash},duration:${w},ease:"${e}"},${at});` };
  },
  in(ctx) {
    const { in_s: w, z, blur_px: b, flash } = this.params;
    const e = ctx.tokens.curves['ease-out-expo'].gsap;
    return { ...this.flash(ctx), js: `tl.fromTo("${ctx.cam}",{z:${Math.round(z * 0.7)},transformPerspective:${Math.round(ctx.W)},filter:"blur(${Math.round(b * ctx.u)}px)"},{z:0,transformPerspective:${Math.round(ctx.W)},filter:"blur(0px)",duration:${w},ease:"${e}"},0);
tl.fromTo("#${ctx.p}-zf",{opacity:${flash}},{opacity:0,duration:${w},ease:"${e}"},0);` };
  },
};
