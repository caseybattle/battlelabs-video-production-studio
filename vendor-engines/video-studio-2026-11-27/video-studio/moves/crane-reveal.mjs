// Camera: a crane rising to reveal. The shot opens low, so every layer sits high in frame (near layers higher: vertical
// parallax), then settles down into the composed frame while a slightly tight framing eases back to full. Ends on the layout.
// Pull-back idea adapted from the HyperFrames registry component pull-back-reveal.
export default {
  id: 'crane-reveal',
  kind: 'camera',
  params: { rise_pct: 14, scale_from: 1.06 },
  camera({ cam, dur, m, H }) {
    const rise = Math.round((this.params.rise_pct / 100) * H);
    return `tl.fromTo("${cam} [data-depth]",{y:function(i,el){return ${-rise}*parseFloat(el.dataset.depth);}},{y:0,duration:${dur},ease:"${m.camera}"},0);
tl.fromTo("${cam}",{scale:${this.params.scale_from}},{scale:1,duration:${dur},ease:"${m.camera}"},0);`;
  },
};
