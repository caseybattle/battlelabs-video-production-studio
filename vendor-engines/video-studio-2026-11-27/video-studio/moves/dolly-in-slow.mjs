// Camera: one slow push in over the whole shot, with a slight rise. Eases in and out (look's camera curve).
export default {
  id: 'dolly-in-slow',
  kind: 'camera',
  params: { scale_to: 1.08, rise_pct: 1.2 },
  camera({ cam, dur, m, H }) {
    const { scale_to, rise_pct } = this.params;
    return `tl.fromTo("${cam}",{scale:1,y:0},{scale:${scale_to},y:${-Math.round((rise_pct / 100) * H)},duration:${dur},ease:"${m.camera}"},0);`;
  },
};
