// Camera: a held frame that stays barely alive. Sub-1% scale breathing, a few pixels of lateral drift and a fraction of a
// degree of roll over the whole shot, eased in and out, so a static composition never looks frozen. For reading holds.
// Amplitudes adapted from the HyperFrames registry component drift-hold ("whisper" level).
export default {
  id: 'drift-hold',
  kind: 'camera',
  params: { scale_to: 1.012, drift_pct: 0.6, roll_deg: 0.2 },
  camera({ cam, dur, m, W }) {
    const { scale_to, drift_pct, roll_deg } = this.params;
    const dx = Math.round((drift_pct / 100) * W);
    return `tl.fromTo("${cam}",{scale:1,x:${dx},rotation:${-roll_deg / 2}},{scale:${scale_to},x:${-dx},rotation:${roll_deg / 2},duration:${dur},ease:"${m.camera}"},0);`;
  },
};
