// Camera: the shot opens mid-whip. The frame arrives from the side at speed under a directional (horizontal-only) motion
// blur and decelerates hard onto the composition, blur falling to zero, then holds. A whip-in is an entrance, so it uses a
// decelerating curve (ease-out-expo) rather than the camera in-out curve: it reads as the second half of a whip pan and
// pairs with a hard cut or a match-cut-motion out of the previous shot. Layers travel by depth squared (near subject the
// full distance, ground a few percent) so no frame edge is ever exposed; the blur covers the whole frame.
// Envelope and blur cap adapted from the HyperFrames registry component whip-pan-cut (SVG feGaussianBlur "x 0").
export default {
  id: 'whip-pan',
  kind: 'camera',
  params: { travel_pct: 55, whip_s: 0.5, blur_px: 40, from: 'right', curve: 'ease-out-expo' },
  camera({ cam, p, W, u, tokens }) {
    const { travel_pct, whip_s, blur_px, from, curve } = this.params;
    const x = Math.round(((from === 'right' ? 1 : -1) * travel_pct * W) / 100);
    const ease = tokens.curves[curve].gsap, b0 = (blur_px * u).toFixed(2);
    return `(function(){
  var c=document.querySelector("${cam}");
  c.insertAdjacentHTML("afterend",'<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="${p}-wf" x="-30%" y="0%" width="160%" height="100%" color-interpolation-filters="sRGB"><feGaussianBlur id="${p}-wb" stdDeviation="${b0} 0"/></filter></svg>');
  var node=document.getElementById("${p}-wb"), b={v:${b0}};
  tl.set("${cam}",{filter:"url(#${p}-wf)"},0);
  tl.fromTo(b,{v:${b0}},{v:0,duration:${whip_s},ease:"${ease}",onUpdate:function(){node.setAttribute("stdDeviation",b.v.toFixed(2)+" 0");}},0);
  tl.set("${cam}",{filter:"none"},${whip_s});
})();
tl.fromTo("${cam} [data-depth]",{x:function(i,el){var d=parseFloat(el.dataset.depth);return ${x}*d*d;}},{x:0,duration:${whip_s},ease:"${ease}"},0);`;
  },
};
