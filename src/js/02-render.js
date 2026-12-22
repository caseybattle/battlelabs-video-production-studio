import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
/* Helvetiker Bold typeface, inlined at build time so 3D text works offline and inside the Artifact sandbox. */
const TYPEFACE = /*TYPEFACE_JSON*/null;
let typefaceFont = null;
const getTypeface = () => typefaceFont || (TYPEFACE ? (typefaceFont = new FontLoader().parse(TYPEFACE)) : null);

/* ================= global state ================= */
let S = normalizeScene(TEMPLATES['Hero object reel']());
const state = { t: 0, playing: false, loop: true, sel: null, selKey: null, freeCam: false, safe: false, guides: false, dirty: true, exporting: false, transparent: false, previewMB: false, zoom: 1, snapLines: [], gizmoDragging: null, assetBase: '' };

/* ================= canvases ================= */
const mkCanvas = () => document.createElement('canvas');
const view = $('#view');              // final graded frame (shown, encoded)
const ui = $('#ui');                  // editor overlay, never exported
const glCanvas = mkCanvas();
const comp = mkCanvas(), compA = mkCanvas(), compB = mkCanvas(), accum = mkCanvas(), tmpA = mkCanvas(), tmpB = mkCanvas();
const vctx = view.getContext('2d');
const cctx = comp.getContext('2d', { willReadFrequently: false });
const actxA = compA.getContext('2d'), actxB = compB.getContext('2d'), accx = accum.getContext('2d');
const tctxA = tmpA.getContext('2d'), tctxB = tmpB.getContext('2d', { willReadFrequently: true });
const uctx = ui.getContext('2d');
const hitCanvas = mkCanvas(), hitCtx = hitCanvas.getContext('2d');
const hitBoxes = new Map();
let hitOn = false;
const PX = () => Math.min(S.width, S.height) / 1080;

/* ================= asset errors ================= */
const assetErrors = new Map();
function assetError(src, what) {
  const key = what + '|' + src;
  if (assetErrors.has(key)) return;
  const m = `${what} failed to load: ${shortSrc(src)}`;
  assetErrors.set(key, m);
  console.warn(m);
  if (!state.exporting && typeof toast === 'function') toast(m);
}

/* ================= three.js ================= */
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: true });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
RectAreaLightUniformsLib.init();
/* Soft shadows. three r160's PCFSoftShadowMap ignores shadow.radius, so world.shadowSoftness used to do nothing.
   The shadow lookup is patched once: a light's shadow.radius below 64 keeps the stock filter (old scenes render as
   before). 64..8191 means contact-hardening soft shadows (PCSS): radius - 64 is the penumbra radius in shadow-map
   texels per unit of normalised depth between blocker and receiver. 8192 and up is a fixed disc of radius - 8192
   texels (spot lights, whose depth is not linear). Taps use a per-pixel rotated Vogel disc and a receiver-plane
   depth bias, so wide penumbras do not band or self-shadow. */
(() => {
  const src = THREE.ShaderChunk.shadowmap_pars_fragment;
  const start = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', end = '#elif defined( SHADOWMAP_TYPE_VSM )', bias = 'shadowCoord.z += shadowBias;';
  const a = src.indexOf(start), b = src.indexOf(end, a), c = src.indexOf(bias);
  if (a < 0 || b < a || c < 0 || c > a) { console.warn('soft shadow patch skipped: unexpected three.js shader chunk'); return; }
  const soft = `
			float mfG = shadowRadius - 64.0;
			bool mfFixed = mfG >= 8128.0;
			vec2 mfTexel = vec2( 1.0 ) / shadowMapSize;
			float mfDet = mfDx.x * mfDy.y - mfDx.y * mfDy.x;
			vec2 mfSlope = abs( mfDet ) > 1e-14 ? vec2( mfDy.y * mfDx.z - mfDx.y * mfDy.z, mfDx.x * mfDy.z - mfDy.x * mfDx.z ) / mfDet : vec2( 0.0 );
			mfSlope = clamp( mfSlope, vec2( -0.0015 ) / mfTexel, vec2( 0.0015 ) / mfTexel );
			float mfAng = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
			float mfPen = mfG - 8128.0;
			bool mfLit = false;
			if ( ! mfFixed ) {
				float mfSearch = clamp( mfG * shadowCoord.z * 0.6, 3.0, 40.0 );
				float mfGap = 0.0, mfN = 0.0;
				for ( int i = 0; i < 16; i ++ ) {
					float fi = float( i ) + 0.5;
					float th = fi * 2.39996323 + mfAng;
					vec2 o = vec2( cos( th ), sin( th ) ) * sqrt( fi / 16.0 ) * mfSearch * mfTexel;
					float d = unpackRGBAToDepth( textureLod( shadowMap, shadowCoord.xy + o, 0.0 ) );
					float zc = shadowCoord.z + dot( o, mfSlope );
					if ( d < zc ) { mfGap += zc - d; mfN += 1.0; }
				}
				if ( mfN < 0.5 ) mfLit = true;
				else mfPen = clamp( mfGap / mfN * mfG, 1.25, 44.0 );
			}
			if ( ! mfLit ) {
				float mfSum = 0.0;
				for ( int i = 0; i < 28; i ++ ) {
					float fi = float( i ) + 0.5;
					float th = fi * 2.39996323 + mfAng;
					vec2 o = vec2( cos( th ), sin( th ) ) * sqrt( fi / 28.0 ) * mfPen * mfTexel;
					mfSum += step( shadowCoord.z + dot( o, mfSlope ), unpackRGBAToDepth( textureLod( shadowMap, shadowCoord.xy + o, 0.0 ) ) );
				}
				shadow = mfSum / 28.0;
			}
`;
  const legacy = src.slice(a + start.length, b);
  let out = src.slice(0, a) + start + '\n\t\t\tif ( shadowRadius < 64.0 ) {' + legacy + '\t\t\t} else {' + soft + '\t\t\t}\n\t\t' + src.slice(b);
  out = out.replace(bias, bias + '\n\t\t#if defined( SHADOWMAP_TYPE_PCF_SOFT )\n\t\tvec3 mfDx = dFdx( shadowCoord.xyz ); vec3 mfDy = dFdy( shadowCoord.xyz );\n\t\t#endif');
  THREE.ShaderChunk.shadowmap_pars_fragment = out;
})();
const TONEMAPS = { aces: THREE.ACESFilmicToneMapping, agx: THREE.AgXToneMapping, reinhard: THREE.ReinhardToneMapping, cineon: THREE.CineonToneMapping, linear: THREE.LinearToneMapping, none: THREE.NoToneMapping };
const pmrem = new THREE.PMREMGenerator(renderer);
const studioEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
/* A "world" is one 3D scene with its own objects, floor and shot camera. The main timeline has one; every nested
   composition gets its own, so a precomp can hold a full 3D shot. The active world's parts live in these variables. */
function makeWorld() {
  const scene3 = new THREE.Scene();
  const floorSolid = new THREE.MeshStandardMaterial({ color: '#efe2d3', roughness: 0.95, metalness: 0 });
  const floorShadow = new THREE.ShadowMaterial({ opacity: 0.35 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), floorSolid);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene3.add(floor);
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, depthWrite: false, fog: false }));
  backdrop.renderOrder = -1000; backdrop.visible = false; backdrop.frustumCulled = false; scene3.add(backdrop);
  backdrop.onBeforeRender = (r) => { backdrop.material.colorWrite = !(backdropHideIn && r.getRenderTarget() === backdropHideIn); };
  return { scene3, floorSolid, floorShadow, floor, backdrop, objs: new Map(), shotCam: new THREE.PerspectiveCamera(35, 9 / 16, 0.05, 500) };
}
let backdropHideIn = null;
const mainWorld = makeWorld();
let W3 = mainWorld;
let { scene3, floorSolid, floorShadow, floor, backdrop, objs, shotCam } = mainWorld;
function useWorld(w) { W3 = w; ({ scene3, floorSolid, floorShadow, floor, backdrop, objs, shotCam } = w); }
let ROOT = S;   // the top-level scene; S is whatever composition is being edited or drawn right now
const freeCam = new THREE.PerspectiveCamera(35, 9 / 16, 0.05, 500);
freeCam.position.set(6, 4, 10);
const controls = new OrbitControls(freeCam, view);
controls.enabled = false;
controls.enableDamping = false;
controls.target.set(0, 1, 0);
controls.addEventListener('change', () => { state.dirty = true; });
const gizmo = new TransformControls(shotCam, view);
gizmo.setSize(0.9);
mainWorld.scene3.add(gizmo);
/* Backdrop for glass: the frame-so-far on a camera-facing plane, so refraction sees the real layers behind. */
function placeBackdrop(cam, tex) {
  const d = cam.far * 0.8, h = 2 * d * Math.tan(cam.fov * DEG / 2), w = h * cam.aspect;
  backdrop.material.map = tex; backdrop.material.needsUpdate = true;
  cam.updateMatrixWorld();
  backdrop.position.copy(cam.position).add(new THREE.Vector3(0, 0, -d).applyQuaternion(cam.quaternion));
  backdrop.quaternion.copy(cam.quaternion);
  backdrop.scale.set(w * 1.02, h * 1.02, 1);
  backdrop.visible = true;
}

function geometryFor(shape, l) {
  if (shape === 'text3d') {
    const font = getTypeface();
    if (!font) return new THREE.BoxGeometry(1, 0.3, 0.1);
    const g = new TextGeometry(String((l && l.props.text3d) || 'TEXT'), { font, size: 0.6, height: Math.max(0.01, (l && l.props.depth3d) || 0.18), curveSegments: 10, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.012, bevelSegments: 4 });
    g.center();
    return g;
  }
  switch (shape) {
    case 'box': return new THREE.BoxGeometry(1, 1, 1);
    case 'roundedBox': return new RoundedBoxGeometry(1, 1, 1, 6, 0.12);
    case 'sphere': return new THREE.SphereGeometry(0.6, 96, 48);
    case 'torus': return new THREE.TorusGeometry(0.5, 0.2, 64, 160);
    case 'torusKnot': return new THREE.TorusKnotGeometry(0.5, 0.16, 300, 40);
    case 'cylinder': return new THREE.CylinderGeometry(0.5, 0.5, 1, 96);
    case 'cone': return new THREE.ConeGeometry(0.55, 1.1, 96);
    case 'capsule': return new THREE.CapsuleGeometry(0.35, 0.6, 12, 48);
    case 'icosahedron': return new THREE.IcosahedronGeometry(0.65, 0);
    case 'octahedron': return new THREE.OctahedronGeometry(0.65, 0);
    case 'ring': return new THREE.TorusGeometry(0.6, 0.05, 24, 160);
    case 'plane': return new THREE.PlaneGeometry(1, 1);
    default: return new THREE.BoxGeometry(1, 1, 1);
  }
}

/* --- file loading (embedded data: URLs are decoded here; the Artifact sandbox does not promise fetch() of them) --- */
function dataUrlBytes(src) {
  const [head, body] = src.split(',');
  if (!/;base64/i.test(head)) return new TextEncoder().encode(decodeURIComponent(body)).buffer;
  const bin = atob(body); const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8.buffer;
}
async function srcToArrayBuffer(src) {
  if (src.startsWith('data:')) return dataUrlBytes(src);
  const r = await fetch(resolveSrc(src));
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return await r.arrayBuffer();
}
const blobUrls = new Map();
const isRelative = (s) => !/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[A-Za-z]:[\\/]/.test(s) && !s.startsWith('/') && !s.startsWith('\\');
function resolveSrc(src) {
  if (!src) return '';
  const D = window.foundryDesktop;
  if (D) {
    if (/^file:\/\//i.test(src) || /^[A-Za-z]:[\\/]/.test(src)) return D.toUrl(src);
    if (isRelative(src) && state.assetBase) return D.toUrl(state.assetBase.replace(/[\\/]+$/, '') + '/' + src);
  }
  if (src.startsWith('data:') && src.length > 200000) {
    if (!blobUrls.has(src)) {
      const mime = src.slice(5, src.indexOf(';'));
      blobUrls.set(src, URL.createObjectURL(new Blob([dataUrlBytes(src)], { type: mime })));
    }
    return blobUrls.get(src);
  }
  return src;
}

/* --- GLB/GLTF models, cached per source --- */
const modelCache = new Map();
const gltfLoader = new GLTFLoader();
function loadModel(src) {
  if (!modelCache.has(src)) {
    const p = (async () => gltfLoader.parseAsync(await srcToArrayBuffer(src), ''))();
    p.catch(() => assetError(src, '3D model'));
    modelCache.set(src, p);
  }
  return modelCache.get(src);
}

/* --- environment (studio / HDRI) --- */
const hdriCache = new Map();
function loadHdri(src) {
  if (!hdriCache.has(src)) {
    const p = (async () => {
      const buf = await srcToArrayBuffer(src);
      let tex;
      if (/\.hdr($|\?)/i.test(src) || /image\/vnd\.radiance/.test(src)) {
        const data = new RGBELoader().parse(buf);
        tex = new THREE.DataTexture(data.data, data.width, data.height, THREE.RGBAFormat, data.type);
        tex.colorSpace = THREE.LinearSRGBColorSpace;
        tex.flipY = true; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
      } else {
        const bmp = await createImageBitmap(new Blob([buf]), { imageOrientation: 'flipY' });
        tex = new THREE.Texture(bmp); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false;
      }
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.needsUpdate = true;
      const env = pmrem.fromEquirectangular(tex).texture;
      state.dirty = true;
      return { tex, env };
    })();
    p.catch(() => assetError(src, 'HDRI environment'));
    hdriCache.set(src, p);
  }
  return hdriCache.get(src);
}
/* Environment rotation: three r160 cannot rotate scene.environment, so the turned environment is baked into its own
   PMREM (cached per source and angle). Meant for a fixed angle, not for animation. */
const SKY_FRAG = 'uniform sampler2D map; uniform float rot; varying vec3 vDir; void main(){ vec3 d = normalize(vDir); float c = cos(rot), s = sin(rot); d = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z); vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5); gl_FragColor = vec4(texture2D(map, uv).rgb, 1.0);\n#include <colorspace_fragment>\n}';
const mkSkyMat = () => new THREE.ShaderMaterial({ uniforms: { map: { value: null }, rot: { value: 0 } }, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false, vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: SKY_FRAG });
const skyMesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mkSkyMat());
skyMesh.frustumCulled = false; skyMesh.renderOrder = -2000;
const envRotCache = new Map();
function rotatedEnv(key, rot, tex) {
  const k = key + '|' + rot.toFixed(4);
  let e = envRotCache.get(k);
  if (!e) {
    if (envRotCache.size >= 6) { for (const t of envRotCache.values()) t.dispose(); envRotCache.clear(); }
    const sc = new THREE.Scene();
    if (tex) { const m = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), mkSkyMat()); m.material.uniforms.map.value = tex; m.material.uniforms.rot.value = rot; sc.add(m); }
    else { const room = new RoomEnvironment(); room.rotation.y = -rot; sc.add(room); }
    e = pmrem.fromScene(sc, tex ? 0 : 0.04).texture;
    sc.traverse((n) => { if (n.geometry) n.geometry.dispose(); if (n.material) n.material.dispose(); });
    envRotCache.set(k, e);
  }
  return e;
}
const hdriReady = new Map();
function currentEnv() {
  const w = S.world;
  if (w.env === 'none') return { env: null, bg: null };
  const rot = (((+w.envRotation || 0) % 360) + 360) % 360 * DEG;
  if (rot) {
    if (w.env === 'hdri' && w.hdri) {
      if (!hdriReady.has(w.hdri)) { hdriReady.set(w.hdri, null); loadHdri(w.hdri).then((r) => hdriReady.set(w.hdri, r)).catch(() => {}); }
      const r = hdriReady.get(w.hdri);
      if (r) return { env: rotatedEnv(w.hdri, rot, r.tex), bg: w.hdriBackground ? r.tex : null, rot };
    }
    return { env: rotatedEnv('studio', rot, null), bg: null };
  }
  if (w.env === 'hdri' && w.hdri) {
    if (!hdriReady.has(w.hdri)) { hdriReady.set(w.hdri, null); loadHdri(w.hdri).then((r) => hdriReady.set(w.hdri, r)).catch(() => {}); }
    const r = hdriReady.get(w.hdri);
    if (r) return { env: r.env, bg: w.hdriBackground ? r.tex : null };
    return { env: studioEnv, bg: null };
  }
  return { env: studioEnv, bg: null };
}

