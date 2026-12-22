/* ================= virtual sets =================
   Whole worlds drawn in one shader pass: a place behind the subject, and weather in front of them. Everything is
   procedural, so there is nothing to download or license. Props: see SCHEMA.set. */
const SET_COMMON = `
precision highp float;
uniform vec2 res; uniform float T, yaw, pitch, roll, fov, dolly, seed, ev0, ev1, ev2, power; varying vec2 vUv;
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
const mat2 M2=mat2(1.6,1.2,-1.2,1.6);
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*n2(p); p=M2*p; a*=.5; } return s; }
float fbm4(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*n2(p); p=M2*p; a*=.5; } return s; }
float fb3(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 ray(){ vec2 q=(vUv-.5)*vec2(res.x/res.y,1.)*2.*tan(fov*.5); float c=cos(roll),s=sin(roll); q=mat2(c,s,-s,c)*q; vec3 d=normalize(vec3(q,-1.));
  c=cos(pitch);s=sin(pitch); d.yz=mat2(c,s,-s,c)*d.yz; c=cos(yaw);s=sin(yaw); d.xz=mat2(c,s,-s,c)*d.xz; return d; }
float flash(float e){ float x=T-e; if(e<0.||x<0.||x>1.2) return 0.; return exp(-x*5.)*(.55+.45*step(.35,h1(floor(x*22.)+e))); }
`;
const SET_GLSL = {
  storm: `
float cloud(vec2 p){ vec2 w=vec2(fbm4(p*.7+T*.03),fbm4(p*.7+7.3-T*.025)); return fbm(p+w*1.9+vec2(T*.09,0.)); }
vec3 sky(vec3 d, float F){ float y=max(d.y,0.); vec2 p=d.xz/(y+.16)*.62; float c=cloud(p), c2=fbm4(p+vec2(.22,.14)+vec2(T*.09,0.)+1.9*vec2(.5));
  float rel=clamp((c-c2)*2.2+.45,0.,1.); vec3 col=mix(vec3(.018,.026,.034),vec3(.24,.30,.34),pow(smoothstep(.28,.82,c),1.5)*(.35+rel));
  col*=.55+.75*smoothstep(.9,.05,y); col+=vec3(.20,.27,.25)*exp(-y*9.)*.9;
  col+=vec3(.55,.62,.95)*F*(.18+1.5*pow(c,2.2))*(.35+.65*smoothstep(1.3,.0,length(d.xz/abs(d.z)-vec2(.28,.0)))); return col; }
float bolt(vec3 d, float e, float k){ float x=T-e; if(e<0.||x<0.||x>.34) return 0.; float a=atan(d.x,-d.z), y=d.y; if(y<0.||y>.75) return 0.;
  float path=k+.10*(n2(vec2(y*7.,k*31.))-.5)*3.+.035*(n2(vec2(y*34.,k*9.))-.5)*3.+.012*(n2(vec2(y*120.,k*5.))-.5)*3.; float g=.0021/abs(a-path);
  float b=path+(.62-y)*.55*step(y,.5)*(n2(vec2(y*20.,3.+k))*.7+.35)*smoothstep(.5,.4,y); g+=.0009/abs(a-b)*smoothstep(.18,.34,y);
  return min(g*g*2.+g*.55,7.)*(1.-x/.34)*(.5+.5*step(.4,h1(floor(x*30.)+e))); }
void main(){ vec3 d=ray(); float F=flash(ev0)+flash(ev1)+flash(ev2); vec3 col;
  if(d.y>0.){ col=sky(d,F); float b=bolt(d,ev0,.30)+bolt(d,ev1,-.32)+bolt(d,ev2,.12); col+=vec3(.75,.82,1.)*b; }
  else { float t=1.5/max(-d.y,.004); vec2 p=d.xz*t+vec2(0.,-dolly*4.-T*.8); float a=1./(1.+t*.05); float e=.09;
    #define W(q) ((fbm4((q)*.55+T*vec2(.35,.2))+.45*fbm4((q)*1.9-T*vec2(.5,.3))))
    float w=W(p); vec3 n=normalize(vec3((w-W(p+vec2(e,0)))*3.4*a,1.*e*4.,(w-W(p+vec2(0,e)))*3.4*a)); vec3 r=reflect(d,n); r.y=abs(r.y); float fr=.05+.9*pow(1.-max(dot(-d,n),0.),4.);
    col=mix(vec3(.010,.022,.027),sky(r,F)*1.1,fr); col+=vec3(.55,.62,.64)*smoothstep(1.02,1.25,w)*.4*a; col=mix(col,sky(vec3(d.x,.01,d.z),F),1.-exp(-t*.018)); }
  float rn=fbm4(vec2(atan(d.x,-d.z)*7.+T*.4,d.y*1.5+T*1.4)); col=mix(col,vec3(.17,.21,.23)+vec3(.3,.34,.5)*F,.28*rn*smoothstep(.5,-.02,abs(d.y)));
  gl_FragColor=vec4(pow(pow(aces(col*.62*power),vec3(1.12)),vec3(.4545)),1.); }`,
  orbit: `
float strut(vec2 p, vec2 a, vec2 b, float w){ vec2 q=p-a,k=b-a; float h=clamp(dot(q,k)/dot(k,k),0.,1.); return length(q-k*h)-w; }
void main(){ vec3 d=ray(); vec3 L=normalize(vec3(.66,.60,-.42)); vec3 col=vec3(0.);
  vec3 g=d*190.; vec3 id=floor(g); float s=h3(id+seed); vec3 f=fract(g)-.5; col+=smoothstep(.985,1.,s)*exp(-dot(f,f)*28.)*mix(vec3(.7,.8,1.),vec3(1.,.85,.65),h3(id+3.))*2.6;
  float nb=fb3(d*2.6+4.); col+=mix(vec3(.05,.02,.12),vec3(.02,.09,.14),fb3(d*3.+9.))*pow(nb,2.6)*2.6;
  float sd=max(dot(d,L),0.); 
  vec3 c=vec3(.30,-1.12-dolly*.16,-2.35); float R=1.32, b=dot(d,c), disc=b*b-dot(c,c)+R*R; float per=length(cross(d,c)); float day;
  float vis=smoothstep(-.02,.02,per-R);
  col+=(vec3(1.,.93,.8)*(pow(sd,2600.)*60.+pow(sd,260.)*1.6)+vec3(.45,.55,.9)*pow(sd,18.)*.22)*vis;
  if(disc>0.&&b>0.){ float t=b-sqrt(disc); vec3 n=normalize(d*t-c); vec3 q=n; float a=T*.012+.6; q.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*q.xz; day=dot(n,L);
    float land=fb3(q*2.7+2.); float m=smoothstep(.49,.53,land); vec3 sea=vec3(.008,.045,.12), ld=mix(vec3(.10,.13,.045),vec3(.32,.24,.13),fb3(q*7.)); float cl=smoothstep(.50,.78,fb3(q*4.2+vec3(fb3(q*6.),0.,T*.01)*1.1)); 
    vec3 al=mix(mix(sea,ld,m),vec3(.85),cl*.9); float lt=smoothstep(-.12,.35,day); vec3 p=al*lt*2.1; vec3 hv=normalize(L-d); p+=vec3(1.,.8,.5)*pow(max(dot(n,hv),0.),90.)*(1.-m)*(1.-cl)*lt*1.2;
    float ct=smoothstep(.66,.86,n3(q*46.))*smoothstep(.45,.62,fb3(q*9.))*m*(1.-cl); p+=vec3(1.,.62,.25)*ct*(1.-lt)*1.8; float fr=pow(1.-max(dot(-d,n),0.),3.2); p+=vec3(.16,.42,1.)*fr*(.12+1.7*lt); col=p; }
  float gl=exp(-max(per-R,0.)*13.)*step(0.,b)*smoothstep(-.5,.5,dot(normalize(d*b-c),L)); if(disc<=0.) col+=vec3(.13,.38,1.)*gl*1.25;
  // the viewing bay: window ribs close to the camera
  vec2 w=d.xy/max(-d.z,.15); w.x=abs(w.x+.02); float sf=1e3; sf=min(sf,strut(w,vec2(.42,-3.),vec2(.29,.40),.030)); sf=min(sf,strut(w,vec2(.29,.40),vec2(0.,.56),.028)); sf=min(sf,strut(w,vec2(.29,.40),vec2(1.,.74),.03)); sf=min(sf,strut(w,vec2(.36,-.20),vec2(1.5,-.27),.022));
  float in_=smoothstep(.006,-.006,sf); float bev=smoothstep(-.030,.0,sf); vec3 met=mix(vec3(.012,.015,.02),vec3(.09,.12,.17),bev*bev)+vec3(.3,.55,1.)*pow(bev,9.)*.55; float led=smoothstep(.0035,.001,abs(sf+.019))*step(.5,fract((w.x+w.y)*9.)); met+=vec3(.2,.75,1.)*led*1.1; col=mix(col,met,in_);
  col+=vec3(.25,.45,1.)*exp(-abs(d.y-L.y)*70.)*pow(sd,9.)*.32*vis;
  gl_FragColor=vec4(pow(aces(col*1.15*power),vec3(.4545)),1.); }`,
  inferno: `
vec3 heat(float x){ return vec3(1.7,.34,.035)*pow(x,1.7)+vec3(1.6,.85,.20)*pow(x,5.)+vec3(1.3,1.2,.9)*pow(x,14.); }
vec4 boom(vec3 d,float e){ float x=T-e; if(e<0.||x<0.||x>3.2) return vec4(0.); vec3 c=normalize(vec3(.10,.30,-1.))*6.; float R=1.75*(1.-exp(-x*4.6))+.34*x; float b=dot(d,c), q=dot(c,c)-b*b, O=R*1.45; if(q>O*O) return vec4(0.);
  float hw=sqrt(O*O-q), t=b-hw, st=hw*2./22.; vec3 col=vec3(0.); float tr=1.; t+=st*h2(gl_FragCoord.xy);
  for(int i=0;i<22;i++){ vec3 p=d*t-c; float r=length(p); float nn=fb3(p*(1.5/max(R*.42,.35))+vec3(0.,-x*.9,seed+x*.25)); float den=clamp((R*(.52+nn*.95)-r)*2.1,0.,1.); if(den>.01){ float core=clamp(1.02-r/R*.62-x*.42+(nn-.47)*3.1,0.,1.); vec3 em=heat(core)*3.2+vec3(.030,.020,.017); float a=1.-exp(-den*st*3.2); col+=tr*em*a; tr*=1.-a; } t+=st; if(tr<.02) break; }
  return vec4(col,1.-tr); }
void main(){ vec3 d=ray(); float a=atan(d.x,-d.z), y=d.y; vec3 col=mix(vec3(.10,.028,.012),vec3(.012,.006,.008),smoothstep(-.1,.8,y));
  float sm=fbm(vec2(a*2.2,y*1.8-T*.22)+fbm4(vec2(a*3.,y*2.-T*.3))*1.3); col+=vec3(.42,.12,.035)*pow(sm,2.4)*1.7*smoothstep(1.05,.0,y);
  for(int i=0;i<3;i++){ float k=float(i), s=2.6+k*1.7; vec2 p=vec2(a*s+k*7.+dolly*(k+1.)*.25,(y+.35)*s*.85); float up=T*(1.5+k*.55); vec2 w=vec2(fbm4(p*1.2+vec2(0.,-up)),fbm4(p*1.2+vec2(5.2,-up*1.1)))-.5; float f=fbm(p*vec2(1.35,.75)+vec2(0.,-up)+w*1.5); float h=(y+.42-.13*k)*(1.95+.45*k)-(n2(vec2(a*2.3+k*3.,T*.5))-.4)*.55; float fl=clamp(f*1.55-h*1.05+.05,0.,1.); fl=smoothstep(.12,.95,fl); col=mix(col,vec3(0.02,.008,.005),smoothstep(.0,.30,fl)*.35); col+=heat(fl)*(.50+.15*k); }
  vec4 b=boom(d,ev0); col=col*(1.-b.a)+b.rgb; b=boom(d,ev1); col=col*(1.-b.a)+b.rgb;
  float F=exp(-max(T-ev0,0.)*13.)*step(0.,T-ev0)*step(0.,ev0)+exp(-max(T-ev1,0.)*13.)*step(0.,T-ev1)*step(0.,ev1); col+=vec3(1.5,.95,.55)*F*(1.+2.*pow(max(dot(d,normalize(vec3(.10,.30,-1.))),0.),6.));
  gl_FragColor=vec4(pow(pow(aces(col*.42*power),vec3(1.25)),vec3(.4545)),1.); }`,
  desert: `
float dune(vec2 p){ float a=0.; vec2 q=p*.13; float r=1.-abs(n2(q+vec2(n2(q*2.)*.6,0.))*2.-1.); a+=r*r*2.1; q=p*.31+3.7; r=1.-abs(n2(q)*2.-1.); a+=r*r*.62; return a+n2(p*1.3)*.05; }
void main(){ vec3 d=ray(); vec3 L=normalize(vec3(-.20,.20,-.9)); float sd=max(dot(d,L),0.);
  vec3 sk=mix(vec3(1.25,.46,.15),vec3(.10,.09,.24),smoothstep(-.02,.62,d.y)); sk=mix(sk,vec3(.55,.17,.20),smoothstep(.05,.28,d.y)*smoothstep(.75,.28,d.y)*.75); sk+=vec3(1.6,.75,.28)*pow(sd,7.)*.55+vec3(3.,2.1,1.2)*pow(sd,900.)*5.+vec3(1.4,.7,.3)*pow(sd,60.)*.6;
  float cl=fbm(vec2(atan(d.x,-d.z)*2.4+T*.012,d.y*11.)); sk+=vec3(1.1,.42,.22)*pow(smoothstep(.45,.85,cl),1.4)*smoothstep(.62,.08,d.y)*.5; vec3 g=d*160.; sk+=smoothstep(.988,1.,h3(floor(g)))*exp(-dot(fract(g)-.5,fract(g)-.5)*26.)*smoothstep(.35,.8,d.y)*1.3;
  // a ringed planet hanging over the horizon
  vec3 c=normalize(vec3(.20,.62,-1.))*9.; float R=1.75,b=dot(d,c),di=b*b-dot(c,c)+R*R; vec3 rn=normalize(vec3(.30,.90,.34)); float tr=dot(c,rn)/dot(d,rn); vec3 rp=d*tr-c; float rr=length(rp); float ring=(tr>0.&&rr>R*1.32&&rr<R*2.15)?(.35+.65*n2(vec2(rr*13.,2.)))*smoothstep(R*1.32,R*1.4,rr)*smoothstep(R*2.15,R*2.0,rr):0.;
  float haze=smoothstep(.02,.5,d.y); if(di>0.){ float t=b-sqrt(di); vec3 n=normalize(d*t-c); float lt=smoothstep(-.18,.9,dot(n,normalize(vec3(-.85,.05,.35)))); float ba=fbm4(vec2(dot(n,rn)*9.+fbm4(n.xy*3.)*.8,1.)); vec3 pc=mix(vec3(.62,.30,.22),vec3(.95,.70,.50),ba)*lt*.95; float sh=step(rr,R*2.15); sk=mix(sk,pc+sk*.42,haze*.92); if(tr>t) ring=0.; } sk=mix(sk,vec3(1.,.72,.52)*.75+sk*.3,ring*.62*haze);
  vec3 col=sk; vec3 ro=vec3(dolly*.6,2.75,-dolly*2.5); float t=.4; bool hit=false; if(d.y<.18){ for(int i=0;i<64;i++){ vec3 p=ro+d*t; float h=p.y-dune(p.xz); if(h<.006*t){ hit=true; break; } t+=max(h*.42,.012*t); if(t>70.) break; } }
  if(hit){ vec3 p=ro+d*t; float e=.02+.006*t; vec2 k=vec2(e,0.); float w=sin((p.x*.9+p.z*.45+n2(p.xz*1.6)*1.8)*15.)*.05*exp(-t*.10); vec3 n=normalize(vec3(dune(p.xz-k)-dune(p.xz+k),2.*e,dune(p.xz-k.yx)-dune(p.xz+k.yx))+vec3(w*3.,0.,w*1.5)); float df=max(dot(n,L),0.); float sh=1.; for(int i=1;i<7;i++){ float s=float(i)*.42; sh=min(sh,clamp((p.y+L.y*s*1.6-dune(p.xz+L.xz*s))*3.+.6,0.,1.)); }
    col=vec3(.80,.38,.17)*(df*sh*vec3(4.4,2.5,1.2)+vec3(.16,.12,.22)*(.5+.5*n.y)); col+=vec3(1.5,.8,.35)*pow(max(dot(reflect(d,n),L),0.),14.)*.35*sh; col=mix(col,sk*vec3(1.,.93,.9),1.-exp(-t*.030)); }
  gl_FragColor=vec4(pow(pow(aces(col*.46*power),vec3(1.2)),vec3(.4545)),1.); }`,
  city: `
vec4 hitCity(vec3 ro, vec3 d, out vec3 em){ em=vec3(0.); vec2 c=floor(ro.xz), s=sign(d.xz), inv=1./max(abs(d.xz),vec2(1e-4)); vec2 sd=(s*(c-ro.xz)+s*.5+.5)*inv; float t=0.; vec2 n=vec2(0.);
  for(int i=0;i<46;i++){ float r=h2(c+11.3); float hh=(abs(c.x+.5)<1.)?-1.:(1.6+pow(r,1.7)*8.5+(abs(c.x+.5)<2.?1.2:0.)); vec3 p=ro+d*t; if(hh>0.&&p.y<hh&&t>0.){ vec2 u=(n.x!=0.)?vec2(p.z,p.y):vec2(p.x,p.y); vec2 g=u*vec2(7.,9.); vec2 id=floor(g), f=fract(g); float on=step(.60,h2(id+c*17.)); float win=smoothstep(.12,.2,f.x)*smoothstep(.9,.8,f.x)*smoothstep(.2,.3,f.y)*smoothstep(.85,.75,f.y); vec3 wc=mix(vec3(1.,.62,.28),vec3(.45,.75,1.),step(.62,h2(c+3.))); em=wc*on*win*(.35+1.1*h2(id+5.))*1.15;
        float sg=step(.55,h2(c+41.)); float q=h2(c+43.); vec3 nc=q<.33?vec3(1.,.10,.42):q<.66?vec3(.05,.75,1.):vec3(1.,.42,.08); float lx=abs(fract(u.x)-.5); float sy=1.3+q*2.2; float bar=smoothstep(.055,.0,abs(lx-.16))*smoothstep(.95,.85,abs(u.y-sy)); float gl=step(.42,n2(vec2(u.x*22.,floor(u.y*9.))))*step(lx,.12)*smoothstep(.85,.8,abs(u.y-sy)); em+=nc*sg*(bar*3.4+gl*1.7+exp(-max(lx-.16,0.)*10.)*exp(-max(abs(u.y-sy)-.9,0.)*4.)*.55); em+=vec3(.010,.013,.022); return vec4(p,t); }
    if(sd.x<sd.y){ t=sd.x; sd.x+=inv.x; c.x+=s.x; n=vec2(1.,0.); } else { t=sd.y; sd.y+=inv.y; c.y+=s.y; n=vec2(0.,1.); } if(t>42.) break; } return vec4(0.,0.,0.,-1.); }
vec3 air(vec3 d){ return mix(vec3(.17,.075,.20),vec3(.012,.018,.045),smoothstep(-.02,.55,d.y))+vec3(.02,.09,.13)*exp(-abs(d.y)*5.); }
vec3 look(vec3 ro, vec3 d){ vec3 em; vec4 h=hitCity(ro,d,em); vec3 a=air(d); if(h.w<0.) return a; return mix(em,a,1.-exp(-h.w*.055)); }
void main(){ vec3 d=ray(); vec3 ro=vec3(.0,.62,-dolly*1.6-T*.5); vec3 col; float tg=d.y<0.?-ro.y/d.y:1e4; vec3 em; vec4 h=hitCity(ro,d,em);
  if(tg<40.&&(h.w<0.||tg<h.w)){ vec3 p=ro+d*tg; float rp=fbm4(p.xz*7.); vec3 n=normalize(vec3((n2(p.xz*26.+T*3.)-.5)*.10,1.,(n2(p.xz*26.+9.-T*3.)-.5)*.10)); vec3 r=reflect(d,n); r.y=abs(r.y)+.01; col=look(p+vec3(0.,.01,0.),r)*(.35+.55*smoothstep(.35,.6,rp)); col=mix(col,air(d),1.-exp(-tg*.05)); }
  else col=h.w<0.?air(d):mix(em,air(d),1.-exp(-h.w*.055));
  // traffic: lights sliding between the towers
  for(int i=0;i<7;i++){ float k=float(i); float z=-3.-mod(k*4.7-T*(2.+h1(k)*2.)-dolly,26.); vec3 q=vec3((h1(k+2.)-.5)*1.5,2.0+h1(k+7.)*3.6,z); vec3 c=normalize(q); float g=max(dot(d,c),0.); col+=(k<3.5?vec3(1.,.25,.12):vec3(.75,.9,1.))*(pow(g,9000.)*2.4+pow(g,900.)*.12); }
  gl_FragColor=vec4(pow(pow(aces(col*.80*power),vec3(1.15)),vec3(.4545)),1.); }`,
  rain: `
void main(){ vec2 u=(vUv-.5)*vec2(res.x/res.y,1.); u=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*u; u.x+=yaw*.4; float a=0.; for(int i=0;i<4;i++){ float k=float(i), z=1.+k*.75; vec2 p=u*z; p.x+=p.y*.16+k*3.3; vec2 g=vec2(30.,2.1-.2*k); vec2 q=p*g; float col=floor(q.x); q.y+=T*(9.5-k*1.3)+h1(col+k*19.)*17.; vec2 id=vec2(col,floor(q.y)); vec2 f=fract(q)-.5; float r=h2(id+k*7.); float on=step(.60,r); float x=f.x-(h2(id+3.)-.5)*.6; a+=on*smoothstep(.10/ (1.+k*.2),0.,abs(x))*smoothstep(.5,.05,abs(f.y))*(.34-.06*k); }
  float F=flash(ev0)+flash(ev1)+flash(ev2); a=clamp(a*power*(1.+F*1.3),0.,.85); gl_FragColor=vec4(vec3(.74,.82,.92)*a,a); }`,
  embers: `
void main(){ vec2 u=(vUv-.5)*vec2(res.x/res.y,1.); u+=vec2(yaw*.5,-pitch*.5); vec3 c=vec3(0.); for(int i=0;i<5;i++){ float k=float(i), z=5.+k*3.; vec2 p=u*z; p.y-=T*(.55+.10*k)*z*.42; p.x+=sin(p.y*1.3+k*2.+T*.6)*.22+T*.12; vec2 id=floor(p), f=fract(p)-.5; float r=h2(id+k*13.+seed); vec2 o=vec2(h2(id+1.7),h2(id+4.1))-.5; o=o*.6+.10*vec2(sin(T*2.3+r*40.),cos(T*1.9+r*30.)); float q=length((f-o*.7)*vec2(1.,.62)); float s=.013+.030*r*(k<.5?2.4:1.); float fl=.55+.45*sin(T*(7.+r*9.)+r*50.); c+=step(.58,r)*(smoothstep(s,s*.25,q)*1.5+exp(-q*q/(s*s*7.))*.30*smoothstep(.5,.3,q))*fl*mix(vec3(1.,.22,.03),vec3(1.,.50,.14),r); }
  c*=power; float a=clamp(max(c.r,max(c.g,c.b)),0.,1.); gl_FragColor=vec4(min(c,vec3(a)),a); }`,
  dust: `
void main(){ vec2 u=(vUv-.5)*vec2(res.x/res.y,1.); u.x+=yaw*.5; float s=fbm(vec2(u.x*2.1-T*.75,u.y*3.4+T*.05)+fbm4(u*3.-vec2(T*.9,0.))*.9); float a=smoothstep(.42,.88,s)*.55*smoothstep(.42,-.45,u.y); float g=0.; for(int i=0;i<4;i++){ float k=float(i),z=9.+k*6.; vec2 p=u*z; p.x-=T*(3.6-k*.5); p.y+=sin(p.x*.8+k)*.3; vec2 id=floor(p),f=fract(p)-.5; float r=h2(id+k*5.); vec2 o=(vec2(h2(id+2.),h2(id+8.))-.5)*.7; g+=step(.6,r)*smoothstep(.06,.01,length((f-o)*vec2(.45,1.)))*.30; }
  float A=clamp((a+g)*power,0.,.7); gl_FragColor=vec4(mix(vec3(.92,.56,.30),vec3(1.,.80,.55),g)*A,A); }`,
};
const SET_KINDS = Object.keys(SET_GLSL), setMats = new Map();
function setMat(kind) {
  let m = setMats.get(kind);
  if (!m) {
    const u = {}; for (const k of ['T', 'yaw', 'pitch', 'roll', 'fov', 'dolly', 'seed', 'ev0', 'ev1', 'ev2', 'power']) u[k] = { value: 0 };
    u.res = { value: new THREE.Vector2(1, 1) };
    m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: SET_COMMON + SET_GLSL[kind], toneMapped: false, depthTest: false, depthWrite: false, transparent: false, blending: THREE.NoBlending, premultipliedAlpha: false });
    setMats.set(kind, m);
  }
  return m;
}
const setCanvas = mkCanvas();
function drawSet(ctx, l, t, W, H) {
  const p = l.props, v = (k) => valueAt(l, k, t), k = PX(), alpha = v('opacity');
  if (alpha <= 0.001 || !SET_GLSL[p.kind]) return;
  const front = ['rain', 'embers', 'dust'].includes(p.kind), q = clamp(+p.detail || 0.6, 0.2, 1), w = Math.max(2, Math.round(W * q)), h = Math.max(2, Math.round(H * q));
  const m = setMat(p.kind), u = m.uniforms, hand = handheld(v('shake'), t), ev = String(p.events || '').split(',').map(parseFloat);
  u.res.value.set(w, h); u.T.value = Math.max(0, t - (l.start || 0) + (+p.clock || 0)); u.fov.value = v('fov') * DEG / Math.max(0.2, v('zoom'));
  u.yaw.value = (v('yaw') + hand.x * 0.05) * DEG; u.pitch.value = (v('pitch') + hand.y * 0.05) * DEG; u.roll.value = (v('roll') + hand.r) * DEG; u.dolly.value = v('dolly'); u.seed.value = +p.seed || 0; u.power.value = v('power');
  for (let i = 0; i < 3; i++) u['ev' + i].value = isFinite(ev[i]) ? ev[i] + (+p.clock || 0) : -1;
  renderer.setViewport(0, 0, w, h); runPass(m, null); renderer.setViewport(0, 0, W, H);
  sizeTo(setCanvas, w, h); const c = setCanvas.getContext('2d'); c.globalCompositeOperation = 'copy'; c.drawImage(glCanvas, 0, glCanvas.height - h, w, h, 0, 0, w, h);
  ctx.save(); ctx.globalAlpha *= alpha; ctx.imageSmoothingQuality = 'high'; ctx.translate(W / 2, H / 2);
  const blur = (v('blur') || 0) * k;
  if (blur > 0.4 && !front) drawDefocused(ctx, setCanvas, W, H, blur); else ctx.drawImage(setCanvas, -W / 2, -H / 2, W, H);
  ctx.restore();
}

