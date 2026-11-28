// Camera: a slow, weighty push toward the focal point (no rise) for an emotional beat. Near layers push a little more than
// far ones, so the subject separates from the ground. Eases in and out on the cubic curve (more weight than the sine dolly).
// Scale numbers adapted from the HyperFrames registry component push-in (standard intensity 1.12).
export default {
  id: 'push-in-emotional',
  kind: 'camera',
  params: { scale_to: 1.12, near_extra: 0.05, curve: 'ease-in-out-cubic' },
  camera({ cam, dur, tokens }) {
    const { scale_to, near_extra, curve } = this.params;
    const ease = tokens.curves[curve].gsap;
    return `tl.fromTo("${cam}",{scale:1},{scale:${scale_to},duration:${dur},ease:"${ease}"},0);
tl.fromTo("${cam} [data-depth]",{scale:1},{scale:function(i,el){return 1+${near_extra}*parseFloat(el.dataset.depth);},duration:${dur},ease:"${ease}"},0);`;
  },
};
