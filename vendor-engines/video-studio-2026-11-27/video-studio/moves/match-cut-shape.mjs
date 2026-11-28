// Transition: an accent circle accelerates open over the outgoing shot (ease-in-power4), lands at full size on its last
// frame; the incoming shot opens on the identical circle and it decelerates away (ease-out-power4). No crossfade.
// Envelope adapted from the HyperFrames registry component match-cut.
export default {
  id: 'match-cut-shape',
  kind: 'transition',
  params: { window_s: 0.45, diameter_pct: 72 },
  shape({ p, look, W, H }) {
    const d = Math.round((this.params.diameter_pct / 100) * Math.min(W, H));
    return {
      html: `<div id="${p}-mc" class="${p}-mc"></div>`,
      css: `.${p}-mc{position:absolute;left:${Math.round((W - d) / 2)}px;top:${Math.round((H - d) / 2)}px;width:${d}px;height:${d}px;border-radius:50%;background:${look.palette.accent};z-index:50}`,
    };
  },
  out(ctx) {
    const w = this.params.window_s, last = ctx.dur - 1 / ctx.fps; // land on the last rendered frame
    return { ...this.shape(ctx), js: `tl.fromTo("#${ctx.p}-mc",{scale:0},{scale:1,duration:${w},ease:"${ctx.tokens.curves['ease-in-power4'].gsap}"},${(last - w).toFixed(4)});` };
  },
  in(ctx) {
    return { ...this.shape(ctx), js: `tl.fromTo("#${ctx.p}-mc",{scale:1},{scale:0,duration:${this.params.window_s},ease:"${ctx.tokens.curves['ease-out-power4'].gsap}"},0);` };
  },
};