/* --- textures on 3D shapes (image or video) --- */
const texCache = new Map();
const isVideoSrc = (s) => /\.(mp4|webm|mov|m4v)($|\?)/i.test(s) || /^data:video\//.test(s);
function getTexture(src, linear = false) {
  if (!src) return null;
  const key = linear ? src + '\u0000linear' : src;
  let e = texCache.get(key);
  if (!e) {
    if (isVideoSrc(src)) {
      const v = document.createElement('video');
      v.crossOrigin = 'anonymous'; v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
      const tex = new THREE.Texture(v); tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
      e = { tex, v, ready: false };
      e.p = new Promise((res) => { v.addEventListener('loadeddata', () => { e.ready = true; tex.needsUpdate = true; state.dirty = true; res(); }, { once: true }); v.addEventListener('error', () => { assetError(src, 'Video texture'); res(); }, { once: true }); });
      v.addEventListener('seeked', () => { if (e.ready) tex.needsUpdate = true; state.dirty = true; });
      v.src = resolveSrc(src);
    } else {
      const img = getImage(src);
      const tex = new THREE.Texture(img.img); tex.colorSpace = linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; tex.anisotropy = 8;
      e = { tex, ready: false };
      e.p = img.p.then(() => { if (img.ready) { e.ready = true; tex.needsUpdate = true; } });
    }
    texCache.set(key, e);
  }
  return e;
}

function disposeObj(o) {
  o.traverse((n) => {
    if (n.geometry) n.geometry.dispose();
    if (n.material) [].concat(n.material).forEach((m) => m.dispose());
  });
}

function sigOf(l) {
  if (l.type === 'mesh') return 'mesh:' + l.props.shape + (l.props.shape === 'text3d' ? '|' + l.props.text3d + '|' + l.props.depth3d : '');
  if (l.type === 'model') return 'model:' + (l.props.src || '').length + ':' + (l.props.src || '').slice(-24);
  if (l.type === 'light') return 'light:' + l.props.kind;
  return l.type;
}

function build3D(l) {
  let obj, extra = {};
  if (l.type === 'mesh') {
    const mat = new THREE.MeshPhysicalMaterial({ color: l.props.color });
    obj = new THREE.Mesh(geometryFor(l.props.shape, l), mat);
    if (l.props.shape === 'plane') mat.side = THREE.DoubleSide;
  } else if (l.type === 'group') {
    obj = new THREE.Group();
  } else if (l.type === 'model') {
    obj = new THREE.Group();
    const inner = new THREE.Group();
    obj.add(inner);
    extra.inner = inner;
    if (l.props.src) {
      extra.ready = loadModel(l.props.src).then((gltf) => {
        const m = skeletonClone(gltf.scene);
        m.traverse((n) => {
          if (n.isMesh) {
            n.castShadow = true; n.receiveShadow = true;
            n.material = [].concat(n.material).map((x) => { const c = x.clone(); c.userData.baseOpacity = x.opacity; c.userData.baseTransparent = x.transparent; return c; });
            if (n.material.length === 1) n.material = n.material[0];
          }
        });
        const box = new THREE.Box3().setFromObject(m);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        m.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));
        inner.add(m);
        extra.natural = Math.max(size.x, size.y, size.z) || 1;
        if (gltf.animations && gltf.animations.length) { extra.mixer = new THREE.AnimationMixer(m); extra.clips = gltf.animations; }
        state.dirty = true;
      }).catch(() => {});
    }
  } else if (l.type === 'light') {
    const k = l.props.kind;
    if (k === 'directional') { obj = new THREE.DirectionalLight(); obj.shadow.mapSize.set(2048, 2048); Object.assign(obj.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 40 }); obj.shadow.bias = -0.0004; obj.shadow.normalBias = 0.02; scene3.add(obj.target); }
    else if (k === 'point') { obj = new THREE.PointLight(); obj.decay = 2; obj.shadow.mapSize.set(1024, 1024); }
    else if (k === 'spot') { obj = new THREE.SpotLight(); obj.penumbra = 0.6; obj.decay = 2; obj.shadow.mapSize.set(2048, 2048); obj.shadow.bias = -0.0004; scene3.add(obj.target); }
    else if (k === 'rectArea') obj = new THREE.RectAreaLight();
    else if (k === 'hemisphere') obj = new THREE.HemisphereLight();
    else obj = new THREE.AmbientLight();
  }
  obj.userData.layerId = l.id;
  scene3.add(obj);
  return { sig: sigOf(l), obj, ...extra };
}

function sync3D() {
  const live = new Set();
  for (const l of S.layers) {
    if (!IS3D(l)) continue;
    live.add(l.id);
    const cur = objs.get(l.id);
    if (cur && cur.sig === sigOf(l)) continue;
    if (cur) { if (gizmo.object === cur.obj) gizmo.detach(); cur.obj.removeFromParent(); if (cur.obj.target) cur.obj.target.removeFromParent(); disposeObj(cur.obj); }
    objs.set(l.id, build3D(l));
  }
  for (const [id, o] of objs) if (!live.has(id)) { if (gizmo.object === o.obj) gizmo.detach(); o.obj.removeFromParent(); if (o.obj.target) o.obj.target.removeFromParent(); disposeObj(o.obj); objs.delete(id); }
  // Parenting: attach each 3D object to its parent's object (no cycles).
  for (const l of S.layers) {
    if (!IS3D(l)) continue;
    const o = objs.get(l.id);
    let want = scene3;
    const pid = l.props.parent;
    if (pid && pid !== l.id) {
      const po = objs.get(pid);
      let ok = !!po, cur = po && po.obj;
      while (ok && cur) { if (cur === o.obj) ok = false; cur = cur.parent; }
      if (ok) want = po.obj;
    }
    if (o.obj.parent !== want) want.add(o.obj);
  }
}

function hash01(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }

/* Procedural motion layered on top of keyed transforms (spin, float). */
function motionOffsets(l, t) {
  const life = t - (l.start || 0), fl = l.props.float || 0, ph = hash01(l.id) * 6.28, spin = l.props.spin || [0, 0, 0];
  return {
    dy: Math.sin(t * 1.7 + ph) * 0.16 * fl,
    r: [spin[0] * life + Math.sin(t * 1.1 + ph) * 6 * fl, spin[1] * life, spin[2] * life + Math.cos(t * 1.3 + ph) * 5 * fl],
  };
}

/* The camera that is shooting at time t: the front-most active camera layer. */
function activeCamLayer(t) {
  const cams = S.layers.filter((l) => l.type === 'camera');
  return cams.find((l) => layerActive(l, t, S)) || cams[0];
}

function apply3D(t) {
  const w = S.world;
  renderer.toneMappingExposure = w.exposure;
  renderer.toneMapping = TONEMAPS[w.toneMapping] ?? THREE.ACESFilmicToneMapping;
  const envs = currentEnv();
  scene3.environment = envs.env;
  scene3.fog = w.fog ? new THREE.Fog(w.fogColor, w.fogNear, w.fogFar) : null;
  floor.material = w.floorStyle === 'solid' ? floorSolid : floorShadow;
  floorSolid.color.set(w.floorColor);
  floorShadow.opacity = w.floorShadow;
  for (const l of S.layers) {
    if (!IS3D(l)) continue;
    const o = objs.get(l.id);
    if (!o) continue;
    const obj = o.obj;
    const on = layerActive(l, t, S);
    obj.userData.active = on;
    const v = (p) => valueAt(l, p, t);
    const life = t - (l.start || 0);
    if (l.type === 'light') {
      obj.visible = on;
      if (!on) continue;
      obj.color.set(v('color'));
      obj.intensity = v('intensity');
      if (obj.groundColor) obj.groundColor.set(l.props.groundColor);
      if (state.gizmoDragging !== l.id && l.props.kind !== 'ambient' && l.props.kind !== 'hemisphere') obj.position.fromArray(v('position'));
      if (obj.target) obj.target.position.fromArray(l.props.target || [0, 0, 0]);
      if (l.props.kind === 'spot') obj.angle = clamp(l.props.angle, 1, 89) * DEG;
      if (l.props.kind === 'rectArea') {
        obj.width = Math.max(0.01, v('width') || 4); obj.height = Math.max(0.01, v('height') || 4);
        obj.updateWorldMatrix(true, false);
        obj.lookAt(new THREE.Vector3().fromArray(l.props.target || [0, 0, 0]));
        continue;
      }
      if ('castShadow' in obj && l.props.kind !== 'ambient' && l.props.kind !== 'hemisphere') obj.castShadow = !!l.props.castShadow;
      if (obj.shadow) {
        const sh = obj.shadow, kind = l.props.kind, soft = clamp(+w.shadowSoftness || 0);
        if (kind !== 'point') {
          const res = clamp(Math.round(+l.props.shadowRes || 2048), 256, 4096);
          if (sh.mapSize.x !== res) { sh.mapSize.set(res, res); if (sh.map) { sh.map.dispose(); sh.map = null; } }
        }
        if (kind === 'directional') {
          const sz = Math.max(0.5, +l.props.shadowSize || 9), c = sh.camera;
          if (c.right !== sz) { c.left = -sz; c.right = sz; c.top = sz; c.bottom = -sz; c.far = sz > 9 ? Math.max(40, sz * 6) : 40; c.updateProjectionMatrix(); }
        }
        if (w.softShadows && kind === 'directional') {
          // penumbra radius (texels) per unit of normalised depth gap: depth range x tan(light half-angle) / texel size
          const c = sh.camera, texel = (c.right - c.left) / sh.mapSize.x;
          sh.radius = 64 + clamp((c.far - c.near) * (0.004 + soft * soft * 0.25) / texel, 1, 8000);
        } else if (w.softShadows && kind === 'spot') sh.radius = 8192 + 1.25 + soft * 14 * (sh.mapSize.x / 2048);
        else sh.radius = 1 + w.shadowSoftness * 8;
      }
      continue;
    }
    if (state.gizmoDragging !== l.id) {
      const pos = v('position'), rot = v('rotation'), sc = v('scale');
      const mo = motionOffsets(l, t);
      obj.position.set(pos[0], pos[1] + mo.dy, pos[2]);
      obj.rotation.set((rot[0] + mo.r[0]) * DEG, (rot[1] + mo.r[1]) * DEG, (rot[2] + mo.r[2]) * DEG);
      obj.scale.fromArray(sc.map((x) => Math.abs(x) < 1e-4 ? 1e-4 : x));
    }
    if (l.type === 'group') continue;
    const op = v('opacity');
    const envI = w.envIntensity ?? 1;
    if (l.type === 'mesh') {
      const m = obj.material;
      const te = l.props.texture ? getTexture(l.props.texture) : null;
      const map = te && te.ready ? te.tex : null;
      if (m.map !== map) { m.map = map; m.needsUpdate = true; }
      const rep = l.props.textureRepeat || 1;
      const setRep = (tx) => { tx.wrapS = tx.wrapT = rep === 1 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; tx.repeat.set(rep, rep); };
      if (map) setRep(map);
      // extra PBR map slots (data maps are read as linear; the emissive map is colour)
      for (const [slot, prop, linear] of MAP_SLOTS) {
        const e2 = l.props[prop] ? getTexture(l.props[prop], linear) : null;
        const tx = e2 && e2.ready ? e2.tex : null;
        if (m[slot] !== tx) { m[slot] = tx; m.needsUpdate = true; }
        if (tx) setRep(tx);
      }
      const ns = l.props.normalScale ?? 1; m.normalScale.set(ns, ns);
      m.aoMapIntensity = l.props.aoMapIntensity ?? 1;
      m.color.set(v('color'));
      m.metalness = v('metalness'); m.roughness = v('roughness');
      m.clearcoat = l.props.clearcoat || 0; m.clearcoatRoughness = l.props.clearcoatRoughness ?? 0.15;
      const sheen = l.props.sheen || 0;
      if ((m.sheen > 0) !== (sheen > 0)) m.needsUpdate = true;
      m.sheen = sheen; m.sheenColor.set(l.props.sheenColor || '#ffffff'); m.sheenRoughness = l.props.sheenRoughness ?? 0.6;
      m.transmission = l.props.transmission || 0; m.thickness = m.transmission ? 0.8 : 0; m.ior = 1.5;
      m.emissive.set(v('emissive')); m.emissiveIntensity = v('emissiveIntensity');
      m.envMapIntensity = envI;
      m.opacity = op; m.transparent = op < 1; m.depthWrite = op > 0.99;
      m.wireframe = !!l.props.wireframe;
      obj.castShadow = !!l.props.castShadow && op > 0.2; obj.receiveShadow = !!l.props.receiveShadow;
    } else if (l.type === 'model' && o.inner) {
      const fit = l.props.fitSize > 0 && o.natural ? l.props.fitSize / o.natural : 1;
      o.inner.scale.setScalar(fit);
      obj.traverse((n) => {
        if (!n.isMesh) return;
        n.castShadow = !!l.props.castShadow;
        for (const m of [].concat(n.material)) {
          const bo = m.userData.baseOpacity ?? 1;
          m.opacity = bo * op; m.transparent = !!m.userData.baseTransparent || op < 1;
          if ('envMapIntensity' in m) m.envMapIntensity = envI;
        }
      });
      if (o.mixer && o.clips) {
        const ci = Math.round(l.props.animClip);
        o.mixer.stopAllAction();
        if (ci >= 0 && o.clips[ci]) { const a = o.mixer.clipAction(o.clips[ci]); a.play(); o.mixer.setTime(Math.max(0, life) % Math.max(0.01, o.clips[ci].duration)); }
      }
    }
  }
  // Shot camera
  const cam = activeCamLayer(t);
  const cv = (p) => valueAt(cam, p, t);
  const pos = new THREE.Vector3().fromArray(cv('position'));
  const tgt = new THREE.Vector3().fromArray(cv('target'));
  if (cam.props.orbit) { const a = cam.props.orbit * DEG * t; pos.sub(tgt).applyAxisAngle(new THREE.Vector3(0, 1, 0), a).add(tgt); }
  const sh = cv('shake') || 0;
  if (sh) {
    const n = (f, o) => Math.sin(t * f + o) * 0.6 + Math.sin(t * f * 2.31 + o * 1.7) * 0.4;
    pos.add(new THREE.Vector3(n(1.3, 1), n(1.7, 2), n(0.9, 3)).multiplyScalar(0.07 * sh));
    tgt.add(new THREE.Vector3(n(1.1, 4), n(1.5, 5), 0).multiplyScalar(0.05 * sh));
  }
  shotCam.position.copy(pos);
  shotCam.up.set(0, 1, 0);
  shotCam.lookAt(tgt);
  shotCam.rotateZ((cv('roll') || 0) * DEG);
  // Lens: focal length in mm on a sensor measured along the longer frame side (Blender's convention) overrides fov.
  const aspect = S.width / S.height;
  const sensor = Math.max(1, +cam.props.sensor || 36), sensorV = aspect >= 1 ? sensor / aspect : sensor;
  const fl = +cv('focalLength') || 0;
  shotCam.fov = fl > 0 ? clamp(2 * Math.atan(sensorV / 2 / fl) / DEG, 1, 170) : cv('fov');
  shotCam.aspect = aspect;
  shotCam.updateProjectionMatrix();
  freeCam.aspect = S.width / S.height;
  freeCam.updateProjectionMatrix();
  // Depth of field: fstop > 0 gives a physical circle of confusion; otherwise the 0-1 "blur amount" as before.
  let aperture = cv('aperture'), maxRk = 0.022;
  const focus = cv('focus'), fstop = +cv('fstop') || 0;
  if (fstop > 0) {
    const mmPerUnit = Math.max(1e-6, +w.unitMeters || 1) * 1000;
    const f = (fl > 0 ? fl : (sensorV / 2) / Math.tan(shotCam.fov * DEG / 2)) / mmPerUnit;   // focal length in world units
    const s = Math.max(focus, f * 1.05);
    const cocRadiusPx = (f * f / (fstop * (s - f))) * mmPerUnit / sensor * Math.max(S.width, S.height) / 2;   // blur radius at infinity
    maxRk = 0.04;
    aperture = cocRadiusPx / (2 * maxRk * Math.min(S.width, S.height));
  }
  return { cam, dof: !!cam.props.dof && aperture > 0.001, focus, aperture, maxRk, envBg: envs.bg, envRot: envs.rot || 0 };
}
const MAP_SLOTS = [['normalMap', 'normalMap', true], ['roughnessMap', 'roughnessMap', true], ['metalnessMap', 'metalnessMap', true], ['emissiveMap', 'emissiveMap', false], ['aoMap', 'aoMap', true]];

/* ================= GL passes: depth of field and finishing ================= */
const quadGeo = new THREE.PlaneGeometry(2, 2);
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postScene = new THREE.Scene();
const quad = new THREE.Mesh(quadGeo);
quad.frustumCulled = false;
postScene.add(quad);
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
function runPass(mat, target) {
  quad.material = mat;
  renderer.setRenderTarget(target || null);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(postScene, postCam);
  renderer.setRenderTarget(null);
}

let dofRT = null;
/* linear = false: the original single-pass depth of field (tone maps and writes the display frame).
   linear = true: the same blur as a stage of the HDR run path; it writes premultiplied scene-linear colour. */
