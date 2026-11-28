// Camera: a focus pull from the far plane (plate, backdrop) to the near plane (the block's text). Each [data-depth] layer
// is blurred by its distance from the travelling focal plane; the frame breathes slightly as focus racks, like a real lens.
// The rack runs from start_pct to end_pct of the shot so the subject is sharp for the second half.
// Technique adapted from the HyperFrames registry component focus-rack (blur + scale changing together, sine in-out).
export default {
  id: 'rack-focus',
  kind: 'camera',
  params: { blur_px: 14, from_focus: 0.15, to_focus: 1, start_pct: 8, end_pct: 60, breathe: 1.02 },
  camera({ cam, dur, m, u }) {
    const { blur_px, from_focus, to_focus, start_pct, end_pct, breathe } = this.params;
    const max = blur_px * u;
    const b = (f) => `function(i,el){return "blur("+Math.min(${max},${(max * 1.6).toFixed(2)}*Math.abs(parseFloat(el.dataset.depth)-${f})).toFixed(2)+"px)";}`;
    const t0 = (dur * start_pct) / 100, t1 = (dur * end_pct) / 100;
    return `tl.fromTo("${cam} [data-depth]",{filter:${b(from_focus)}},{filter:${b(to_focus)},duration:${(t1 - t0).toFixed(4)},ease:"${m.camera}"},${t0.toFixed(4)});
tl.fromTo("${cam}",{scale:1},{scale:${breathe},duration:${dur},ease:"${m.camera}"},0);`;
  },
};