/* ================= lighting a cutout to match its set =================
   Multiplies the subject by the light of the place, brightest on the side the light comes from, then adds an edge light
   along that side. It changes the light on a person, never their features. */
const litA = mkCanvas(), litB = mkCanvas(), litC = mkCanvas();
function relit(l, t, src, sw, sh) {
  const p = l.props, v = (k) => valueAt(l, k, t), rim = v('rim') || 0, gain = v('gain') ?? 1;
  if (!p.lightColor && !rim && gain === 1) return src;
  const W = sw, H = sh, a = litA.getContext('2d'); sizeTo(litA, W, H); sizeTo(litB, W, H); sizeTo(litC, W, H);
  const dir = (p.lightDir || 0) * DEG, dx = Math.cos(dir), dy = -Math.sin(dir), on = (c, op) => { c.globalCompositeOperation = op; };
  on(a, 'copy'); if (p.lightContrast) a.filter = `contrast(${1 + p.lightContrast})`; a.drawImage(src, 0, 0, W, H); a.filter = 'none';
  if (p.lightColor) {
    const g = a.createLinearGradient(W / 2 - dx * W * 0.42, H * 0.42 - dy * H * 0.3, W / 2 + dx * W * 0.42, H * 0.42 + dy * H * 0.3), [r, gg, b] = hexToRgb(p.lightColor), [r2, g2, b2] = hexToRgb(isColor(p.shadeColor) ? p.shadeColor : p.lightColor);
    g.addColorStop(0, `rgb(${r2},${g2},${b2})`); g.addColorStop(1, `rgb(${r},${gg},${b})`); on(a, 'multiply'); a.fillStyle = g; a.fillRect(0, 0, W, H);
  }
  if (gain !== 1) {   // after the colour, so white cloth keeps its folds instead of clipping
    const c = litB.getContext('2d'); on(c, 'copy'); c.filter = `brightness(${gain})`; c.drawImage(litA, 0, 0); c.filter = 'none'; on(a, 'copy'); a.drawImage(litB, 0, 0);
  }
  if (rim > 0) {
    for (const [d, soft, k] of [[W * 0.011, W * 0.003, 0.95], [W * 0.045, W * 0.022, 0.6]]) {
      const c = litB.getContext('2d'); on(c, 'copy'); c.fillStyle = p.rimColor || '#ffffff'; c.fillRect(0, 0, W, H); on(c, 'destination-in'); c.drawImage(src, 0, 0, W, H); on(c, 'destination-out'); c.drawImage(src, -dx * d, -dy * d, W, H);
      const e = litC.getContext('2d'); on(e, 'copy'); e.filter = `blur(${soft}px)`; e.drawImage(litB, 0, 0); e.filter = 'none';
      on(a, 'lighter'); a.globalAlpha = Math.min(1, rim * k); a.drawImage(litC, 0, 0); if (rim * k > 1) { a.globalAlpha = Math.min(1, rim * k - 1); a.drawImage(litC, 0, 0); } a.globalAlpha = 1;
    }
  }
  on(a, 'destination-in'); a.drawImage(src, 0, 0, W, H); on(a, 'source-over');
  return litA;
}
/* Blow a cutout away as grains of itself. p goes 0 to 1; the edge travels with the wind. */
const dusA = mkCanvas(), dusB = mkCanvas();
function blownAway(l, t, src, sw, sh) {
  const p = valueAt(l, 'dissolve', t) || 0; if (p <= 0) return src;
  const w = 270, h = Math.round(w * sh / sw), k = 2, OW = w * k, OH = h * k; sizeTo(dusA, w, h); sizeTo(dusB, OW, OH);
  const a = dusA.getContext('2d', { willReadFrequently: true }), b = dusB.getContext('2d'); a.globalCompositeOperation = 'copy'; a.drawImage(src, 0, 0, w, h);
  const im = a.getImageData(0, 0, w, h), d = im.data, out = b.createImageData(OW, OH), o = out.data, mask = new Uint8ClampedArray(w * h);
  const N = (x, y) => Math.sin(x * 0.09 + Math.sin(y * 0.071) * 2.1) * 0.5 + Math.sin(y * 0.113 + Math.sin(x * 0.053) * 1.7) * 0.5;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, al = d[i + 3]; if (!al) continue;
    const r = hash2i(x, y), th = 0.72 * (1 - x / w) * 0.75 + 0.18 * (y / h) + 0.10 * N(x, y) + 0.10 * r, age = p * 1.25 - th;
    mask[y * w + x] = age < 0 ? 255 : age < 0.02 ? 120 : 0;
    if (age <= 0 || age > 0.62) continue;
    const s = age / 0.62, f = (0.35 + 0.65 * r) * age, px = Math.round((x - f * w * 1.9 - s * s * w * 0.35 + N(x + 40, y + age * 90) * 9 * s) * k), py = Math.round((y - f * h * 0.16 + N(y, x + age * 70) * 16 * s) * k), fade = Math.pow(1 - s, 0.8), q = s < 0.55 && r > 0.3 ? 2 : 1, glow = 1 + 0.9 * Math.exp(-age * 18);
    for (let yy = 0; yy < q; yy++) for (let xx = 0; xx < q; xx++) { const X = px + xx, Y = py + yy; if (X < 0 || Y < 0 || X >= OW || Y >= OH) continue; const j = (Y * OW + X) * 4; o[j] = d[i] * glow; o[j + 1] = d[i + 1] * glow; o[j + 2] = d[i + 2] * glow; o[j + 3] = Math.max(o[j + 3], al * fade); }
  }
  for (let i = 0; i < mask.length; i++) d[i * 4 + 3] = mask[i], d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255;
  a.putImageData(im, 0, 0); b.putImageData(out, 0, 0);
  sizeTo(litC, sw, sh); const c = litC.getContext('2d'); c.globalCompositeOperation = 'copy'; c.imageSmoothingEnabled = true; c.drawImage(dusA, 0, 0, sw, sh); c.globalCompositeOperation = 'source-in'; c.drawImage(src, 0, 0, sw, sh); c.globalCompositeOperation = 'source-over'; c.drawImage(dusB, 0, 0, sw, sh);
  return litC;
}
function hash2i(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