const mkDofMat = (linear) => new THREE.ShaderMaterial({
  uniforms: { tColor: { value: null }, tDepth: { value: null }, cameraNear: { value: 0.05 }, cameraFar: { value: 500 }, focus: { value: 8 }, aperture: { value: 0.4 }, maxRk: { value: 0.022 }, resolution: { value: new THREE.Vector2(1, 1) } },
  vertexShader: VERT,
  fragmentShader: `
    #include <packing>
    uniform sampler2D tColor; uniform sampler2D tDepth;
    uniform float cameraNear, cameraFar, focus, aperture, maxRk; uniform vec2 resolution;
    varying vec2 vUv;
    float viewDist(vec2 uv){ return -perspectiveDepthToViewZ(${linear ? 'textureLod(tDepth, uv, 0.0)' : 'texture2D(tDepth, uv)'}.x, cameraNear, cameraFar); }
    float coc(float z){ return clamp(abs(z - focus) / max(z, 0.05) * aperture * 2.0, 0.0, 1.0); }
    void main(){
      float maxR = maxRk * min(resolution.x, resolution.y);
      float c = coc(viewDist(vUv)) * maxR;
      vec4 sum = texture2D(tColor, vUv); float wsum = 1.0;
      if (c > 0.5) {
        for (int i = 1; i < 64; i++) {
          float fi = float(i);
          float r = sqrt(fi / 64.0) * c;
          float a = fi * 2.39996323${linear ? ' + 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))' : ''};
          vec2 uv2 = vUv + vec2(cos(a), sin(a)) * r / resolution;
          float c2 = coc(viewDist(uv2)) * maxR;
          float w = c2 >= r * 0.8 ? 1.0 : 0.12;
          sum += ${linear ? 'textureLod(tColor, uv2, 0.0)' : 'texture2D(tColor, uv2)'} * w; wsum += w;
        }
      }
      vec4 col = sum / wsum;
      ${linear ? 'gl_FragColor = col;' : `float a = col.a;
      gl_FragColor = vec4(a > 0.0001 ? col.rgb / a : vec3(0.0), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb *= gl_FragColor.a;`}
    }`,
  transparent: !linear, depthTest: false, depthWrite: false, toneMapped: !linear,
});
const dofMat = mkDofMat(false), dofLinMat = mkDofMat(true);

/* ---- HDR run path: ambient occlusion, HDR bloom and the single tone-mapping resolve ----
   Used when a scene asks for AO or HDR bloom, or needs depth of field together with glass or an HDRI background.
   The 3D run is rendered to a half-float scene-linear target; every stage below works on linear light and the
   resolve pass tone maps exactly once. (The 2D compositor and the grade/LUT after it stay display-referred.) */
let hdrA = null, hdrB = null, aoA = null, aoB = null;
function ensureHdrRTs(W, H) {
  if (hdrA && hdrA.width === W && hdrA.height === H) return;
  for (const r of [hdrA, hdrB, aoA, aoB]) r && r.dispose();
  const o = { type: THREE.HalfFloatType, depthBuffer: false };
  hdrA = new THREE.WebGLRenderTarget(W, H, o); hdrB = new THREE.WebGLRenderTarget(W, H, o);
  const hw = Math.max(2, Math.round(W / 2)), hh = Math.max(2, Math.round(H / 2));
  aoA = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false }); aoB = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false });
}
// Scalable ambient obscurance from the depth buffer alone (normals are rebuilt from depth), at half resolution.
const aoMat = new THREE.ShaderMaterial({
  uniforms: { tDepth: { value: null }, projInv: { value: new THREE.Matrix4() }, res: { value: new THREE.Vector2(1, 1) }, radius: { value: 0.5 }, intensity: { value: 1 }, projScale: { value: 1 } },
  vertexShader: VERT, toneMapped: false, depthTest: false, depthWrite: false,
  fragmentShader: `
    uniform sampler2D tDepth; uniform mat4 projInv; uniform vec2 res; uniform float radius, intensity, projScale;
    varying vec2 vUv;
    vec3 vp(vec2 uv){ float d = textureLod(tDepth, uv, 0.0).x; vec4 v = projInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
    void main(){
      if (texture2D(tDepth, vUv).x >= 0.999999) { gl_FragColor = vec4(1.0); return; }
      vec2 px = 1.0 / res;
      vec3 P = vp(vUv);
      vec3 pl = vp(vUv - vec2(px.x, 0.0)), pr = vp(vUv + vec2(px.x, 0.0)), pd = vp(vUv - vec2(0.0, px.y)), pu = vp(vUv + vec2(0.0, px.y));
      vec3 dx = abs(pl.z - P.z) < abs(pr.z - P.z) ? P - pl : pr - P;
      vec3 dy = abs(pd.z - P.z) < abs(pu.z - P.z) ? P - pd : pu - P;
      vec3 N = normalize(cross(dx, dy));
      float rpx = clamp(radius * projScale / max(-P.z, 0.01), 4.0, 0.15 * res.y);
      float ang = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float r2 = radius * radius, sum = 0.0;
      for (int i = 0; i < 16; i++) {
        float fi = float(i) + 0.5;
        float th = fi * 2.39996323 + ang;
        vec3 v = vp(vUv + vec2(cos(th), sin(th)) * (fi / 16.0) * rpx * px) - P;
        float vv = dot(v, v), vn = dot(v, N) - 0.02 * radius - 0.0015 * -P.z;
        float f = max(r2 - vv, 0.0);
        sum += f * f * f * max(vn / (vv + 0.0001 * r2), 0.0);
      }
      float ao = max(0.0, 1.0 - intensity * 5.0 * radius / (16.0 * r2 * r2 * r2) * sum);
      gl_FragColor = vec4(vec3(ao), 1.0);
    }`,
});
const aoBlurMat = new THREE.ShaderMaterial({
  uniforms: { tIn: { value: null }, tDepth: { value: null }, dir: { value: new THREE.Vector2(1, 0) }, res: { value: new THREE.Vector2(1, 1) }, cameraNear: { value: 0.05 }, cameraFar: { value: 500 } },
  vertexShader: VERT, toneMapped: false, depthTest: false, depthWrite: false,
  fragmentShader: `
    #include <packing>
    uniform sampler2D tIn; uniform sampler2D tDepth; uniform vec2 dir, res; uniform float cameraNear, cameraFar; varying vec2 vUv;
    float zAt(vec2 uv){ return -perspectiveDepthToViewZ(textureLod(tDepth, uv, 0.0).x, cameraNear, cameraFar); }
    void main(){
      float z0 = zAt(vUv), s = 0.0, ws = 0.0;
      for (int i = -5; i <= 5; i++) {
        float f = float(i); vec2 uv = vUv + dir * f * 1.5 / res;
        float w = exp(-f * f / 12.0) * max(0.0, 1.0 - abs(zAt(uv) - z0) / (0.03 * z0 + 0.01));
        s += textureLod(tIn, uv, 0.0).r * w; ws += w;
      }
      gl_FragColor = vec4(vec3(ws > 0.0 ? s / ws : texture2D(tIn, vUv).r), 1.0);
    }`,
});
// AO darkens colour; on see-through pixels (the shadow-catcher floor) it adds coverage instead, like a shadow.
const aoApplyMat = new THREE.ShaderMaterial({
  uniforms: { tColor: { value: null }, tAO: { value: null } }, vertexShader: VERT, toneMapped: false, depthTest: false, depthWrite: false,
  fragmentShader: `uniform sampler2D tColor; uniform sampler2D tAO; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tColor, vUv); float ao = texture2D(tAO, vUv).r; gl_FragColor = vec4(c.rgb * ao, c.a + (1.0 - c.a) * (1.0 - ao)); }`,
});
const brightHdrMat = new THREE.ShaderMaterial({
  uniforms: { tIn: { value: null }, threshold: { value: 1 } }, vertexShader: VERT, toneMapped: false, depthTest: false, depthWrite: false,
  fragmentShader: `uniform sampler2D tIn; uniform float threshold; varying vec2 vUv;
    void main(){ vec3 c = min(texture2D(tIn, vUv).rgb, vec3(64.0)); float l = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c * (max(l - threshold, 0.0) / max(l, 0.0001)), 1.0); }`,
});
const resolveMat = new THREE.ShaderMaterial({
  uniforms: { tColor: { value: null }, tBloom: { value: null }, bloom: { value: 0 } }, vertexShader: VERT,
  fragmentShader: `uniform sampler2D tColor; uniform sampler2D tBloom; uniform float bloom; varying vec2 vUv;
    void main(){
      vec4 col = texture2D(tColor, vUv);
      vec3 rgb = col.rgb; float a = col.a;
      if (bloom > 0.0) { vec3 b = texture2D(tBloom, vUv).rgb * bloom; rgb += b; a = max(a, clamp(max(b.r, max(b.g, b.b)), 0.0, 1.0)); }
      gl_FragColor = vec4(a > 0.0001 ? rgb / a : vec3(0.0), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb *= gl_FragColor.a;
    }`,
  transparent: false, depthTest: false, depthWrite: false, toneMapped: true,
});
function ensureDofRT(W, H) {
  if (dofRT && dofRT.width === W && dofRT.height === H) return dofRT;
  if (dofRT) dofRT.dispose();
  dofRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(W, H) });
  return dofRT;
}

