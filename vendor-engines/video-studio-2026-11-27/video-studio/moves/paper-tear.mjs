// Transition: paper tear (reel-effects-71 pack 1 #20, adapted for a cut). Two halves of a sheet of paper (the look's
// ink colour with a speckled grain) slide in from both sides and meet on a ragged vertical tear exactly on the outgoing
// shot's last frame; the next shot opens covered, and the halves rip apart, rotating outward, to reveal it.
// The tear edge is seeded inside the move, so out and in share the same jagged line.
// Technique adapted from the HyperFrames registry component torn-paper-rip.
const GRAIN = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.75' numOctaves='3' seed='9'/><feColorMatrix values='0 0 0 0 0.35  0 0 0 0 0.3  0 0 0 0 0.25  0 0 0 -1.6 1.15'/></filter><rect width='240' height='240' filter='url(%23n)'/></svg>")`;

const edge = () => {
  let s = 424242; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pts = [];
  for (let i = 0; i <= 28; i++) pts.push([50 + (r() - 0.5) * 5 + Math.sin(i * 0.9) * 1.2, (i / 28) * 100]);
  return pts;
};

export default {
  id: 'paper-tear',
  kind: 'transition',
  params: { window_s: 0.32, in_s: 0.5, rot_deg: 9 },
  sheet({ p, look }) {
    const e = edge(), f = (v) => v.toFixed(2);
    // each half is wider than half the frame so it overlaps the tear; the halves translate, the clip stays fixed
    const left = `polygon(0% 0%, ${e.map(([x, y]) => `${f(x)}% ${f(y)}%`).join(', ')}, 0% 100%)`;
    const right = `polygon(100% 0%, ${e.map(([x, y]) => `${f(x)}% ${f(y)}%`).join(', ')}, 100% 100%)`;
    const paper = `background:${look.palette.ink};background-image:${GRAIN}`;
    return {
      html: `<div id="${p}-pt" class="${p}-pt"><div id="${p}-pl" class="${p}-ph ${p}-pl"></div><div id="${p}-pr" class="${p}-ph ${p}-pr"></div></div>`,
      css: `.${p}-pt{position:absolute;inset:0;z-index:50;pointer-events:none;filter:drop-shadow(0 0 18px rgba(0,0,0,0.55))}
.${p}-ph{position:absolute;inset:-4%;${paper}}
.${p}-pl{clip-path:${left};transform-origin:0% 50%}
.${p}-pr{clip-path:${right};transform-origin:100% 50%}`,
    };
  },
  out(ctx) {
    const w = this.params.window_s, last = ctx.dur - 1 / ctx.fps, at = (last - w).toFixed(4), e = ctx.tokens.curves['ease-in-quart'].gsap;
    return { ...this.sheet(ctx), js: `tl.fromTo("#${ctx.p}-pl",{xPercent:-62},{xPercent:0,duration:${w},ease:"${e}"},${at});
tl.fromTo("#${ctx.p}-pr",{xPercent:62},{xPercent:0,duration:${w},ease:"${e}"},${at});` };
  },
  in(ctx) {
    const { in_s: w, rot_deg: r } = this.params, e = ctx.tokens.curves['ease-out-quart'].gsap, hold = (2 / ctx.fps).toFixed(4);
    return { ...this.sheet(ctx), js: `tl.fromTo("#${ctx.p}-pl",{xPercent:0,rotation:0},{xPercent:-70,rotation:${-r},duration:${w},ease:"${e}"},${hold});
tl.fromTo("#${ctx.p}-pr",{xPercent:0,rotation:0},{xPercent:70,rotation:${r},duration:${w},ease:"${e}"},${hold});` };
  },
};
