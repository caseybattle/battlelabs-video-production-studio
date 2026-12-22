/* ================= lettering with a surface =================
   Letters are drawn to a mask, inflated into a height field, then lit as a material: metal, glass, rubber, ice, rock.
   Each letter moves on its own. Props: see SCHEMA.lettering. */
const LETTER_STYLES = {
  chrome:  { font: 'Unbounded', weight: '900', upper: true, extrude: 16, side: '#1a2230', a: '#ffffff', b: '#7fa6d8', anim: 'spin' },
  gold:    { font: 'Cinzel Decorative', weight: '900', upper: false, extrude: 12, side: '#3a1c04', a: '#ffd98a', b: '#a8630f', anim: 'rise' },
  glass:   { font: 'Unbounded', weight: '900', upper: false, extrude: 0, side: '#000000', a: '#ffffff', b: '#9fd4ff', anim: 'wave' },
  balloon: { font: 'Titan One', weight: '400', upper: true, extrude: 0, side: '#000000', a: '#ff4d8d', b: '#ff9a3d', anim: 'bounce' },
  ice:     { font: 'Bungee', weight: '400', upper: true, extrude: 10, side: '#0b3a66', a: '#e9faff', b: '#4bb4ff', anim: 'drop' },
  lava:    { font: 'Bungee', weight: '400', upper: true, extrude: 14, side: '#1a0502', a: '#ff7a1a', b: '#ffdc5a', anim: 'slam' },
  neon:    { font: 'Pacifico', weight: '400', upper: false, extrude: 0, side: '#000000', a: '#ff2f92', b: '#35e0ff', anim: 'flicker' },
  holo:    { font: 'Shrikhand', weight: '400', upper: false, extrude: 8, side: '#2a1a55', a: '#c9b8ff', b: '#8cf5e6', anim: 'spin' },
  slime:   { font: 'Rubik Wet Paint', weight: '400', upper: true, extrude: 0, side: '#000000', a: '#9dff3c', b: '#149c3e', anim: 'bounce' },
  brush:   { font: 'Permanent Marker', weight: '400', upper: true, extrude: 0, side: '#000000', a: '#ffffff', b: '#ff4326', anim: 'wipe' },
  candy:   { font: 'Lobster', weight: '400', upper: false, extrude: 14, side: '#7a1030', a: '#ff3355', b: '#fff4ee', anim: 'bounce' },
  comic:   { font: 'Bangers', weight: '400', upper: true, extrude: 18, side: '#17110d', a: '#ffd61f', b: '#ff3b1f', anim: 'slam' },
};
const LETTER_KINDS = Object.keys(LETTER_STYLES), LETTER_ANIMS = ['none', 'slam', 'drop', 'rise', 'spin', 'bounce', 'wave', 'wipe', 'flicker', 'stretch', 'type'];
const lerp = (a, b, k) => a + (b - a) * k;
const letC = mkCanvas(), letTex = new THREE.CanvasTexture(letC), bgLetTex = new THREE.CanvasTexture(mkCanvas());
for (const x of [letTex, bgLetTex]) { x.colorSpace = THREE.NoColorSpace; x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; }
let letRT = null;
const letterMat = new THREE.ShaderMaterial({
  uniforms: { tM: { value: null }, tS: { value: null }, tL: { value: null }, tG: { value: null }, tB: { value: null }, res: { value: new THREE.Vector2() }, kind: { value: 0 }, T: { value: 0 }, px: { value: 1 }, ext: { value: 0 }, extDir: { value: new THREE.Vector2(0.45, -1) }, side: { value: new THREE.Vector3() }, A: { value: new THREE.Vector3() }, B: { value: new THREE.Vector3() }, sweep: { value: -1 }, lines: { value: 1 }, power: { value: 1 }, box: { value: new THREE.Vector4() } },
  vertexShader: VERT, toneMapped: false, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D tM,tS,tL,tG,tB; uniform vec2 res,extDir; uniform float kind,T,px,ext,sweep,power,lines; uniform vec3 side,A,B; uniform vec4 box;
  float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
  float cell(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=vec2(h2(i+g),h2(i+g+17.)); float d=length(g+o-f); if(d<a){b=a;a=d;}else if(d<b)b=d; } return b-a; }
  float H(vec2 u){ float s=texture2D(tS,u).r,l=texture2D(tL,u).r; float q=clamp(l*1.25-.12,0.,1.); return sqrt(clamp(s*1.9-.9,0.,1.))*.45+sqrt(q)*.95; }
  vec3 env(vec3 r){ float y=r.y; vec3 c=mix(vec3(.86,.93,1.),vec3(.20,.36,.62),smoothstep(.0,.95,y)); c=mix(c,vec3(.035,.045,.07),smoothstep(.03,-.05,y)); c=mix(c,vec3(.72,.66,.66),smoothstep(-.06,-.60,y)); c+=vec3(1.)*smoothstep(.03,.0,abs(y-.03))*.9; c+=vec3(1.4)*smoothstep(.72,.80,sin(r.x*4.6+T*1.1))*smoothstep(.1,.5,y); return c; }
  void main(){
    vec2 u=vUv,e=vec2(1.6*px)/res; float m=texture2D(tM,u).r, w=texture2D(tG,u).r; if(w<.004&&m<.01){ gl_FragColor=vec4(0.); return; } vec2 q=(u-box.xy)/box.zw; float ly=fract(clamp(q.y,0.,.999)*lines);
    float hx=H(u+vec2(e.x,0.))-H(u-vec2(e.x,0.)),hy=H(u+vec2(0.,e.y))-H(u-vec2(0.,e.y)); vec3 n=normalize(vec3(-vec2(hx,hy)*(kind<0.5||kind==1.?7.5:6.),1.)); vec3 V=vec3(0.,0.,1.),L=normalize(vec3(-.45,.75,.65)); vec3 R=reflect(-V,n); float nl=max(dot(n,L),0.),sp=pow(max(dot(R,L),0.),60.),fr=pow(1.-n.z,2.2);
    vec3 c=A; float a=m; float edge=1.-smoothstep(.0,.55,texture2D(tL,u).r*1.4-.35);
    // the sides, a stack of copies behind the face
    float sd=0.,sk=0.; if(ext>0.){ for(int i=1;i<=18;i++){ float k=float(i)/18.; float v=texture2D(tM,u-extDir*ext*px*k/res).r; if(v>sd){ sd=max(sd,v); sk=k; } } }
    if(kind<.5){ c=env(normalize(R+vec3(q.x*.5-.25,(ly-.42)*.62,0.)))*mix(vec3(1.),A*1.05,.5); c=mix(c,c*B*1.4,.25*(1.-ly)); c+=sp*1.6; }
    else if(kind<1.5){ vec3 v=env(normalize(R+vec3(q.x*.4-.2,(ly-.45)*.6,0.))); float l=dot(v,vec3(.33)); float gr=n2(u*res*vec2(.02,.9)/px)*.10; c=mix(B*.32,A*1.25,smoothstep(.02,.9,l+gr-.05)); c=mix(c,vec3(1.,.97,.86),smoothstep(.85,1.5,l)); c+=vec3(1.,.85,.5)*sp*1.5; }
    else if(kind<2.5){ vec2 of=n.xy*vec2(res.y/res.x,1.)*.050; vec3 b; b.r=texture2D(tB,u-of*1.00).r; b.g=texture2D(tB,u-of*1.07).g; b.b=texture2D(tB,u-of*1.15).b; c=b*mix(vec3(1.),B,.18)*1.12+.13+B*.16; c+=vec3(1.)*pow(fr,.85)*1.0; c+=sp*1.8+vec3(1.)*pow(max(dot(R,normalize(vec3(.5,-.7,.5))),0.),24.)*.6; c+=smoothstep(.65,.95,n.y)*.25; }
    else if(kind<3.5){ vec3 col=mix(B,A,smoothstep(.1,.9,q.y+.12*n.y)); c=col*(.34+.85*nl)+col*col*.22; c+=vec3(1.)*pow(max(dot(R,L),0.),36.)*.95; c+=vec3(1.,.9,.95)*smoothstep(.86,.93,dot(R,normalize(vec3(.35,.62,.70))))*.5; c+=col*fr*.55; }
    else if(kind<4.5){ vec2 of=n.xy*vec2(res.y/res.x,1.)*.036; vec3 b=texture2D(tB,u-of).rgb; float cr=cell(u*res/px*.021+n.xy*.6), cr2=cell(u*res/px*.05+3.); float fz=fbm(u*res/px*.03); c=mix(b*.8,mix(B,A,q.y),.55)+vec3(.75,.95,1.)*(smoothstep(.055,.0,cr)*.55+smoothstep(.03,0.,cr2)*.18); c=mix(c,vec3(.95,.99,1.),smoothstep(.45,.75,fz+edge*.45)*.55); c+=fr*vec3(.7,.9,1.)*.8+sp*1.5; c=mix(c,vec3(1.),smoothstep(.55,.85,n.y+fz*.3)*.75); }
    else if(kind<5.5){ vec2 p=u*res/px*.017; float cr=cell(p+fbm(p*1.3+T*.12)*.5); float g=smoothstep(.22,.0,cr)*(.75+.35*sin(T*3.+fbm(p)*9.)); float rk=fbm(p*5.); c=vec3(.10,.055,.045)*(.35+1.1*nl)*(.6+rk)+sp*.12; c+=mix(A*vec3(1.25,.38,.1),B*1.35,g*g)*g*1.55; c+=A*vec3(1.,.3,.08)*fr*.8; }
    else if(kind<6.5){ float s=texture2D(tS,u).r; float tube=smoothstep(.30,.50,s)*(1.-smoothstep(.62,.86,texture2D(tL,u).r*1.28)); float core=smoothstep(.42,.62,s); float gl=w; float f=power; vec3 hue=mix(A,B,smoothstep(.35,.65,q.y*.5+q.x*.6)); c=hue*1.25*core+vec3(1.)*pow(core,3.)*smoothstep(.66,1.05,texture2D(tL,u).r*1.3)*.62; a=core; float ga=clamp(gl*1.5,0.,1.); vec3 o=c*a*f+hue*ga*.85*f*(1.-a*.4); float al=clamp(max(a,ga*.75*f),0.,1.); if(f<.3){ o=mix(o,vec3(.14,.11,.13)*core,.8); al=core*.9; } gl_FragColor=vec4(min(o,vec3(1.)),al); return; }
    else if(kind<7.5){ float th=dot(n.xy,vec2(1.6,2.1))+q.x*1.4+q.y*.8+T*.22; vec3 ir=.55+.45*cos(6.283*(th+vec3(0.,.33,.67))); c=mix(ir,mix(A,B,q.y),.28)*(.62+.5*nl); c+=vec3(1.)*smoothstep(.82,1.,h2(floor(u*res/px*.35)))*pow(max(sin(T*4.+h2(floor(u*res/px*.35)+4.)*40.),0.),8.)*.8; c+=sp*1.2+fr*.5; }
    else if(kind<8.5){ vec3 col=mix(B,A,smoothstep(.0,.9,q.y)); c=col*(.40+.8*nl); c+=vec3(.95,1.,.7)*pow(max(dot(R,L),0.),42.)*1.1+col*fr*.7; c+=vec3(1.)*smoothstep(.88,.94,dot(R,normalize(vec3(.4,.55,.72))))*.45; }
    else if(kind<9.5){ vec2 p=u*res/px; float br=n2(vec2(p.x*.010+p.y*.004,p.y*.30))*.6+n2(vec2(p.x*.03,p.y*.95))*.4; float dry=smoothstep(.30,.62,br+ (1.-edge)*.30-.05+.25*(1.-q.x)); a=m*dry; c=mix(A,B,smoothstep(.55,.95,n2(p*.006+3.)+.1*q.x))*(.82+.28*br); }
    else if(kind<10.5){ float st=smoothstep(-.12,.12,sin((q.x*box.z*res.x+q.y*box.w*res.y*.9)/px*.075+T*1.4)); vec3 col=mix(A,B,st); c=col*(.45+.72*nl)+col*.08; c+=vec3(1.)*pow(max(dot(R,L),0.),40.)*.95+vec3(1.)*smoothstep(.87,.93,dot(R,normalize(vec3(.35,.62,.70))))*.4; }
    else { vec3 col=mix(B,A,smoothstep(.12,.72,q.y)); vec2 g=u*res/px*mat2(.7,.7,-.7,.7)/11.; float d=length(fract(g)-.5); col=mix(col,B,smoothstep(.04,-.04,d-.42*(1.-smoothstep(.0,.62,q.y)))); c=col+vec3(1.)*smoothstep(.5,.9,n.y)*.55; }
    if(sweep>-.5){ float b=abs((q.x+q.y*.28)-sweep); c+=vec3(1.)*exp(-b*b*160.)*.75; }
    c=clamp(c,0.,1.); vec3 o=c*a; float al=a;
    if(ext>0.){ vec3 sc=side*(1.25-.75*sk); if(kind>4.5&&kind<5.5) sc+=A*.35*(1.-sk); float s=sd*(1.-al); o+=sc*s; al+=s; }
    if(kind>10.5||kind>2.5&&kind<3.5&&false){ }
    if(kind>4.5&&kind<5.5){ float g=clamp(w*1.3,0.,1.)*(1.-al); o+=A*vec3(1.,.35,.1)*g*.7; al+=g*.45; }
    gl_FragColor=vec4(o,al); }`,
});
/* Letter positions for up to 4 lines, centred. Returns [{ch, x, y, i, li}] in px and the text box. */
function letterLayout(ctx, l, size) {
  const p = l.props, st = LETTER_STYLES[p.style] || LETTER_STYLES.chrome, up = p.upper === 'yes' || (p.upper !== 'no' && st.upper), font = `${p.weight || st.weight} ${size}px "${p.font || st.font}"`;
  ctx.font = font; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const lines = String(p.text || '').split('\n').map((s) => (up ? s.toUpperCase() : s)), track = (p.tracking || 0) * size, gap = size * 0.12, sp = (x) => gap * (x.split(' ').length - 1), out = []; let W0 = 0, i = 0;
  const wide = lines.map((s) => ctx.measureText(s).width + sp(s) + track * Math.max(0, s.length - 1)); W0 = Math.max(1, ...wide);
  lines.forEach((s, li) => { let pre = ''; for (const ch of s) { const x0 = ctx.measureText(pre).width + sp(pre) + track * pre.length, cw = ctx.measureText(ch).width; if (ch !== ' ') out.push({ ch, x: x0 - wide[li] / 2, cw, y: (li - (lines.length - 1) / 2) * size * (p.lineHeight || 1.02) + size * 0.36, i: i++, li, k: x0 / W0 }); pre += ch; } });
  return { out, w: W0, h: size * (0.95 + (lines.length - 1) * (p.lineHeight || 1.02)), font, st, n: i };
}
function drawLettering(ctx, l, t, W, H) {
  const p = l.props, v = (k) => valueAt(l, k, t), k = PX(), life = t - (l.start || 0), left = layerEnd(l, S) - t, alpha = v('opacity');
  if (alpha <= 0.001 || !p.text) return;
  sizeTo(letC, W, H); const c = letC.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'copy'; c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'lighter';
  let size = p.size * k; let lay = letterLayout(c, l, size); const max = (p.maxWidth || 0.92) * W; if (lay.w > max) { size *= max / lay.w; lay = letterLayout(c, l, size); }
  const st = lay.st, anim = p.anim === 'auto' || !p.anim ? st.anim : p.anim, D = Math.max(0.05, p.animDur || 0.5), sg = (p.stagger ?? 0.045), cx = v('x') * W, cy = v('y') * H, sc = v('scale'), rot = v('rotation') * DEG, skew = (p.skew || 0);
  let power = 1; if (anim === 'flicker') { const q = life; power = q < 0.05 ? 0 : q < 0.11 ? 1 : q < 0.17 ? 0.12 : q < 0.28 ? 1 : q < 0.33 ? 0.3 : 0.94 + 0.06 * Math.sin(t * 40); }
  const back = (x) => { const s = 1.9; return 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2); }, out4 = (x) => 1 - Math.pow(1 - x, 4);
  c.save(); c.translate(cx, cy); c.rotate(rot); c.transform(sc, 0, -skew * sc, sc, 0, 0); c.font = lay.font; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  if (anim === 'slam') { const q = clamp(life / (D * 0.6)), z = 1 + 2.4 * Math.pow(1 - q, 3); c.scale(z, z); }
  if (anim === 'wipe') { c.beginPath(); c.rect(-lay.w / 2 - size, -lay.h, (lay.w + size * 2) * EASE.inOut(clamp(life / D)), lay.h * 2.2); c.clip(); }
  for (const q of lay.out) {
    const e = clamp((life - q.i * sg) / D); let dx = 0, dy = 0, r = 0, sx = 1, sy = 1, al = 1; const j = hash01(l.id + q.i) - 0.5;
    if (anim === 'drop') { const b = EASE.bounce(e); dy = (1 - b) * -H * 0.55; r = (1 - out4(e)) * j * 1.6; if (e <= 0) continue; }
    else if (anim === 'rise') { dy = (1 - out4(e)) * size * 0.9; al = clamp(e * 3); sy = lerp(0.4, 1, out4(e)); }
    else if (anim === 'spin') { const b = out4(e); sx = Math.cos((1 - b) * Math.PI * 1.5); sy = lerp(0.6, 1, b); al = clamp(e * 5); if (Math.abs(sx) < 0.03) sx = 0.03; }
    else if (anim === 'bounce') { if (e <= 0) continue; const b = Math.max(0.001, EASE.elastic(e)); sx = b * (1 + Math.sin(life * 7 + q.i) * 0.03); sy = b * (1 - Math.sin(life * 7 + q.i) * 0.03); r = Math.sin(life * 4 + q.i * 1.3) * 0.045; }
    else if (anim === 'wave') { const b = back(e); if (e <= 0) continue; sx = sy = Math.max(0.001, b); dy = Math.sin(life * 3.4 + q.i * 0.7) * size * 0.05; r = Math.sin(life * 2.6 + q.i * 0.9) * 0.04; }
    else if (anim === 'stretch') { const b = out4(e); sy = lerp(3.2, 1, b); sx = lerp(0.3, 1, b); al = clamp(e * 4); }
    else if (anim === 'type') { if (life < q.i * Math.max(0.03, sg)) continue; }
    if (p.exit === 'burst' && left < 0.35) { const b = 1 - clamp(left / 0.35), a = Math.atan2(q.y + j * size, q.x + q.cw / 2); dx += Math.cos(a) * b * b * W * 0.9; dy += Math.sin(a) * b * b * W * 0.9; r += j * b * 5; sx *= 1 + b; sy *= 1 + b; }
    c.save(); c.translate(q.x + q.cw / 2 + dx, q.y - size * 0.36 + dy); c.rotate(r); c.scale(sx, sy); c.globalAlpha = al; c.fillText(q.ch, 0, size * 0.36); c.restore();
  }
  c.restore(); c.globalAlpha = 1;
  // height field in floating point, so curved surfaces do not band
  if (!letRT || letRT.W !== W || letRT.H !== H) { if (letRT) letRT.all.forEach((x) => x.dispose()); const mkRT = (d) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(W / d)), Math.max(2, Math.round(H / d)), { type: THREE.HalfFloatType }); const all = [mkRT(1.5), mkRT(1.5), mkRT(2), mkRT(2), mkRT(5), mkRT(5)]; letRT = { W, H, all }; }
  const blurInto = (src, a, b, r, passes) => { let from = src; for (let i = 0; i < passes; i++) { blurMat.uniforms.res.value.set(a.width, a.height); blurMat.uniforms.radius.value = r * a.width / W / 5; blurMat.uniforms.tIn.value = from; blurMat.uniforms.dir.value.set(1, 0); runPass(blurMat, b); blurMat.uniforms.tIn.value = b.texture; blurMat.uniforms.dir.value.set(0, 1); runPass(blurMat, a); from = a.texture; } return a.texture; };
  refreshTex(letTex, letC); const [s1, s2, l1, l2, g1, g2] = letRT.all, puffy = [3, 6, 8, 10].includes(LETTER_KINDS.indexOf(p.style)) ? 1.25 : 1;
  const tS = blurInto(letTex, s1, s2, size * 0.012, 1), tL = blurInto(letTex, l1, l2, size * 0.042 * puffy, 2), tG = blurInto(letTex, g1, g2, size * 0.24, 2);
  const u = letterMat.uniforms, A = p.color || st.a, B = p.color2 || st.b;
  u.tM.value = letTex; u.tS.value = tS; u.tL.value = tL; u.tG.value = tG; u.res.value.set(W, H); u.kind.value = Math.max(0, LETTER_KINDS.indexOf(p.style)); u.T.value = t; u.px.value = k; u.ext.value = (p.depth >= 0 ? p.depth : st.extrude) * size / (200 * k); u.power.value = power; u.lines.value = String(p.text).split('\n').length;
  vec3Hex(u.side.value, p.sideColor || st.side); vec3Hex(u.A.value, A); vec3Hex(u.B.value, B); u.sweep.value = p.shine ? ((life - 0.35) / 0.9) % 1.9 * 1.5 - 0.25 : -1;
  u.box.value.set((cx - lay.w * sc / 2) / W, 1 - (cy + lay.h * sc / 2) / H, lay.w * sc / W, lay.h * sc / H);
  if (['glass', 'ice'].includes(p.style)) { refreshTex(bgLetTex, ctx.canvas); u.tB.value = bgLetTex; } else u.tB.value = letTex;
  runPass(letterMat, null);
  sizeTo(letC, W, H); c.globalCompositeOperation = 'copy'; c.drawImage(glCanvas, 0, 0); c.globalCompositeOperation = 'source-over';
  ctx.save(); ctx.globalAlpha *= alpha * (p.exit === 'fade' ? clamp(left / 0.2) : 1);
  if (p.outline > 0) { ctx.save(); ctx.filter = `drop-shadow(0 0 0 ${p.outlineColor || '#fff'})`; const o = p.outline * k; sizeTo(litB, W, H); const q = litB.getContext('2d'); q.globalCompositeOperation = 'copy'; q.drawImage(letC, 0, 0); q.globalCompositeOperation = 'source-over'; for (let i = 0; i < 20; i++) q.drawImage(letC, Math.cos(i * Math.PI / 10) * o, Math.sin(i * Math.PI / 10) * o); q.globalCompositeOperation = 'source-in'; q.fillStyle = p.outlineColor || '#ffffff'; q.fillRect(0, 0, W, H); ctx.filter = 'none'; ctx.shadowColor = `rgba(0,0,0,${0.5 * (p.shadow ?? 0.7)})`; ctx.shadowBlur = 26 * k; ctx.shadowOffsetY = 12 * k; ctx.drawImage(litB, 0, 0); ctx.restore(); }
  else if (p.shadow > 0 && p.style !== 'neon') { ctx.shadowColor = `rgba(0,0,0,${0.65 * p.shadow})`; ctx.shadowBlur = size * 0.16; ctx.shadowOffsetY = size * 0.07; }
  ctx.drawImage(letC, 0, 0); ctx.restore();
}