// Finishing chain: bright pass -> separable blur (bloom) -> grade/LUT/CA/grain composite.
const compTex = new THREE.CanvasTexture(comp);
compTex.colorSpace = THREE.NoColorSpace; compTex.premultiplyAlpha = false; compTex.generateMipmaps = false; compTex.minFilter = THREE.LinearFilter;
let rtBloomA = null, rtBloomB = null;
function ensureBloomRT(W, H, div = 2) {
  const w = Math.max(2, Math.round(W / div)), h = Math.max(2, Math.round(H / div));
  if (rtBloomA && rtBloomA.width === w && rtBloomA.height === h) return;
  rtBloomA && rtBloomA.dispose(); rtBloomB && rtBloomB.dispose();
  rtBloomA = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
  rtBloomB = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
}
const brightMat = new THREE.ShaderMaterial({
  uniforms: { tIn: { value: null }, threshold: { value: 0.75 } }, vertexShader: VERT, toneMapped: false, depthTest: false,
  fragmentShader: `uniform sampler2D tIn; uniform float threshold; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tIn, vUv); float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      float k = smoothstep(threshold, min(1.0, threshold + 0.25), l); gl_FragColor = vec4(c.rgb * k * c.a, 1.0); }`,
});
const blurMat = new THREE.ShaderMaterial({
  uniforms: { tIn: { value: null }, dir: { value: new THREE.Vector2(1, 0) }, res: { value: new THREE.Vector2(1, 1) }, radius: { value: 1 } }, vertexShader: VERT, toneMapped: false, depthTest: false,
  fragmentShader: `uniform sampler2D tIn; uniform vec2 dir; uniform vec2 res; uniform float radius; varying vec2 vUv;
    void main(){ vec3 s = vec3(0.0); float ws = 0.0;
      for (int i = -12; i <= 12; i++) { float f = float(i); float w = exp(-f * f / 50.0); s += texture2D(tIn, vUv + dir * f * radius / res).rgb * w; ws += w; }
      gl_FragColor = vec4(s / ws, 1.0); }`,
});
let lutTex = null, lutSrc = null, lutSize = 2;
const identityLut = (() => { const d = new Uint8Array(2 * 2 * 2 * 4); let i = 0; for (let b = 0; b < 2; b++) for (let g = 0; g < 2; g++) for (let r = 0; r < 2; r++) { d[i++] = r * 255; d[i++] = g * 255; d[i++] = b * 255; d[i++] = 255; } const t = new THREE.Data3DTexture(d, 2, 2, 2); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
async function loadLut(src) {
  const txt = new TextDecoder().decode(await srcToArrayBuffer(src));
  let n = 0; const vals = [];
  for (const line of txt.split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    const m = s.match(/^LUT_3D_SIZE\s+(\d+)/i); if (m) { n = +m[1]; continue; }
    if (/^[A-Z_]/i.test(s)) continue;
    const p = s.split(/\s+/).map(Number); if (p.length >= 3 && p.every(isFinite)) vals.push(p[0], p[1], p[2]);
  }
  if (!n || vals.length < n * n * n * 3) throw new Error('not a 3D .cube LUT');
  const d = new Uint8Array(n * n * n * 4);
  for (let i = 0; i < n * n * n; i++) { d[i * 4] = clamp(vals[i * 3]) * 255; d[i * 4 + 1] = clamp(vals[i * 3 + 1]) * 255; d[i * 4 + 2] = clamp(vals[i * 3 + 2]) * 255; d[i * 4 + 3] = 255; }
  const t = new THREE.Data3DTexture(d, n, n, n); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  return { t, n };
}
let lutPromise = null;
function currentLut() {
  const src = S.grade.lut;
  if (!src) return { t: identityLut, n: 2, on: false };
  if (lutSrc !== src) {
    lutSrc = src; lutTex = null;
    lutPromise = loadLut(src).then((r) => { if (lutSrc === src) { lutTex = r.t; lutSize = r.n; state.dirty = true; } }).catch(() => assetError(src, 'LUT (.cube)'));
  }
  return lutTex ? { t: lutTex, n: lutSize, on: true } : { t: identityLut, n: 2, on: false };
}
/* Film finishing. Everything here is off by default: with the default grade the picture is bit-identical to before. */
const filmUniforms = () => ({
  filmOn: { value: 0 }, lift: { value: new THREE.Vector3() }, gammaInv: { value: new THREE.Vector3(1, 1, 1) }, gain: { value: new THREE.Vector3(1, 1, 1) },
  shadowTint: { value: new THREE.Vector3(0.5, 0.5, 0.5) }, highlightTint: { value: new THREE.Vector3(0.5, 0.5, 0.5) }, splitTone: { value: 0 }, film: { value: 0 },
  halation: { value: 0 }, streak: { value: 0 }, tStreak: { value: null }, streakColor: { value: new THREE.Vector3(0.35, 0.63, 1) }, distortion: { value: 0 }, edgeBlur: { value: 0 },
  weaveUv: { value: new THREE.Vector3(0, 0, 1) }, flick: { value: 1 }, grainSize: { value: 1 }, barX: { value: 0 }, barY: { value: 0 },
  leak: { value: 0 }, leakColor: { value: new THREE.Vector3(1, 0.5, 0.2) }, haze: { value: 0 }, hazeColor: { value: new THREE.Vector3(0.8, 0.84, 0.9) }, blinds: { value: 0 }, clock: { value: 0 },
});
const FILM_GLSL = `
    uniform float filmOn, splitTone, film, halation, streak, distortion, edgeBlur, flick, grainSize, barX, barY, leak, haze, blinds, clock;
    uniform vec3 lift, gammaInv, gain, shadowTint, highlightTint, streakColor, weaveUv, leakColor, hazeColor; uniform sampler2D tStreak;
    vec2 filmWarp(vec2 uv) {
      if (filmOn < 0.5) return uv;
      vec2 p = (uv - 0.5) / weaveUv.z + weaveUv.xy;
      if (distortion != 0.0) { vec2 q = p * vec2(res.x / max(res.x, res.y), res.y / max(res.x, res.y)) * 2.0; float r = dot(q, q); p *= (1.0 + distortion * r) / (1.0 + max(distortion, 0.0) * 2.0); }
      return p + 0.5;
    }
    vec4 filmEdge(vec2 uv, vec4 base) {
      float m = smoothstep(0.28, 0.72, length((uv - 0.5) * vec2(1.0, 0.92))) * edgeBlur;
      if (m < 0.01) return base;
      vec4 s = base; float ws = 1.0;
      for (int i = 0; i < 20; i++) { float fi = float(i) + 0.5, th = fi * 2.39996323; s += texture2D(tIn, uv + vec2(cos(th), sin(th)) * sqrt(fi / 20.0) * m * 0.014 * vec2(res.y / res.x, 1.0)); ws += 1.0; }
      return s / ws;
    }
    vec3 filmColor(vec3 c, vec2 uv) {
      if (haze > 0.0) { float h = haze * (0.35 + 0.65 * smoothstep(0.0, 0.75, uv.y)); c = 1.0 - (1.0 - clamp(c, 0.0, 1.0)) * (1.0 - hazeColor * h * 0.55); }
      if (blinds > 0.0) { float b = sin((uv.y * 1.15 + uv.x * 0.22) * 62.0); c *= 1.0 - blinds * 0.62 * smoothstep(-0.25, 0.35, b) * smoothstep(1.25, 0.2, uv.x + 0.15); }
      if (halation > 0.0) { vec3 h = texture2D(tBloom, uv).rgb * vec3(1.0, 0.28, 0.1) * halation * 1.5; c = 1.0 - (1.0 - clamp(c, 0.0, 1.0)) * (1.0 - clamp(h, 0.0, 1.0)); }
      if (streak > 0.0) { vec3 k = texture2D(tStreak, uv).rgb; c = 1.0 - (1.0 - clamp(c, 0.0, 1.0)) * (1.0 - clamp(dot(k, vec3(0.333)) * streakColor * streak * 2.6, 0.0, 1.0)); }
      if (leak > 0.0) { float e = pow(clamp(1.0 - uv.x * 1.35 + 0.25 * sin(uv.y * 3.1 + clock * 0.9), 0.0, 1.0), 2.2) * (0.72 + 0.28 * sin(clock * 1.7)); c = 1.0 - (1.0 - clamp(c, 0.0, 1.0)) * (1.0 - clamp(leakColor * e * leak * 1.2, 0.0, 1.0)); }
      c = max(c, 0.0);
      c = pow(clamp(c * gain + lift * (1.0 - c), 0.0, 4.0), gammaInv);
      if (splitTone > 0.0) { float l = dot(clamp(c, 0.0, 1.0), vec3(0.2126, 0.7152, 0.0722)); vec3 sh = (shadowTint - dot(shadowTint, vec3(0.2126, 0.7152, 0.0722))), hi = (highlightTint - dot(highlightTint, vec3(0.2126, 0.7152, 0.0722)));
        c += (sh * (1.0 - smoothstep(0.0, 0.62, l)) * (0.25 + l * 1.5) + hi * smoothstep(0.18, 0.5, l) * (1.0 - 0.8 * smoothstep(0.58, 0.88, l))) * splitTone; }
      if (film > 0.0) { vec3 x = max(c, 0.0); vec3 f = (x * (x * 1.18 + 0.30)) / (x * (x * 1.03 + 0.26) + 0.135); f = f / ((1.18 + 0.30) / (1.03 + 0.26 + 0.135)); f = f * 0.965 + 0.012; c = mix(c, f, film * 0.6); }
      return c;
    }`;
const streakMat = new THREE.ShaderMaterial({
  uniforms: { tIn: { value: null }, step1: { value: 0.001 } }, vertexShader: VERT, toneMapped: false, depthTest: false,
  fragmentShader: `uniform sampler2D tIn; uniform float step1; varying vec2 vUv;
    void main(){ vec3 s = vec3(0.0); float ws = 0.0; for (int i = -16; i <= 16; i++) { float f = float(i), w = exp(-abs(f) * 0.16); s += texture2D(tIn, vUv + vec2(f * step1, 0.0)).rgb * w; ws += w; } gl_FragColor = vec4(s / ws, 1.0); }`,
});
let rtStreakA = null, rtStreakB = null;
/* The grade in force at time t: scene.grade, or the shot's own look, blended across a transition. */
function gradeAt(t) {
  const L = S.looks;
  if (!L || !L.length) return S.grade;
  const pick = (x) => { const k = L.find((q) => x >= q.t - 1e-6 && x < q.end - 1e-6); return k ? { ...S.grade, ...k.grade } : S.grade; };
  const tr = activeTransition(t);
  if (!tr) return pick(t);
  const a = pick(tr.t - 1e-3), b = pick(tr.t + 1e-3), k = EASE.inOut(clamp((t - (tr.t - tr.dur / 2)) / tr.dur)), out = { ...a };
  for (const f of Object.keys(b)) {
    if (typeof b[f] === 'number' && typeof a[f] === 'number') out[f] = f === 'grainSize' || f === 'letterbox' ? (k < 0.5 ? a[f] : b[f]) : a[f] + (b[f] - a[f]) * k;
    else if (Array.isArray(b[f]) && Array.isArray(a[f])) out[f] = a[f].map((x, i) => x + (b[f][i] - x) * k);
    else out[f] = k < 0.5 ? a[f] : b[f];
  }
  return out;
}
const vec3Hex = (v, h) => { const [r, g, b] = hexToRgb(isColor(h) ? h : '#808080'); return v.set(r / 255, g / 255, b / 255); };
function filmPost(t, g, W, H) {
  const u = finalMat.uniforms, one = (a, n) => a.every((x) => Math.abs(x - n) < 1e-6);
  const lift = g.lift || [0, 0, 0], gamma = g.gamma || [1, 1, 1], gain = g.gain || [1, 1, 1], fr = Math.round(t * S.fps);
  const target = +g.letterbox || 0, asp = W / H;
  u.barY.value = target > asp ? asp / target / 2 : 0; u.barX.value = target > 0 && target < asp ? target / asp / 2 : 0;
  u.grainSize.value = Math.max(1, (g.grainSize || 1) * (g.grainSize > 1 ? PX() : 1));
  u.edgeBlur.value = g.edgeBlur || 0;
  u.flick.value = g.flicker > 0 ? 1 + (hash01('f' + fr) - 0.5) * 0.09 * g.flicker : 1;
  const on = !!(g.splitTone || g.film || g.halation || g.streak || g.distortion || g.weave || g.leak || g.haze || g.blinds) || !one(lift, 0) || !one(gamma, 1) || !one(gain, 1);
  u.filmOn.value = on ? 1 : 0;
  if (!on) return;
  u.lift.value.fromArray(lift); u.gammaInv.value.set(...gamma.map((x) => 1 / Math.max(0.05, x))); u.gain.value.fromArray(gain);
  vec3Hex(u.shadowTint.value, g.shadowTint); vec3Hex(u.highlightTint.value, g.highlightTint); vec3Hex(u.streakColor.value, g.streakColor); vec3Hex(u.leakColor.value, g.leakColor); vec3Hex(u.hazeColor.value, g.hazeColor);
  for (const k of ['splitTone', 'film', 'halation', 'streak', 'distortion', 'leak', 'haze', 'blinds']) u[k].value = +g[k] || 0;
  u.clock.value = t;
  const w = +g.weave || 0;   // gate weave: the film sits a hair differently in the gate on every frame
  u.weaveUv.value.set((Math.sin(t * 5.3) * 0.6 + (hash01('x' + fr) - 0.5) * 0.7) * w * 0.0011, (Math.sin(t * 3.7 + 1) * 0.6 + (hash01('y' + fr) - 0.5) * 0.9) * w * 0.0011, 1 + w * 0.003);
  if (g.streak > 0) {
    const sw = Math.max(2, Math.round(W / 4)), sh = Math.max(2, Math.round(H / 4));
    if (!rtStreakA || rtStreakA.width !== sw || rtStreakA.height !== sh) {
      if (rtStreakA) { rtStreakA.dispose(); rtStreakB.dispose(); }
      rtStreakA = new THREE.WebGLRenderTarget(sw, sh, { type: THREE.HalfFloatType }); rtStreakB = new THREE.WebGLRenderTarget(sw, sh, { type: THREE.HalfFloatType });
    }
    brightMat.uniforms.tIn.value = compTex; brightMat.uniforms.threshold.value = 0.9; runPass(brightMat, rtStreakA);
    streakMat.uniforms.tIn.value = rtStreakA.texture; streakMat.uniforms.step1.value = 0.0035; runPass(streakMat, rtStreakB);
    streakMat.uniforms.tIn.value = rtStreakB.texture; streakMat.uniforms.step1.value = 0.019; runPass(streakMat, rtStreakA);
    u.tStreak.value = rtStreakA.texture;
  } else u.tStreak.value = compTex;
}

const finalMat = new THREE.ShaderMaterial({
  uniforms: {
    tIn: { value: compTex }, tBloom: { value: null }, tLut: { value: identityLut }, lutSize: { value: 2 }, lutOn: { value: 0 }, lutStrength: { value: 1 },
    res: { value: new THREE.Vector2(1, 1) }, brightness: { value: 1 }, contrast: { value: 1 }, saturation: { value: 1 }, hue: { value: 0 }, temperature: { value: 0 },
    bloom: { value: 0 }, vignette: { value: 0 }, grain: { value: 0 }, seed: { value: 0 }, chromatic: { value: 0 }, sharpen: { value: 0 },
    fade: { value: 0 }, fadeColor: { value: new THREE.Color() }, keepAlpha: { value: 0 },
    ...filmUniforms(),
  },
  vertexShader: VERT, toneMapped: false, depthTest: false, transparent: true,
  fragmentShader: `
    precision highp sampler3D;
    uniform sampler2D tIn; uniform sampler2D tBloom; uniform sampler3D tLut; uniform float lutSize, lutOn, lutStrength;
    uniform vec2 res; uniform float brightness, contrast, saturation, hue, temperature, bloom, vignette, grain, seed, chromatic, sharpen, fade, keepAlpha;
    uniform vec3 fadeColor; varying vec2 vUv;
    ${FILM_GLSL}
    float hash(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    vec3 hueRot(vec3 c, float a){ const mat3 toY = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
      const mat3 toR = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);
      vec3 y = toY * c; float h = atan(y.z, y.y) + a; float ch = length(y.yz); return toR * vec3(y.x, ch * cos(h), ch * sin(h)); }
    void main(){
      vec2 uv = filmWarp(vUv); vec2 d = (uv - 0.5);
      vec4 base = texture2D(tIn, uv);
      if (edgeBlur > 0.0) base = filmEdge(uv, base);
      vec3 c = base.rgb;
      if (chromatic > 0.0) { vec2 o = d * chromatic * 0.012; c.r = texture2D(tIn, uv + o).r; c.b = texture2D(tIn, uv - o).b; }
      if (sharpen > 0.0) { vec2 px = 1.0 / res;
        vec3 n = texture2D(tIn, uv + vec2(px.x, 0.0)).rgb + texture2D(tIn, uv - vec2(px.x, 0.0)).rgb + texture2D(tIn, uv + vec2(0.0, px.y)).rgb + texture2D(tIn, uv - vec2(0.0, px.y)).rgb;
        c += (c * 4.0 - n) * sharpen * 0.5; }
      c *= brightness * flick;
      c = (c - 0.5) * contrast + 0.5;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, saturation);
      if (hue != 0.0) c = hueRot(c, hue);
      c += vec3(temperature, temperature * 0.2, -temperature) * 0.08;
      if (bloom > 0.0) { vec3 b = texture2D(tBloom, uv).rgb * bloom * 1.6; c = 1.0 - (1.0 - clamp(c, 0.0, 1.0)) * (1.0 - clamp(b, 0.0, 1.0)); }
      if (filmOn > 0.5) c = filmColor(c, uv);
      c = clamp(c, 0.0, 1.0);
      if (lutOn > 0.5) { vec3 lc = texture(tLut, c * ((lutSize - 1.0) / lutSize) + 0.5 / lutSize).rgb; c = mix(c, lc, lutStrength); }
      if (vignette > 0.0) { float v = smoothstep(0.35, 0.95, length(d * vec2(res.x / max(res.x, res.y), res.y / max(res.x, res.y)) * 1.6)); c *= 1.0 - v * vignette * 0.85; }
      if (grain > 0.0) {
        if (grainSize <= 1.0) { float g = hash(uv * res + seed) - 0.5; c += g * grain * 0.9; }
        else { vec2 q = vUv * res / grainSize, f = fract(q); f = f * f * (3.0 - 2.0 * f); q = floor(q);
          float g = mix(mix(hash(q + seed), hash(q + vec2(1.0, 0.0) + seed), f.x), mix(hash(q + vec2(0.0, 1.0) + seed), hash(q + vec2(1.0, 1.0) + seed), f.x), f.y) - 0.5;
          float lm = dot(c, vec3(0.2126, 0.7152, 0.0722)); c += g * grain * 1.7 * (0.35 + 0.65 * (1.0 - abs(2.0 * lm - 1.0))); }
      }
      if (barY > 0.0 && abs(vUv.y - 0.5) > barY) c = vec3(0.0);
      if (barX > 0.0 && abs(vUv.x - 0.5) > barX) c = vec3(0.0);
      c = mix(c, fadeColor, fade);
      float a = keepAlpha > 0.5 ? base.a : 1.0;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0) * a, a);
    }`,
});

function postProcess(t) {
  const W = S.width, H = S.height, g = gradeAt(t);
  refreshTex(compTex, comp);
  let bloomTex = null;
  if (g.bloom > 0 || g.halation > 0) {
    const div = g.bloom > 0 ? 2 : 4;   // halation alone is wide and soft: quarter size looks the same and costs a quarter
    ensureBloomRT(W, H, div);
    brightMat.uniforms.tIn.value = compTex; brightMat.uniforms.threshold.value = g.bloom > 0 ? g.bloomThreshold ?? 0.75 : 0.8;
    runPass(brightMat, rtBloomA);
    const r = new THREE.Vector2(rtBloomA.width, rtBloomA.height);
    for (let i = 0; i < 2; i++) {
      blurMat.uniforms.res.value = r; blurMat.uniforms.radius.value = (g.bloomRadius ?? 1) * (i + 1) * 0.9 * PX() * 2 / div;
      blurMat.uniforms.tIn.value = rtBloomA.texture; blurMat.uniforms.dir.value.set(1, 0); runPass(blurMat, rtBloomB);
      blurMat.uniforms.tIn.value = rtBloomB.texture; blurMat.uniforms.dir.value.set(0, 1); runPass(blurMat, rtBloomA);
    }
    bloomTex = rtBloomA.texture;
  }
  filmPost(t, g, W, H);
  const lut = currentLut();
  let fade = 0;
  if (g.fadeIn > 0 && t < g.fadeIn) fade = Math.max(fade, 1 - t / g.fadeIn);
  if (g.fadeOut > 0 && t > S.duration - g.fadeOut) fade = Math.max(fade, 1 - (S.duration - t) / g.fadeOut);
  const u = finalMat.uniforms;
  u.tIn.value = compTex; u.tBloom.value = bloomTex || compTex; u.res.value.set(W, H);
  u.brightness.value = g.brightness; u.contrast.value = g.contrast; u.saturation.value = g.saturation; u.hue.value = (g.hue || 0) * DEG; u.temperature.value = g.temperature || 0;
  u.bloom.value = bloomTex ? g.bloom : 0; u.vignette.value = g.vignette; u.grain.value = g.grain; u.seed.value = (Math.round(t * S.fps) % 997) * 1.37;
  u.chromatic.value = g.chromatic || 0; u.sharpen.value = g.sharpen || 0;
  u.tLut.value = lut.t; u.lutSize.value = lut.n; u.lutOn.value = lut.on ? 1 : 0; u.lutStrength.value = g.lutStrength ?? 1;
  u.fade.value = clamp(fade); u.fadeColor.value.set(g.fadeColor); u.keepAlpha.value = state.transparent ? 1 : 0;
  runPass(finalMat, null);
}

/* ================= 2D assets ================= */
const imgCache = new Map();
function getImage(src) {
  if (!src) return null;
  let e = imgCache.get(src);
  if (!e) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    e = { img, ready: false, p: null };
    e.p = new Promise((res) => { img.onload = () => { e.ready = true; state.dirty = true; res(); }; img.onerror = () => { assetError(src, 'Image'); res(); }; });
    img.src = resolveSrc(src);
    imgCache.set(src, e);
  }
  return e;
}
/* Layer ids are unique per composition, not globally: per-layer caches are keyed by composition scope too. */
function scopeKey() {
  if (S === ROOT) return 'r';
  for (const [k, v] of Object.entries(ROOT.comps || {})) if (v === S) return 'c:' + k;
  return 'x';
}
/* Image sequences: a video layer whose src contains a frame pattern like mf.%04d.png plays PNG/JPG frames. */
const isSeq = (s) => /%0\d+d/.test(s || '');
const seqFrameSrc = (src, n) => src.replace(/%0(\d+)d/, (_, w) => String(n).padStart(+w, '0'));
function seqIndex(l, t) {
  let n = Math.max(0, Math.floor(videoTimeFor(l, t) * (l.props.seqFps || S.fps) + 1e-6));
  if (l.props.seqFrames > 0) n = Math.min(n, l.props.seqFrames - 1);
  return n;
}
function seqFrame(l, t) { return getImage(seqFrameSrc(l.props.src, seqIndex(l, t))); }
const vidCache = new Map();
function getVideo(l) {
  if (isSeq(l.props.src)) return null;
  const key = scopeKey() + '|' + l.id;
  let e = vidCache.get(key);
  if (e && e.src !== l.props.src) { e.v.pause(); e.v.removeAttribute('src'); e.v.load(); vidCache.delete(key); e = null; }
  if (!e && l.props.src) {
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous'; v.playsInline = true; v.preload = 'auto';
    e = { v, src: l.props.src, ready: false, failed: false };
    e.p = new Promise((res) => {
      v.addEventListener('loadeddata', () => { e.ready = true; state.dirty = true; res(); }, { once: true });
      v.addEventListener('error', () => { e.failed = true; assetError(l.props.src, 'Video'); res(); }, { once: true });
    });
    v.addEventListener('seeked', () => { state.dirty = true; });
    v.src = resolveSrc(l.props.src);
    vidCache.set(key, e);
  }
  return e;
}
/* Source time for a clip; keyed speed (ramps) is integrated over the layer's life. */
function videoTimeFor(l, t) {
  const st = l.start || 0, early = t < st && (S.transitions || []).some((x) => x.live);
  const life = early ? t - st : Math.max(0, t - st);   // live transitions keep both shots running through the cut
  const k = l.keys && l.keys.speed;
  if (early) return Math.max(0, (l.props.offset || 0) + life * (k && k.length ? k[0].v : l.props.speed || 1));
  if (!k || !k.length) return (l.props.offset || 0) + life * (l.props.speed || 1);
  let s = 0; const dt = 1 / 240;
  for (let x = 0; x < life; x += dt) s += Math.max(0.01, valueAt(l, 'speed', st + x + Math.min(dt, life - x) / 2)) * Math.min(dt, life - x);
  return (l.props.offset || 0) + s;
}
function seekVideo(v, want, label) {
  return new Promise((res) => {
    if (!v || v.readyState < 1) return res(true);
    const target = Math.min(want, Math.max(0, (v.duration || 1e9) - 0.04));
    if (Math.abs(v.currentTime - target) < 0.004 && v.readyState >= 2) return res(true);
    const done = (ok) => { clearTimeout(to); v.removeEventListener('seeked', onS); res(ok); };
    const onS = () => done(true);
    const to = setTimeout(() => { console.warn('Video seek timed out: ' + label); done(false); }, 8000);
    v.addEventListener('seeked', onS);
    v.currentTime = target;
  });
}

/* Chroma key: knock out a key color from a video frame (CPU, per frame). */
const keyCanvas = mkCanvas(), keyCtx = keyCanvas.getContext('2d', { willReadFrequently: true });
function chromaKeyed(source, sw, sh, keyHex, tol, soft) {
  const maxW = 960, s = Math.min(1, maxW / sw);
  const w = Math.max(1, Math.round(sw * s)), h = Math.max(1, Math.round(sh * s));
  if (keyCanvas.width !== w || keyCanvas.height !== h) { keyCanvas.width = w; keyCanvas.height = h; }
  keyCtx.clearRect(0, 0, w, h);
  keyCtx.drawImage(source, 0, 0, w, h);
  const img = keyCtx.getImageData(0, 0, w, h), d = img.data;
  const [kr, kg, kb] = hexToRgb(keyHex);
  const kY = 0.299 * kr + 0.587 * kg + 0.114 * kb, kCb = kb - kY, kCr = kr - kY;
  const t0 = tol * 180, t1 = t0 + Math.max(1, soft * 180);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const Y = 0.299 * r + 0.587 * g + 0.114 * b;
    const dist = Math.hypot(b - Y - kCb, r - Y - kCr);
    const a = dist <= t0 ? 0 : dist >= t1 ? 1 : (dist - t0) / (t1 - t0);
    if (a < 1) {
      // spill suppression: pull the key channel toward the other two
      if (kg >= kr && kg >= kb) d[i + 1] = Math.min(g, Math.max(r, b));
      else if (kb >= kr) d[i + 2] = Math.min(b, Math.max(r, g));
      d[i + 3] = d[i + 3] * a;
    }
  }
  keyCtx.putImageData(img, 0, 0);
  return keyCanvas;
}

