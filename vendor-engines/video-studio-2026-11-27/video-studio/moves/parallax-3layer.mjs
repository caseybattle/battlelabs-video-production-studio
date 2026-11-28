// Camera: lateral truck where every [data-depth] layer slides by its depth (0 far .. 1 near), plus a small push. Eases in and out.
// The backdrop gives depths 0.1 / 0.35 / 0.55 / 0.75; blocks tag their wrapper (text ~0.8-1).
export default {
  id: 'parallax-3layer',
  kind: 'camera',
  params: { travel_pct: 7, scale_to: 1.03 },
  camera({ cam, dur, m, W }) {
    const half = ((this.params.travel_pct / 100) * W) / 2;
    return `tl.fromTo("${cam} [data-depth]",{x:function(i,el){return ${half}*parseFloat(el.dataset.depth);}},{x:function(i,el){return ${-half}*parseFloat(el.dataset.depth);},duration:${dur},ease:"${m.camera}"},0);
tl.fromTo("${cam}",{scale:1},{scale:${this.params.scale_to},duration:${dur},ease:"${m.camera}"},0);`;
  },
};