/* ================= 2D drawing ================= */
function fontStr(p, size) { return `${p.italic ? 'italic ' : ''}${p.weight || 400} ${Math.max(1, size)}px "${p.font}", Inter, system-ui, sans-serif`; }

function recordHit(ctx, id, x, y, w, h) {
  if (!hitOn) return;
  const m = ctx.getTransform();
  const pts = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([px, py]) => [m.a * px + m.c * py + m.e, m.b * px + m.d * py + m.f]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  hitBoxes.set(id, { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) });
}

function revealFx(kind, e, W, H, size) {
  // e: 0..1 eased progress into visible. Returns transform pieces.
  const fx = { a: 1, dx: 0, dy: 0, s: 1, blur: 0, wipe: 1, chars: 1 };
  if (e >= 1 || kind === 'none') return fx;
  switch (kind) {
    case 'fade': fx.a = e; break;
    case 'rise': fx.a = e; fx.dy = (1 - e) * size * 0.7; break;
    case 'drop': fx.a = e; fx.dy = -(1 - e) * size * 0.7; break;
    case 'slideLeft': fx.a = e; fx.dx = (1 - e) * W * 0.25; break;
    case 'slideRight': fx.a = e; fx.dx = -(1 - e) * W * 0.25; break;
    case 'pop': fx.a = clamp(e * 3); fx.s = 0.35 + 0.65 * e; break;
    case 'blur': fx.a = e; fx.blur = (1 - e) * 28; fx.s = 1.08 - 0.08 * e; break;
    case 'type': fx.chars = e; break;
    case 'wipe': fx.wipe = e; break;
  }
  return fx;
}
function envelope(l, t) {
  const p = l.props, st = l.start || 0, en = layerEnd(l, S);
  const pin = p.revealDur > 0 && p.reveal !== 'none' ? clamp((t - st) / p.revealDur) : 1;
  const pout = p.exitDur > 0 && p.exit && p.exit !== 'none' && en < S.duration - 1e-3 ? clamp((en - t) / p.exitDur) : 1;
  const eIn = p.reveal === 'pop' ? EASE.back(pin) : EASE.out(pin);
  const eOut = EASE.out(pout);
  return { pin, pout, eIn: pin >= 1 ? 1 : eIn, eOut: pout >= 1 ? 1 : eOut };
}
function combineFx(a, b) { return { a: a.a * b.a, dx: a.dx + b.dx, dy: a.dy + b.dy, s: a.s * b.s, blur: a.blur + b.blur, wipe: Math.min(a.wipe, b.wipe), chars: Math.min(a.chars, b.chars) }; }

function wrapWords(ctx, text, maxW) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = [];
    for (const w of words) {
      const test = line.concat(w).join(' ');
      if (line.length && ctx.measureText(test).width > maxW) { lines.push(line); line = [w]; } else line.push(w);
    }
    lines.push(line);
  }
  return lines;
}
const normWord = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function drawText(ctx, l, t, W, H) {
  const p = l.props, v = (k) => valueAt(l, k, t), k = PX();
  const size = v('size') * k;
  const env = envelope(l, t);
  const perUnit = p.reveal === 'words' || p.reveal === 'chars' || p.reveal === 'charsPop' || p.reveal === 'mask';
  const fx = combineFx(perUnit ? revealFx('none', 1) : revealFx(p.reveal, env.eIn, W, H, size), revealFx(p.exit, env.eOut, W, H, size));
  const A0 = ctx.globalAlpha;
  const alpha = v('opacity') * fx.a;
  if (alpha <= 0.001) return;
  const text = p.uppercase ? String(p.text).toUpperCase() : String(p.text);
  ctx.save();
  ctx.font = fontStr(p, size);
  ctx.letterSpacing = (v('letterSpacing') || 0) * k + 'px';
  const lines = wrapWords(ctx, text, (p.maxWidth || 0.9) * W);
  const lh = size * (p.lineHeight || 1.1);
  const space = ctx.measureText(' ').width;
  const lineW = lines.map((ln) => ln.reduce((n, w) => n + ctx.measureText(w).width, 0) + space * Math.max(0, ln.length - 1));
  const bw = Math.max(1, ...lineW), bh = lh * lines.length;
  const cx = v('x') * W + fx.dx, cy = v('y') * H + fx.dy, sc = v('scale') * fx.s, rot = v('rotation') * DEG;
  ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(sc, sc);
  ctx.globalAlpha = A0 * alpha;
  if (fx.blur > 0.3) ctx.filter = `blur(${(fx.blur * k).toFixed(1)}px)`;
  if (fx.wipe < 1) { ctx.beginPath(); ctx.rect(-bw / 2 - 40, -bh / 2 - 40, (bw + 80) * fx.wipe, bh + 80); ctx.clip(); }
  const pad = (p.bgPad || 0) * k;
  if (p.bg) {
    ctx.save(); ctx.globalAlpha = A0 * alpha * (p.bgOpacity ?? 1); ctx.fillStyle = p.bg;
    ctx.beginPath(); ctx.roundRect(-bw / 2 - pad, -bh / 2 - pad * 0.7, bw + pad * 2, bh + pad * 1.4, (p.bgRadius || 0) * k); ctx.fill(); ctx.restore();
  }
  if (p.glow > 0) { ctx.shadowColor = v('color'); ctx.shadowBlur = 50 * p.glow * k; }
  else if (p.shadow > 0) { ctx.shadowColor = `rgba(0,0,0,${0.35 * p.shadow})`; ctx.shadowBlur = 40 * p.shadow * k; ctx.shadowOffsetY = 10 * p.shadow * k; }
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
  let fill = v('color');
  if (p.color2 && isColor(p.color2)) {
    const a = (p.gradientAngle ?? 90) * DEG, r = Math.hypot(bw, bh) / 2;
    const g = ctx.createLinearGradient(-Math.sin(a) * r, Math.cos(a) * r, Math.sin(a) * r, -Math.cos(a) * r);
    g.addColorStop(0, fill); g.addColorStop(1, p.color2); fill = g;
  }
  const hl = new Set(String(p.highlight || '').split(/[,\s]+/).map(normWord).filter(Boolean));
  const totalChars = text.replace(/\s+/g, '').length;
  let shownChars = Math.floor(totalChars * fx.chars + 1e-6), wi = 0, ci = 0;
  const stagger = p.stagger || 0, rd = Math.max(0.01, p.revealDur || 0.4), st = l.start || 0;
  const paint = (s, x, y, w0, isAccent) => {
    if (p.stroke && p.strokeWidth > 0) { const sb = ctx.shadowBlur; ctx.shadowBlur = 0; ctx.strokeStyle = p.stroke; ctx.lineWidth = p.strokeWidth * 2 * k; ctx.strokeText(s, x, y); ctx.shadowBlur = sb; }
    ctx.fillStyle = isAccent ? p.accentColor : fill;
    ctx.fillText(s, x, y);
  };
  if (p.arc) {
    // Text on an arc: one line bent along a circle (positive = rainbow, negative = smile).
    const s = Math.sign(p.arc), arcR = Math.min(359, Math.abs(p.arc)) * DEG;
    const chars = [...lines.map((ln) => ln.join(' ')).join(' ')];
    const widths = chars.map((c) => ctx.measureText(c).width);
    const tw = widths.reduce((a, b) => a + b, 0) || 1;
    const R = tw / arcR, lift = s * R * (1 - Math.cos(arcR / 2)) / 2;
    let acc = 0;
    chars.forEach((ch, i) => {
      const c = acc + widths[i] / 2; acc += widths[i];
      if (ch === ' ' || (fx.chars < 1 && i >= chars.length * fx.chars)) return;
      const th = -arcR / 2 + (c / tw) * arcR;
      let a = 1, dy2 = 0, sc2 = 1;
      if (['chars', 'charsPop', 'words', 'mask'].includes(p.reveal)) { const pc = clamp((t - st - i * stagger) / rd); a = clamp(pc * 2.5); if (p.reveal === 'charsPop') sc2 = EASE.back(pc); else dy2 = (1 - EASE.out(pc)) * size * 0.5; }
      if (a <= 0) return;
      ctx.save(); ctx.globalAlpha = A0 * alpha * a;
      ctx.translate(R * Math.sin(th), s * R * (1 - Math.cos(th)) - lift + dy2); ctx.rotate(s * th); ctx.scale(sc2, sc2);
      paint(ch, -widths[i] / 2, 0, widths[i], hl.size > 0 && false);
      ctx.restore();
    });
    const ext = Math.abs(lift) * 2;
    recordHit(ctx, l.id, -Math.min(tw, 2 * R) / 2, -size / 2 - ext, Math.min(tw, 2 * R), size + ext * 2);
    ctx.restore();
    return;
  }
  lines.forEach((ln, li) => {
    let x = p.align === 'left' ? -bw / 2 : p.align === 'right' ? bw / 2 - lineW[li] : -lineW[li] / 2;
    const y = -bh / 2 + lh * (li + 0.5);
    if (p.reveal === 'mask' && env.pin < 1) {
      ctx.save(); ctx.beginPath(); ctx.rect(-W, y - lh / 2, W * 2, lh); ctx.clip();
      const pl = EASE.expoOut(clamp((t - st - li * stagger * 3) / rd));
      ctx.translate(0, (1 - pl) * lh * 1.05);
    }
    for (const w0 of ln) {
      let w = w0;
      if (fx.chars < 1) { if (shownChars <= 0) break; if (w.length > shownChars) w = w.slice(0, shownChars); shownChars -= w0.length; }
      const ww = ctx.measureText(w0).width;
      const accent = hl.has(normWord(w0));
      if (p.reveal === 'words') {
        const pw = clamp((t - st - wi * stagger) / rd);
        const e = EASE.out(pw);
        ctx.save(); ctx.globalAlpha = A0 * alpha * e;
        ctx.translate(x + ww / 2, y + (1 - e) * size * 0.6); const s = 0.85 + 0.15 * EASE.back(pw); ctx.scale(s, s);
        paint(w, -ww / 2, 0, ww, accent); ctx.restore();
      } else if (p.reveal === 'chars' || p.reveal === 'charsPop') {
        let cx2 = x;
        for (const ch of w) {
          const cw = ctx.measureText(ch).width;
          const pc = clamp((t - st - ci * stagger) / rd);
          if (pc > 0) {
            ctx.save(); ctx.globalAlpha = A0 * alpha * clamp(pc * 2.5);
            if (p.reveal === 'chars') { const e = EASE.out(pc); ctx.translate(cx2 + cw / 2, y + (1 - e) * size * 0.5); }
            else { const e = EASE.back(pc); ctx.translate(cx2 + cw / 2, y); ctx.scale(e, e); }
            paint(ch, -cw / 2, 0, cw, accent); ctx.restore();
          }
          cx2 += cw; ci++;
        }
      } else paint(w, x, y, ww, accent);
      x += ww + space; wi++;
    }
    if (p.reveal === 'mask' && env.pin < 1) ctx.restore();
  });
  recordHit(ctx, l.id, -bw / 2 - pad, -bh / 2 - pad, bw + pad * 2, bh + pad * 2);
  ctx.restore();
}

function drawShape(ctx, l, t, W, H) {
  const p = l.props, v = (k) => valueAt(l, k, t), k = PX();
  const env = envelope(l, t);
  const fx = combineFx(revealFx(p.reveal, env.eIn, W, H, H * 0.05), revealFx(p.exit, env.eOut, W, H, H * 0.05));
  const A0 = ctx.globalAlpha;
  const alpha = v('opacity') * fx.a;
  if (alpha <= 0.001) return;
  const w = v('w') * W, h = v('h') * H, cx = v('x') * W + fx.dx, cy = v('y') * H + fx.dy, sc = v('scale') * fx.s;
  const prog = clamp(v('progress') ?? 1);
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(v('rotation') * DEG); ctx.scale(sc, sc);
  ctx.globalAlpha = A0 * alpha;
  if (fx.blur > 0.3) ctx.filter = `blur(${(fx.blur * k).toFixed(1)}px)`;
  if (fx.wipe < 1) { ctx.beginPath(); ctx.rect(-w / 2 - 2, -h / 2 - 2, (w + 4) * fx.wipe, h + 4); ctx.clip(); }
  let fill = v('color');
  if (p.kind === 'gradientBar' || (p.color2 && p.kind !== 'rect' && p.kind !== 'circle' && p.kind !== 'ring')) {
    const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, fill); g.addColorStop(1, p.color2 || fill); fill = g;
  }
  ctx.fillStyle = fill;
  ctx.beginPath();
  const sw = (p.strokeWidth || 0) * k;
  if (p.kind === 'circle') ctx.ellipse(0, 0, Math.abs(w) / 2, Math.abs(h) / 2, 0, 0, Math.PI * 2);
  else if (p.kind === 'ring') {
    ctx.lineWidth = Math.max(1, sw || Math.min(Math.abs(w), Math.abs(h)) * 0.08); ctx.lineCap = 'round'; ctx.strokeStyle = fill;
    ctx.ellipse(0, 0, Math.abs(w) / 2, Math.abs(h) / 2, -Math.PI / 2, 0, Math.PI * 2 * prog); ctx.stroke();
    ctx.restore(); recordHit(ctx, l.id, cx - w * sc / 2, cy - h * sc / 2, w * sc, h * sc); return;
  } else if (p.kind === 'triangle') { ctx.moveTo(0, -h / 2); ctx.lineTo(w / 2, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.closePath(); }
  else if (p.kind === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.45 : 1; ctx.lineTo(Math.cos(a) * w / 2 * r, Math.sin(a) * h / 2 * r); } ctx.closePath(); }
  else if (p.kind === 'line') { const lw = w * prog; ctx.roundRect(-w / 2, -Math.max(1, h) / 2, lw, Math.max(1, h), Math.min(h / 2, (p.radius || 0) * k)); }
  else ctx.roundRect(-w / 2, -h / 2, w, h, Math.min((p.radius || 0) * k, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.fill();
  if (p.stroke && sw > 0) { ctx.strokeStyle = p.stroke; ctx.lineWidth = sw; ctx.stroke(); }
  recordHit(ctx, l.id, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/* Operator movement: a few slow sines, never a random jitter. Returns px at 1080 and degrees. */
function handheld(a, t) {
  if (!a) return { x: 0, y: 0, r: 0 };
  const n = (f, o) => Math.sin(t * f + o) * 0.55 + Math.sin(t * f * 2.31 + o * 1.7) * 0.3 + Math.sin(t * f * 4.7 + o * 2.9) * 0.15;
  return { x: n(1.5, 1) * 8 * a, y: n(1.9, 2.4) * 9 * a, r: n(1.1, 4) * 0.28 * a };
}
/* Defocus without dark borders: the picture is stretched past its own edge before it is blurred. */
const softA = mkCanvas(), softB = mkCanvas();
function drawDefocused(ctx, source, w, h, r) {
  const f = Math.max(1, Math.min(6, r / 1.6)), m = Math.ceil(r * 2.5), W = Math.max(2, Math.round((w + 2 * m) / f)), H = Math.max(2, Math.round((h + 2 * m) / f));
  sizeTo(softA, W, H); sizeTo(softB, W, H);
  const a = softA.getContext('2d'), b = softB.getContext('2d'), q = m / f;
  a.globalCompositeOperation = 'copy'; a.drawImage(source, 0, 0, W, H); a.globalCompositeOperation = 'source-over';
  a.clearRect(q, q, W - 2 * q, H - 2 * q); a.drawImage(source, q, q, W - 2 * q, H - 2 * q);
  b.globalCompositeOperation = 'copy'; b.filter = `blur(${(r / f).toFixed(2)}px)`; b.drawImage(softA, 0, 0); b.filter = 'none';
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(softB, -w / 2 - m, -h / 2 - m, w + 2 * m, h + 2 * m);
}
/* Paint the subject out of the background: remove the cutout, then fill the hole from its surroundings (pull-push:
   ever smaller copies average the neighbours, then get stacked back large to small). Good behind a moving or soft
   background; a still, sharp background wants a real plate. */
const plateC = mkCanvas(), plateF = mkCanvas(), plateL = [];
function mediaFrame(l, t) {
  if (l.type === 'image') { const e = getImage(l.props.src); return e && e.ready ? e.img : null; }
  if (isSeq(l.props.src)) { const e = seqFrame(l, t); return e && e.ready ? e.img : null; }
  const e = getVideo(l); return e && e.ready ? e.v : null;
}
function cleanPlate(l, t, source, sw, sh, q = 1) {
  const cut = byId(l.props.cleanBehind), m = cut && cut !== l && mediaFrame(cut, t);
  return m ? fillBehind(source, m, sw, sh, q) : source;
}
function fillBehind(source, m, sw, sh, q = 1) {
  const k = Math.min(1, S.height / Math.max(1, sh), 1920 / Math.max(sw, sh)) * q, W = Math.max(2, Math.round(sw * k)), H = Math.max(2, Math.round(sh * k));
  sizeTo(plateC, W, H); sizeTo(plateF, W, H);
  const c = plateC.getContext('2d'), f = plateF.getContext('2d'), g = Math.max(3, W * 0.009);
  c.globalCompositeOperation = 'copy'; c.drawImage(source, 0, 0, W, H);
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.drawImage(m, Math.cos(a) * g, Math.sin(a) * g, W, H); }
  c.drawImage(m, 0, 0, W, H); c.drawImage(m, 0, 0, W, H);
  c.globalCompositeOperation = 'source-over';
  let prev = plateC, n = 0, w = W, h = H;
  while (Math.max(w, h) > 130 && n < 8) {
    w = Math.max(2, w >> 1); h = Math.max(2, h >> 1);
    const q = plateL[n] || (plateL[n] = mkCanvas()); sizeTo(q, w, h);
    const x = q.getContext('2d', { willReadFrequently: true }); x.globalCompositeOperation = 'copy'; x.imageSmoothingQuality = 'medium'; x.drawImage(prev, 0, 0, w, h); prev = q; n++;
  }
  // The coarse levels are done in floating point: with 8 bits, a nearly empty pixel loses its colour and turns black.
  if (n) {
    const x = prev.getContext('2d'), im = x.getImageData(0, 0, w, h), L = [{ w, h, d: new Float32Array(w * h * 4) }];
    for (let p = 0; p < w * h; p++) { const a = im.data[p * 4 + 3] / 255; for (let c = 0; c < 3; c++) L[0].d[p * 4 + c] = im.data[p * 4 + c] * a; L[0].d[p * 4 + 3] = a; }
    while (L.at(-1).w > 1 || L.at(-1).h > 1) {
      const A = L.at(-1), bw = Math.ceil(A.w / 2), bh = Math.ceil(A.h / 2), B = { w: bw, h: bh, d: new Float32Array(bw * bh * 4) };
      for (let y = 0; y < A.h; y++) for (let q = 0; q < A.w; q++) for (let c = 0; c < 4; c++) B.d[((y >> 1) * bw + (q >> 1)) * 4 + c] += A.d[(y * A.w + q) * 4 + c] / 4;
      L.push(B);
    }
    for (let k = L.length - 1; k > 0; k--) {
      const B = L[k], A = L[k - 1];
      for (let p = 0; p < B.w * B.h; p++) { const a = B.d[p * 4 + 3]; if (a > 1e-6) { for (let c = 0; c < 3; c++) B.d[p * 4 + c] /= a; B.d[p * 4 + 3] = 1; } }
      for (let y = 0; y < A.h; y++) for (let q = 0; q < A.w; q++) {
        const p = (y * A.w + q) * 4, gap = 1 - Math.min(1, A.d[p + 3]); if (gap <= 0) continue;
        const fx = Math.min(B.w - 1, Math.max(0, q / 2 - 0.25)), fy = Math.min(B.h - 1, Math.max(0, y / 2 - 0.25)), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(B.w - 1, x0 + 1), y1 = Math.min(B.h - 1, y0 + 1), u = fx - x0, v = fy - y0;
        for (let c = 0; c < 3; c++) { const g = (X, Y) => B.d[(Y * B.w + X) * 4 + c]; A.d[p + c] += gap * ((g(x0, y0) * (1 - u) + g(x1, y0) * u) * (1 - v) + (g(x0, y1) * (1 - u) + g(x1, y1) * u) * v); }
        A.d[p + 3] = 1;
      }
    }
    for (let p = 0; p < w * h; p++) { for (let c = 0; c < 3; c++) im.data[p * 4 + c] = L[0].d[p * 4 + c]; im.data[p * 4 + 3] = 255; }
    x.putImageData(im, 0, 0);
  }
  f.globalCompositeOperation = 'copy'; f.imageSmoothingQuality = 'high'; f.drawImage(prev, 0, 0, W, H); f.globalCompositeOperation = 'source-over';
  for (let i = n - 2; i >= 0; i--) f.drawImage(plateL[i], 0, 0, W, H);
  f.drawImage(plateC, 0, 0);
  return plateF;
}

function drawMedia(ctx, l, t, W, H, source, sw, sh) {
  const p = l.props, v = (k) => valueAt(l, k, t), k = PX();
  const env = envelope(l, t);
  const fx = combineFx(revealFx(p.reveal, env.eIn, W, H, H * 0.05), revealFx(p.exit, env.eOut, W, H, H * 0.05));
  const A0 = ctx.globalAlpha;
  const alpha = v('opacity') * fx.a;
  if (alpha <= 0.001 || !sw || !sh) return;
  if (l.type === 'video' && p.chroma && isColor(p.chroma)) { source = chromaKeyed(source, sw, sh, p.chroma, p.chromaTol ?? 0.35, p.chromaSoft ?? 0.15); }
  const bwid = v('w') * W;
  const bh = p.fit === 'width' ? bwid * sh / sw : v('h') * H;
  let dw = bwid, dh = bh;
  if (p.fit === 'cover') { const s = Math.max(bwid / sw, bh / sh); dw = sw * s; dh = sh * s; }
  if (p.fit === 'contain') { const s = Math.min(bwid / sw, bh / sh); dw = sw * s; dh = sh * s; }
  const life = clamp((t - (l.start || 0)) / Math.max(0.01, layerEnd(l, S) - (l.start || 0)));
  const kb = 1 + (p.kenBurns || 0) * life;
  let cx = v('x') * W + fx.dx, cy = v('y') * H + fx.dy; const sc = v('scale') * fx.s;
  const hand = handheld(v('shake'), t); cx += hand.x * k; cy += hand.y * k;
  if (p.cleanBehind) source = cleanPlate(l, t, source, sw, sh, (v('blur') || 0) >= 2.5 ? 0.5 : 1);
  if (l.type !== 'comp') { source = relit(l, t, source, sw, sh); if (p.dissolve || l.keys.dissolve) source = blownAway(l, t, source, sw, sh); }
  const defocus = (v('blur') || 0) * k;
  const boxW = p.fit === 'contain' ? dw : bwid, boxH = p.fit === 'contain' ? dh : bh;
  const rad = (p.radius || 0) * k;
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate((v('rotation') + hand.r) * DEG); ctx.scale(sc, sc);
  ctx.globalAlpha = A0 * alpha;
  if (fx.blur > 0.3) ctx.filter = `blur(${(fx.blur * k).toFixed(1)}px)`;
  if (p.shadow > 0) {
    ctx.save(); ctx.shadowColor = `rgba(0,0,0,${0.4 * p.shadow})`; ctx.shadowBlur = 50 * p.shadow * k; ctx.shadowOffsetY = 16 * p.shadow * k;
    if (l.type === 'comp' || (l.type === 'video' && p.chroma)) {
      // Transparent content: cast the shadow from its own alpha (draw it far away; only the shadow lands here).
      const far = 100000, m = ctx.getTransform();
      ctx.shadowOffsetX = far * m.a; ctx.shadowOffsetY = far * m.b + 16 * p.shadow * k;
      ctx.drawImage(source, -dw * kb / 2 - far, -dh * kb / 2, dw * kb, dh * kb);
    } else { ctx.fillStyle = '#000'; ctx.beginPath(); ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, rad); ctx.fill(); }
    ctx.restore();
  }
  ctx.beginPath(); ctx.roundRect(-boxW / 2, -boxH / 2, fx.wipe < 1 ? boxW * fx.wipe : boxW, boxH, rad); ctx.clip();
  if (defocus > 0.4) drawDefocused(ctx, source, dw * kb, dh * kb, defocus);
  else ctx.drawImage(source, -dw * kb / 2, -dh * kb / 2, dw * kb, dh * kb);
  recordHit(ctx, l.id, -boxW / 2, -boxH / 2, boxW, boxH);
  ctx.restore();
}

function drawCaptions(ctx, l, t, W, H) {
  const p = l.props, k = PX();
  const st = l.start || 0, lt = t - st;
  const chunks = parseCaptions(p.srt || '', p.words || '', layerEnd(l, S) - st, p.wordsPerLine);
  const ch = chunks.find((c) => lt >= c.start && lt < c.end);
  if (!ch) return;
  const size = p.size * k;
  const A0 = ctx.globalAlpha;
  ctx.save();
  ctx.font = fontStr(p, size);
  ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const emph = new Set(String(p.emphasis || '').split(/[,\s]+/).map(normWord).filter(Boolean));
  const words = ch.words.map((w) => ({ ...w, d: p.uppercase ? w.w.toUpperCase() : w.w }));
  const active = words.findIndex((w) => lt >= w.s && lt < w.e);
  const list = p.style === 'wordByWord' ? (active >= 0 ? [words[active]] : []) : words;
  const space = ctx.measureText(' ').width;
  const maxW = (p.maxWidth || 0.86) * W;
  const lines = []; let line = [], lw = 0;
  for (const w of list) { const ww = ctx.measureText(w.d).width; if (line.length && lw + space + ww > maxW) { lines.push({ ws: line, w: lw }); line = []; lw = 0; } lw += (line.length ? space : 0) + ww; line.push({ ...w, ww }); }
  if (line.length) lines.push({ ws: line, w: lw });
  const lh = size * 1.22, cy = valueAt(l, 'y', t) * H;
  const inP = clamp((lt - ch.start) / 0.12);
  const pop = 0.82 + 0.18 * EASE.back(inP);
  ctx.translate(W / 2, cy); ctx.scale(pop, pop); ctx.globalAlpha = A0 * clamp(inP * 2);
  if (p.bg) {
    const bw = Math.max(...lines.map((x) => x.w)), bh = lh * lines.length;
    ctx.save(); ctx.globalAlpha *= p.bgOpacity ?? 1; ctx.fillStyle = p.bg; ctx.beginPath(); ctx.roundRect(-bw / 2 - 28 * k, -bh / 2 - 16 * k, bw + 56 * k, bh + 32 * k, 22 * k); ctx.fill(); ctx.restore();
  }
  lines.forEach((ln, i) => {
    let x = -ln.w / 2; const y = -lh * lines.length / 2 + lh * (i + 0.5);
    for (const w of ln.ws) {
      const isA = lt >= w.s && lt < w.e, past = lt >= w.e;
      const sc = (p.style === 'pop' || p.style === 'wordByWord' || p.style === 'box') && isA ? 1 + (p.style === 'box' ? 0.06 : 0.14) * EASE.back(clamp((lt - w.s) / 0.12)) : 1;
      ctx.save(); ctx.translate(x + w.ww / 2, y); ctx.scale(sc, sc);
      if (p.style === 'box' && isA) {
        ctx.save(); ctx.fillStyle = p.boxColor; ctx.beginPath(); ctx.roundRect(-w.ww / 2 - 14 * k, -size * 0.62, w.ww + 28 * k, size * 1.18, 14 * k); ctx.fill(); ctx.restore();
      }
      if (p.stroke && p.strokeWidth > 0 && !(p.style === 'box' && isA)) { ctx.strokeStyle = p.stroke; ctx.lineWidth = p.strokeWidth * 2 * k; ctx.strokeText(w.d, -w.ww / 2, 0); }
      let col = p.color;
      if (p.style === 'plain') col = p.color;
      else if (isA) col = p.style === 'box' ? '#ffffff' : p.activeColor;
      else if (past && p.style === 'karaoke') col = p.pastColor || p.color;
      if (!isA && emph.has(normWord(w.w))) col = p.emphasisColor;
      ctx.fillStyle = col;
      ctx.fillText(w.d, -w.ww / 2, 0);
      ctx.restore();
      x += w.ww + space;
    }
  });
  const bw = Math.max(1, ...lines.map((x) => x.w));
  recordHit(ctx, l.id, -bw / 2, -lh * lines.length / 2, bw, lh * lines.length);
  ctx.restore();
}

/* ================= particles =================
   Every particle's state is a closed-form function of time and a seeded hash, so scrubbing and renders agree exactly. */
function prand(seed, i, k) { let h = (Math.imul(seed | 0, 374761393) + Math.imul(i, 668265263) + Math.imul(k, 2246822519)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function drawParticles(ctx, l, t, W, H) {
  const p = l.props, k = PX(), v = (key) => valueAt(l, key, t);
  const st = l.start || 0, age0 = t - st;
  if (age0 < 0) return;
  const A0 = ctx.globalAlpha * clamp(v('opacity'));
  const colors = String(p.colors || '#ffffff').split(/[,\s]+/).filter(isColor);
  if (!colors.length) colors.push('#ffffff');
  const life = Math.max(0.05, p.life || 1), rate = Math.max(0, p.rate || 0), burst = Math.max(0, Math.round(p.burst || 0));
  const ex = v('x') * W, ey = v('y') * H, g = (p.gravity ?? 900) * k, drag = Math.max(0, p.drag || 0), seed = Math.round(p.seed || 1);
  ctx.save();
  const one = (i, ts) => {
    const age = t - ts;
    if (age < 0 || age > life) return;
    const r = (n) => prand(seed, i, n);
    const ang = ((p.angle ?? -90) + (r(1) - 0.5) * (p.angleSpread ?? 60)) * DEG;
    const spd = (p.speed ?? 600) * k * (0.45 + r(2) * 0.9);
    const f = drag > 0 ? (1 - Math.exp(-drag * age)) / drag : age;
    const fv = drag > 0 ? Math.exp(-drag * age) : 1;
    const x = ex + (r(3) - 0.5) * (p.spread || 0) * W + Math.cos(ang) * spd * f + Math.sin(age * 2.2 + r(9) * 6.28) * (p.wobble || 0) * 40 * k;
    const y = ey + (r(8) - 0.5) * (p.spreadY || 0) * H + Math.sin(ang) * spd * f + 0.5 * g * age * age;
    let sz = (p.size ?? 14) * k * (1 - (p.sizeVar ?? 0.5) * r(4));
    if (p.shrink) sz *= 1 - age / life;
    if (sz <= 0.2) return;
    let a = p.fadeOut === false ? 1 : 1 - Math.pow(age / life, 2);
    a *= clamp(age / 0.06);
    ctx.globalAlpha = A0 * a;
    ctx.fillStyle = colors[Math.floor(r(5) * colors.length)];
    ctx.setTransform(1, 0, 0, 1, ox + x, oy + y);
    if (p.shape === 'spark') {
      const vx = Math.cos(ang) * spd * fv, vy = Math.sin(ang) * spd * fv + g * age;
      ctx.rotate(Math.atan2(vy, vx));
      const len = sz * (2 + Math.min(4, Math.hypot(vx, vy) / (400 * k)));
      ctx.beginPath(); ctx.ellipse(0, 0, len, sz * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.rotate((r(6) - 0.5) * 2 * (p.spin ?? 360) * DEG * age + r(7) * 6.28);
      if (p.shape === 'square') ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
      else if (p.shape === 'confetti') { ctx.scale(1, Math.cos(age * (5 + r(10) * 9) + r(11) * 6.28)); ctx.fillRect(-sz / 2, -sz * 0.3, sz, sz * 0.6); }
      else if (p.shape === 'star') { ctx.beginPath(); for (let j = 0; j < 10; j++) { const aa = -Math.PI / 2 + j * Math.PI / 5, rr = j % 2 ? sz * 0.22 : sz / 2; ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr); } ctx.closePath(); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(0, 0, sz / 2, 0, Math.PI * 2); ctx.fill(); }
    }
  };
  // Particles fly in frame space; a parent only moves the emitter.
  const m = ctx.getTransform();
  const emit = [m.a * ex + m.c * ey + m.e, m.b * ex + m.d * ey + m.f];
  const ox = emit[0] - ex, oy = emit[1] - ey;
  for (let i = 0; i < burst; i++) one(i, st);
  if (rate > 0) {
    const n0 = Math.max(0, Math.ceil((age0 - life) * rate)), n1 = Math.floor(age0 * rate);
    for (let j = n0; j <= n1 && j - n0 < 5000; j++) one(burst + j, st + j / rate);
  }
  ctx.restore();
  const hs = 60 * k;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); recordHit(ctx, l.id, emit[0] - hs, emit[1] - hs, hs * 2, hs * 2); ctx.restore();
}

/* ================= nested compositions =================
   A comp layer draws another composition (from ROOT.comps) at its own local time, with its own 3D world. */
const compCanvases = new Map(), compWorlds = new Map();
let compDepth = 0;
function compLocalTime(l, sub, t) {
  let lt = (t - (l.start || 0)) * (l.props.speed || 1) + (l.props.offset || 0);
  if (l.props.loop && sub.duration > 0) lt = ((lt % sub.duration) + sub.duration) % sub.duration;
  return lt;
}
function drawComp(ctx, l, t, W, H) {
  const sub = ROOT.comps && ROOT.comps[l.props.comp];
  if (!sub || compDepth >= 4 || sub === S) return;
  const lt = compLocalTime(l, sub, t);
  if (lt < 0 || lt > sub.duration) return;
  const ck = scopeKey() + '|' + l.id;
  let c = compCanvases.get(ck);
  if (!c) { c = mkCanvas(); compCanvases.set(ck, c); }
  sizeTo(c, sub.width, sub.height);
  let w = compWorlds.get(l.props.comp);
  if (!w) { w = makeWorld(); compWorlds.set(l.props.comp, w); }
  const saveS = S, saveW = W3, saveHit = hitOn, saveT = state.transparent;
  compDepth++; hitOn = false;
  try {
    S = sub; useWorld(w); state.transparent = false;
    renderer.setSize(sub.width, sub.height, false);
    sync3D();
    compose(c.getContext('2d'), lt, lt, { shot: true });
  } finally {
    S = saveS; useWorld(saveW); hitOn = saveHit; state.transparent = saveT; compDepth--;
    renderer.setSize(S.width, S.height, false);
  }
  drawMedia(ctx, l, t, W, H, c, c.width, c.height);
}
/* Runs fn with S and the 3D world switched to a composition (for preloading and seeking inside comps). */
function inComp(compId, fn) {
  const sub = ROOT.comps && ROOT.comps[compId];
  if (!sub || sub === S || compDepth >= 4) return undefined;
  let w = compWorlds.get(compId);
  if (!w) { w = makeWorld(); compWorlds.set(compId, w); }
  const saveS = S, saveW = W3; compDepth++;
  try { S = sub; useWorld(w); return fn(sub); } finally { S = saveS; useWorld(saveW); compDepth--; }
}

/* ================= compositing ================= */
const byId = (id) => S.layers.find((l) => l.id === id);
function blendOp(name) { return BLENDS[name] || 'source-over'; }

/* Parent chain: a child follows its parent's change from the parent's rest pose (its first value). */
function restValue(p, key) { const k = p.keys && p.keys[key]; return k && k.length ? k[0].v : p.props[key]; }
function applyParents(ctx, l, t, W, H) {
  const chain = [];
  let p = l.props.parent ? byId(l.props.parent) : null;
  while (p && chain.length < 12 && !IS3D_TYPE(p.type) && !chain.includes(p) && p !== l) { chain.unshift(p); p = p.props.parent ? byId(p.props.parent) : null; }
  for (const q of chain) {
    const v = (k) => valueAt(q, k, t);
    const x = v('x'), y = v('y'), s = v('scale') ?? 1, r = v('rotation') ?? 0;
    const x0 = restValue(q, 'x'), y0 = restValue(q, 'y'), s0 = restValue(q, 'scale') || 1, r0 = restValue(q, 'rotation') || 0;
    ctx.translate(x * W, y * H); ctx.rotate((r - r0) * DEG); ctx.scale(s / s0, s / s0); ctx.translate(-x0 * W, -y0 * H);
    if (q.type === 'null') ctx.globalAlpha *= clamp(v('opacity') ?? 1);
  }
}
function draw2DPlain(ctx, l, t, W, H) {
  ctx.save();
  applyParents(ctx, l, t, W, H);
  if (l.type === 'text') drawText(ctx, l, t, W, H);
  else if (l.type === 'shape') drawShape(ctx, l, t, W, H);
  else if (l.type === 'captions') drawCaptions(ctx, l, t, W, H);
  else if (l.type === 'particles') drawParticles(ctx, l, t, W, H);
  else if (l.type === 'comp') drawComp(ctx, l, t, W, H);
  else if (l.type === 'set') drawSet(ctx, l, t, W, H);
  else if (l.type === 'lettering') drawLettering(ctx, l, t, W, H);
  else if (l.type === 'fx') drawFx(ctx, l, t, W, H);
  else if (l.type === 'image') { const e = getImage(l.props.src); if (e && e.ready) drawMedia(ctx, l, t, W, H, e.img, e.img.naturalWidth, e.img.naturalHeight); }
  else if (l.type === 'video' && isSeq(l.props.src)) { const e = seqFrame(l, t); if (e && e.ready) drawMedia(ctx, l, t, W, H, e.img, e.img.naturalWidth, e.img.naturalHeight); }
  else if (l.type === 'video') { const e = getVideo(l); if (e && e.ready) drawMedia(ctx, l, t, W, H, e.v, e.v.videoWidth, e.v.videoHeight); }
  ctx.restore();
}
function sizeTo(c, W, H) { if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } }
function draw2D(ctx, l, t, W, H) {
  const matte = l.props.maskBy ? byId(l.props.maskBy) : null;
  if (matte && matte !== l && IS2D_DRAWN(matte)) {
    sizeTo(tmpA, W, H); sizeTo(tmpB, W, H);
    tctxA.setTransform(1, 0, 0, 1, 0, 0); tctxA.clearRect(0, 0, W, H); tctxA.globalAlpha = 1; tctxA.globalCompositeOperation = 'source-over';
    draw2DPlain(tctxA, l, t, W, H);
    tctxB.setTransform(1, 0, 0, 1, 0, 0); tctxB.clearRect(0, 0, W, H); tctxB.globalAlpha = 1;
    const prevHit = hitOn; hitOn = false;
    if (layerActive(matte, t, S) || matte.visible === false) draw2DPlain(tctxB, matte, t, W, H);
    hitOn = prevHit;
    const mode = l.props.maskMode || 'alpha';
    if (mode.startsWith('luma')) {
      const img = tctxB.getImageData(0, 0, W, H), d = img.data;
      for (let i = 0; i < d.length; i += 4) d[i + 3] = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) * d[i + 3] / 255;
      tctxB.putImageData(img, 0, 0);
    }
    tctxA.globalCompositeOperation = mode.endsWith('Invert') ? 'destination-out' : 'destination-in';
    tctxA.drawImage(tmpB, 0, 0);
    tctxA.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.globalCompositeOperation = blendOp(l.props.blend); ctx.drawImage(tmpA, 0, 0); ctx.restore();
    return;
  }
  ctx.save();
  ctx.globalCompositeOperation = blendOp(l.props.blend);
  draw2DPlain(ctx, l, t, W, H);
  ctx.restore();
}

/* 3D renders in runs: consecutive 3D layers in the stack share one GL render, placed at their spot in the 2D order. */
const bgTexCache = new WeakMap();
/* GPU textures have fixed storage: when the canvas size changes the texture must be recreated. */
function refreshTex(tx, c) {
  const k = c.width + 'x' + c.height;
  if (tx.userData.size && tx.userData.size !== k) tx.dispose();
  tx.userData.size = k; tx.image = c; tx.needsUpdate = true;
  return tx;
}
function canvasTex(c) { let tx = bgTexCache.get(c); if (!tx) { tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter; bgTexCache.set(c, tx); } return refreshTex(tx, c); }
function renderRun(ctx, run, withFloor, camInfo, cam) {
  const ids = new Set(run.map((l) => l.id));
  let any = withFloor && S.world.floor;
  for (const l of S.layers) {
    if (l.type !== 'mesh' && l.type !== 'model') continue;
    const o = objs.get(l.id); if (!o) continue;
    o.obj.visible = ids.has(l.id) && !!o.obj.userData.active;
    if (o.obj.visible) any = true;
  }
  floor.visible = !!(withFloor && S.world.floor);
  const selObj = state.sel && objs.get(state.sel);
  gizmo.visible = !!(gizmo.object && !state.exporting && selObj && (ids.has(state.sel) || (withFloor && !['mesh', 'model'].includes((byId(state.sel) || {}).type))));
  if (!any && !gizmo.visible) return;
  const glass = run.some((l) => l.type === 'mesh' && (l.props.transmission || 0) > 0 && objs.get(l.id) && objs.get(l.id).obj.visible);
  const envBg = withFloor ? camInfo.envBg : null;
  const W = S.width, H = S.height, wd = S.world;
  const aoAmt = Math.max(0, +wd.ao || 0), bloomAmt = Math.max(0, +wd.hdrBloom || 0);
  // A turned HDRI background is drawn by a sky box (three r160 cannot rotate scene.background).
  const skyOn = !!(envBg && camInfo.envRot);
  const setBg = (on) => {
    if (skyOn) {
      if (on) { skyMesh.material.uniforms.map.value = envBg; skyMesh.material.uniforms.rot.value = camInfo.envRot; skyMesh.position.copy(cam.getWorldPosition(new THREE.Vector3())); skyMesh.scale.setScalar(cam.far * 0.5); scene3.add(skyMesh); }
      else skyMesh.removeFromParent();
    } else scene3.background = on ? (envBg || null) : null;
  };
  if (aoAmt > 0 || bloomAmt > 0 || (camInfo.dof && (glass || envBg))) {
    const rt = ensureDofRT(W, H);
    ensureHdrRTs(W, H);
    setBg(true);
    if (glass && !envBg) { placeBackdrop(cam, canvasTex(ctx.canvas)); backdropHideIn = rt; }
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene3, cam); renderer.setRenderTarget(null);
    setBg(false); backdrop.visible = false; backdropHideIn = null;
    let cur = rt.texture;
    const next = () => (cur === hdrA.texture ? hdrB : hdrA);
    if (aoAmt > 0) {
      const a = aoMat.uniforms;
      a.tDepth.value = rt.depthTexture; a.projInv.value.copy(cam.projectionMatrixInverse); a.res.value.set(aoA.width, aoA.height);
      a.radius.value = Math.max(0.001, +wd.aoRadius || 0.5); a.intensity.value = aoAmt; a.projScale.value = cam.projectionMatrix.elements[5] * aoA.height * 0.5;
      runPass(aoMat, aoA);
      const b = aoBlurMat.uniforms;
      b.tDepth.value = rt.depthTexture; b.res.value.set(aoA.width, aoA.height); b.cameraNear.value = cam.near; b.cameraFar.value = cam.far;
      b.tIn.value = aoA.texture; b.dir.value.set(1, 0); runPass(aoBlurMat, aoB);
      b.tIn.value = aoB.texture; b.dir.value.set(0, 1); runPass(aoBlurMat, aoA);
      const t = next();
      aoApplyMat.uniforms.tColor.value = cur; aoApplyMat.uniforms.tAO.value = aoA.texture; runPass(aoApplyMat, t); cur = t.texture;
    }
    if (camInfo.dof) {
      const u = dofLinMat.uniforms, t = next();
      u.tColor.value = cur; u.tDepth.value = rt.depthTexture; u.cameraNear.value = cam.near; u.cameraFar.value = cam.far;
      u.focus.value = camInfo.focus; u.aperture.value = camInfo.aperture; u.maxRk.value = camInfo.maxRk; u.resolution.value.set(W, H);
      runPass(dofLinMat, t); cur = t.texture;
    }
    let bloomTex = null;
    if (bloomAmt > 0) {
      ensureBloomRT(W, H);
      brightHdrMat.uniforms.tIn.value = cur; brightHdrMat.uniforms.threshold.value = Math.max(0, +(wd.hdrBloomThreshold ?? 1));
      runPass(brightHdrMat, rtBloomA);
      const r = new THREE.Vector2(rtBloomA.width, rtBloomA.height);
      for (let i = 0; i < 3; i++) {
        blurMat.uniforms.res.value = r; blurMat.uniforms.radius.value = (i * 1.6 + 0.8) * PX();
        blurMat.uniforms.tIn.value = rtBloomA.texture; blurMat.uniforms.dir.value.set(1, 0); runPass(blurMat, rtBloomB);
        blurMat.uniforms.tIn.value = rtBloomB.texture; blurMat.uniforms.dir.value.set(0, 1); runPass(blurMat, rtBloomA);
      }
      bloomTex = rtBloomA.texture;
    }
    resolveMat.uniforms.tColor.value = cur; resolveMat.uniforms.tBloom.value = bloomTex || cur; resolveMat.uniforms.bloom.value = bloomTex ? bloomAmt : 0;
    runPass(resolveMat, null);
  } else if (camInfo.dof) {
    const rt = ensureDofRT(W, H);
    scene3.background = null;
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene3, cam); renderer.setRenderTarget(null);
    const u = dofMat.uniforms;
    u.tColor.value = rt.texture; u.tDepth.value = rt.depthTexture; u.cameraNear.value = cam.near; u.cameraFar.value = cam.far;
    u.focus.value = camInfo.focus; u.aperture.value = camInfo.aperture; u.maxRk.value = camInfo.maxRk; u.resolution.value.set(W, H);
    runPass(dofMat, null);
  } else {
    setBg(true);
    if (glass && !envBg) placeBackdrop(cam, canvasTex(ctx.canvas));
    renderer.setClearColor(0x000000, 0);
    renderer.render(scene3, cam);
    setBg(false);
    backdrop.visible = false;
  }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(glCanvas, 0, 0);
  ctx.restore();
}

/* Draws the un-graded frame at time t into ctx. tc is the shutter-center time for layers that opt out of motion blur. */
function compose(ctx, t, tc = t, opts = {}) {
  const W = S.width, H = S.height;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
  ctx.clearRect(0, 0, W, H);
  if (!state.transparent) drawBackground(ctx, W, H);
  const camInfo = apply3D(t);
  const cam = (state.freeCam && !opts.shot) ? freeCam : shotCam;
  if (compDepth === 0) gizmo.camera = cam;
  const mattes = new Set(S.layers.map((l) => l.props && l.props.maskBy).filter(Boolean));
  // Solo is an editor view aid: while any layer is soloed, the preview draws only soloed layers. Renders ignore it.
  const soloOn = !state.exporting && compDepth === 0 && S.layers.some((l) => l.solo);
  // back-to-front items: runs of 3D or single 2D layers
  const items = [];
  for (let i = S.layers.length - 1; i >= 0; i--) {
    const l = S.layers[i];
    if (soloOn && !l.solo && (l.type === 'mesh' || l.type === 'model' || IS2D_DRAWN(l))) continue;
    if (l.type === 'mesh' || l.type === 'model') {
      const last = items[items.length - 1];
      if (last && last.run) last.run.push(l); else items.push({ run: [l] });
    } else if (IS2D_DRAWN(l)) items.push({ layer: l });
  }
  if (S.world.floor && !items.some((x) => x.run)) items.unshift({ run: [] });
  let floorDone = false;
  for (const it of items) {
    if (it.run) { renderRun(ctx, it.run, !floorDone, camInfo, cam); floorDone = true; continue; }
    const l = it.layer;
    if (mattes.has(l.id)) continue;
    const lt = l.props.motionBlur === false ? tc : t;
    if (!layerActive(l, opts.at ?? lt, S)) continue;
    draw2D(ctx, l, lt, W, H);
  }
  ctx.restore();
}

function drawBackground(ctx, W, H) {
  const b = S.background;
  if (b.type === 'none') return;
  if (b.type === 'gradient') {
    const a = (b.angle || 180) * DEG, r = Math.hypot(W, H) / 2;
    const dx = Math.sin(a) * r, dy = -Math.cos(a) * r;
    const g = ctx.createLinearGradient(W / 2 - dx, H / 2 - dy, W / 2 + dx, H / 2 + dy);
    g.addColorStop(0, b.color); g.addColorStop(1, b.color2 || b.color);
    ctx.fillStyle = g;
  } else if (b.type === 'radial') {
    const g = ctx.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, Math.hypot(W, H) * 0.6);
    g.addColorStop(0, b.color); g.addColorStop(1, b.color2 || b.color);
    ctx.fillStyle = g;
  } else ctx.fillStyle = b.color;
  ctx.fillRect(0, 0, W, H);
}

/* ================= transitions ================= */
function activeTransition(t) {
  for (const tr of S.transitions || []) { const h = tr.dur / 2; if (t >= tr.t - h && t < tr.t + h) return tr; }
  return null;
}
function dirVec(d) { return d === 'right' ? [1, 0] : d === 'up' ? [0, -1] : d === 'down' ? [0, 1] : [-1, 0]; }
function blendTransition(ctx, A, B, tr, p, frame) {
  const W = S.width, H = S.height, [dx, dy] = dirVec(tr.dir);
  const e = EASE.inOut(p);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, W, H);
  const streak = (img, ox, oy, amt) => {
    const n = 7;
    for (let i = 0; i < n; i++) { const f = (i / (n - 1) - 0.5) * amt; ctx.globalAlpha = 1 / (i + 1); ctx.drawImage(img, ox + dx * f * W, oy + dy * f * H); }
    ctx.globalAlpha = 1;
  };
  switch (tr.type) {
    case 'dip': ctx.drawImage(p < 0.5 ? A : B, 0, 0); ctx.globalAlpha = p < 0.5 ? p * 2 : (1 - p) * 2; ctx.fillStyle = tr.color; ctx.fillRect(0, 0, W, H); break;
    case 'flash': ctx.drawImage(A, 0, 0); ctx.globalAlpha = e; ctx.drawImage(B, 0, 0); ctx.globalAlpha = Math.pow(1 - Math.abs(2 * p - 1), 1.5) * 0.95; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); break;
    case 'push': ctx.drawImage(A, dx * e * W, dy * e * H); ctx.drawImage(B, -dx * (1 - e) * W, -dy * (1 - e) * H); break;
    case 'whip': {
      const ee = EASE.expoInOut(p), amt = Math.sin(Math.PI * p) * 0.12;
      streak(A, dx * ee * W, dy * ee * H, amt); streak(B, -dx * (1 - ee) * W, -dy * (1 - ee) * H, amt);
      break;
    }
    case 'zoom': {
      const drawZ = (img, s, a) => { for (let i = 0; i < 4; i++) { const si = s * (1 + i * 0.04 * Math.sin(Math.PI * p)); ctx.globalAlpha = a / (i + 1); ctx.drawImage(img, W / 2 - W * si / 2, H / 2 - H * si / 2, W * si, H * si); } };
      drawZ(A, 1 + e * 0.8, 1 - e); drawZ(B, 0.6 + 0.4 * e, e); ctx.globalAlpha = 1; break;
    }
    case 'wipe': {
      ctx.drawImage(A, 0, 0); ctx.beginPath();
      if (dx) { const w = W * e; ctx.rect(dx < 0 ? W - w : 0, 0, w, H); } else { const h = H * e; ctx.rect(0, dy < 0 ? H - h : 0, W, h); }
      ctx.clip(); ctx.drawImage(B, 0, 0); break;
    }
    case 'leak': {   // warm light rolls across the lens; the cut hides under its brightest point
      ctx.drawImage(A, 0, 0); ctx.globalAlpha = clamp((p - 0.3) / 0.4); ctx.drawImage(B, 0, 0); ctx.globalAlpha = 1;
      const amt = Math.sin(Math.PI * p), long = Math.max(W, H), col = isColor(tr.color) && tr.color !== '#000000' ? tr.color : '#ff7a2a', [r, g, b] = hexToRgb(col);
      ctx.globalCompositeOperation = 'screen';
      for (const [ox, oy, rad, k] of [[-0.25 + p * 1.5, 0.32, 0.75, 1], [-0.5 + p * 1.7, 0.72, 0.6, 0.8], [0.1 + p, 0.05, 0.4, 0.6]]) {
        const gr = ctx.createRadialGradient(ox * W, oy * H, 0, ox * W, oy * H, rad * long), a = amt * k;
        gr.addColorStop(0, `rgba(255,${Math.round(180 + g * 0.29)},${Math.round(120 + b * 0.5)},${(a * 0.95).toFixed(3)})`); gr.addColorStop(0.35, `rgba(${r},${g},${b},${(a * 0.7).toFixed(3)})`); gr.addColorStop(1, `rgba(${r},${g >> 1},${b >> 1},0)`);
        ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
      }
      ctx.globalCompositeOperation = 'source-over'; break;
    }
    case 'focus': {   // defocus out of one shot and into the next
      const r = 34 * PX() * Math.pow(Math.sin(Math.PI * p), 0.8), draw = (img) => { ctx.save(); ctx.translate(W / 2, H / 2); if (r > 0.5) drawDefocused(ctx, img, W, H, r); else ctx.drawImage(img, -W / 2, -H / 2); ctx.restore(); };
      draw(A); ctx.globalAlpha = clamp((p - 0.32) / 0.36); if (ctx.globalAlpha > 0) draw(B); ctx.globalAlpha = 1; break;
    }
    case 'iris': ctx.drawImage(A, 0, 0); ctx.beginPath(); ctx.arc(W / 2, H / 2, e * Math.hypot(W, H) / 2, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(B, 0, 0); break;
    case 'glitch': {
      const src = p < 0.5 ? A : B; ctx.drawImage(src, 0, 0);
      const amt = Math.sin(Math.PI * p); let seed = frame * 9301 + 49297;
      const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
      for (let i = 0; i < 14; i++) { const y = rnd() * H, h = (0.01 + rnd() * 0.06) * H, off = (rnd() - 0.5) * W * 0.18 * amt; ctx.drawImage(rnd() < 0.5 ? A : B, 0, y, W, h, off, y, W, h); }
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 * amt; ctx.drawImage(src, 8 * amt * PX(), 0); ctx.globalCompositeOperation = 'source-over';
      break;
    }
    default: ctx.drawImage(A, 0, 0); ctx.globalAlpha = e; ctx.drawImage(B, 0, 0);
  }
  ctx.restore();
}
/* Un-graded frame with transitions resolved. */
function preGrade(ctx, t, tc, opts) {
  const tr = activeTransition(t);
  if (!tr) { compose(ctx, t, tc, opts); return; }
  const W = S.width, H = S.height;
  sizeTo(compA, W, H); sizeTo(compB, W, H);
  const prevHit = hitOn; hitOn = false;
  if (tr.live) {
    compose(actxA, t, tc, { ...opts, at: Math.min(t, tr.t - 1e-4) });
    compose(actxB, t, tc, { ...opts, at: Math.max(t, tr.t) });
  } else {
    compose(actxA, Math.min(t, tr.t - 1e-4), Math.min(tc, tr.t - 1e-4), opts);
    compose(actxB, Math.max(t, tr.t), Math.max(tc, tr.t), opts);
  }
  hitOn = prevHit;
  blendTransition(ctx, compA, compB, tr, clamp((t - (tr.t - tr.dur / 2)) / tr.dur), Math.round(t * S.fps));
}

/* ================= the frame ================= */
function ensureSize() {
  const W = S.width, H = S.height;
  for (const c of [view, ui, comp, glCanvas]) sizeTo(c, W, H);
  const sz = renderer.getSize(new THREE.Vector2());
  if (sz.x !== W || sz.y !== H) renderer.setSize(W, H, false);
}

/* Draws scene time t into `view`. opts.shot forces the shot camera; opts.mb enables motion blur sampling. */
function renderFrame(t, opts = {}) {
  ensureSize();
  sync3D();
  const W = S.width, H = S.height;
  const mb = S.motionBlur;
  const useMB = (opts.mb ?? state.previewMB) && mb.enabled && mb.samples > 1 && mb.shutter > 0;
  if (useMB) {
    sizeTo(accum, W, H);
    accx.setTransform(1, 0, 0, 1, 0, 0); accx.globalCompositeOperation = 'source-over'; accx.clearRect(0, 0, W, H);
    const n = Math.min(32, Math.round(mb.samples));
    for (let i = 0; i < n; i++) {
      const ts = clamp(t + ((i + 0.5) / n - 0.5) * mb.shutter / S.fps, 0, S.duration);
      hitOn = false;
      preGrade(cctx, ts, t, opts);
      accx.globalAlpha = 1 / (i + 1);
      accx.globalCompositeOperation = i === 0 ? 'copy' : 'source-over';
      accx.drawImage(comp, 0, 0);
    }
    accx.globalAlpha = 1; accx.globalCompositeOperation = 'source-over';
    cctx.save(); cctx.setTransform(1, 0, 0, 1, 0, 0); cctx.globalCompositeOperation = 'copy'; cctx.drawImage(accum, 0, 0); cctx.restore();
    if (!opts.shot) { sizeTo(hitCanvas, W, H); hitBoxes.clear(); hitOn = true; compose(hitCtx, t, t, opts); hitOn = false; }
  } else {
    hitBoxes.clear();
    hitOn = !opts.shot;
    preGrade(cctx, t, t, opts);
    hitOn = false;
  }
  postProcess(t);
  vctx.save(); vctx.setTransform(1, 0, 0, 1, 0, 0); vctx.globalCompositeOperation = 'copy'; vctx.drawImage(glCanvas, 0, 0); vctx.restore();
  if (!state.exporting) drawOverlay();
}

/* Motion path: where the selected layer travels over its life. Dots mark keyframes; ticks every 0.1s show speed. */
function drawMotionPath(l, lw) {
  const W = S.width, H = S.height;
  const is3 = ['mesh', 'model', 'group', 'light'].includes(l.type);
  const keyed = is3 ? l.keys.position : (l.keys.x || l.keys.y);
  if (!keyed || !keyed.length) return;
  const v3 = new THREE.Vector3();
  const pt = (t) => {
    if (!is3) return [valueAt(l, 'x', t) * W, valueAt(l, 'y', t) * H];
    v3.fromArray(valueAt(l, 'position', t));
    const o = objs.get(l.id); if (o && o.obj.parent && o.obj.parent !== scene3) o.obj.parent.localToWorld(v3);
    v3.project(shotCam);
    return v3.z > 1 ? null : [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H];
  };
  const st = l.start || 0, en = layerEnd(l, S);
  uctx.save();
  uctx.strokeStyle = 'rgba(226,85,60,.85)'; uctx.lineWidth = lw; uctx.setLineDash([lw * 4, lw * 3]);
  uctx.beginPath();
  let first = true;
  for (let t = st; t <= en + 1e-6; t += 1 / 60) { const p = pt(t); if (!p) { first = true; continue; } if (first) { uctx.moveTo(p[0], p[1]); first = false; } else uctx.lineTo(p[0], p[1]); }
  uctx.stroke(); uctx.setLineDash([]);
  uctx.fillStyle = 'rgba(226,85,60,.85)';
  for (let t = st; t <= en; t += 0.1) { const p = pt(t); if (p) uctx.fillRect(p[0] - lw, p[1] - lw, lw * 2, lw * 2); }
  const times = new Set([...(is3 ? l.keys.position : [...(l.keys.x || []), ...(l.keys.y || [])])].map((k) => k.t));
  for (const t of times) { const p = pt(t); if (!p) continue; uctx.save(); uctx.translate(p[0], p[1]); uctx.rotate(Math.PI / 4); uctx.fillStyle = '#ffffff'; uctx.strokeStyle = '#e2553c'; uctx.lineWidth = lw; uctx.fillRect(-lw * 4, -lw * 4, lw * 8, lw * 8); uctx.strokeRect(-lw * 4, -lw * 4, lw * 8, lw * 8); uctx.restore(); }
  uctx.restore();
}

/* Editor-only overlay: selection + handles, snapping guides, safe zones, thirds. */
const HANDLE = 9;
function selectionFrame() {
  const b = state.sel && hitBoxes.get(state.sel);
  if (!b) return null;
  const lw = Math.max(2, S.width / 400);
  const hs = HANDLE * lw / 2;
  return { b, lw, hs, corners: [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]], rot: [b.x + b.w / 2, b.y - hs * 6] };
}
function drawOverlay() {
  const W = S.width, H = S.height;
  uctx.clearRect(0, 0, W, H);
  const lw = Math.max(2, W / 400);
  if (state.guides) {
    uctx.strokeStyle = 'rgba(47,111,219,.55)'; uctx.lineWidth = lw; uctx.setLineDash([]);
    for (const k of [1 / 3, 2 / 3]) { uctx.beginPath(); uctx.moveTo(W * k, 0); uctx.lineTo(W * k, H); uctx.moveTo(0, H * k); uctx.lineTo(W, H * k); uctx.stroke(); }
    uctx.beginPath(); uctx.moveTo(W / 2 - 30, H / 2); uctx.lineTo(W / 2 + 30, H / 2); uctx.moveTo(W / 2, H / 2 - 30); uctx.lineTo(W / 2, H / 2 + 30); uctx.stroke();
  }
  if (state.safe) {
    uctx.fillStyle = 'rgba(226,85,60,.16)';
    const tall = H / W > 1.5;
    const top = tall ? H * 0.11 : H * 0.06, bot = tall ? H * 0.2 : H * 0.1, right = tall ? W * 0.14 : W * 0.06;
    uctx.fillRect(0, 0, W, top); uctx.fillRect(0, H - bot, W, bot); uctx.fillRect(W - right, top, right, H - top - bot);
    uctx.fillStyle = 'rgba(226,85,60,.9)'; uctx.font = `600 ${Math.round(W / 40)}px Inter, sans-serif`;
    uctx.fillText('Platform UI covers this area', 24, H - bot + W / 28);
  }
  if (state.snapLines.length) {
    uctx.strokeStyle = 'rgba(226,85,60,.95)'; uctx.lineWidth = lw; uctx.setLineDash([]);
    for (const s of state.snapLines) { uctx.beginPath(); if (s.x != null) { uctx.moveTo(s.x * W, 0); uctx.lineTo(s.x * W, H); } else { uctx.moveTo(0, s.y * H); uctx.lineTo(W, s.y * H); } uctx.stroke(); }
  }
  const sl = state.sel && S.layers.find((l) => l.id === state.sel);
  if (sl && !state.freeCam) drawMotionPath(sl, lw);
  uctx.strokeStyle = 'rgba(47,111,219,.6)'; uctx.lineWidth = lw; uctx.setLineDash([lw * 3, lw * 3]);
  for (const id of state.multi || []) { if (id === state.sel) continue; const b = hitBoxes.get(id); if (b) uctx.strokeRect(b.x, b.y, b.w, b.h); }
  uctx.setLineDash([]);
  const f = selectionFrame();
  if (f) {
    const { b, hs } = f;
    uctx.strokeStyle = '#2f6fdb'; uctx.lineWidth = lw; uctx.setLineDash([lw * 5, lw * 3]);
    uctx.strokeRect(b.x, b.y, b.w, b.h); uctx.setLineDash([]);
    uctx.fillStyle = '#ffffff';
    for (const [x, y] of f.corners) { uctx.fillRect(x - hs, y - hs, hs * 2, hs * 2); uctx.strokeRect(x - hs, y - hs, hs * 2, hs * 2); }
    uctx.beginPath(); uctx.moveTo(b.x + b.w / 2, b.y); uctx.lineTo(f.rot[0], f.rot[1]); uctx.stroke();
    uctx.beginPath(); uctx.arc(f.rot[0], f.rot[1], hs * 1.2, 0, Math.PI * 2); uctx.fill(); uctx.stroke();
  }
}
