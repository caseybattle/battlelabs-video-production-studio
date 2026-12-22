/* ================= toast & modals ================= */
let toastT = 0;
function toast(msg) { const t = $('#toast'); if (!t) return; t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3600); }
function openModal(id) { $(id).hidden = false; }
function closeModal(id) { $(id).hidden = true; }
$$('.modal').forEach((m) => {
  m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-close]')) m.hidden = true; });
});

const PRESETS = {
  reels: { label: 'Reels / TikTok / Shorts · 1080×1920', w: 1080, h: 1920, fmt: 'mp4', mbps: 14 },
  feed45: { label: 'Instagram feed 4:5 · 1080×1350', w: 1080, h: 1350, fmt: 'mp4', mbps: 12 },
  square: { label: 'Square · 1080×1080', w: 1080, h: 1080, fmt: 'mp4', mbps: 12 },
  yt1080: { label: 'YouTube 1080p · 1920×1080', w: 1920, h: 1080, fmt: 'mp4', mbps: 16 },
  yt4k: { label: 'YouTube 4K · 3840×2160', w: 3840, h: 2160, fmt: 'mp4', mbps: 45 },
  alpha: { label: 'Transparent overlay (WebM + alpha)', fmt: 'webm', mbps: 14, transparent: true },
  custom: { label: 'Custom (current scene size)' },
};

/* ================= wiring ================= */
function initChrome() {
  $('#sceneName').addEventListener('input', (e) => edit(() => { S.name = e.target.value; }, { key: 'name', soft: true }));
  $('#sizeSel').addEventListener('change', (e) => { const [w, h] = e.target.value.split('x').map(Number); edit(() => { S.width = w; S.height = h; }); fitStage(); });
  $('#fpsSel').addEventListener('change', (e) => edit(() => { S.fps = +e.target.value; }));
  $('#durIn').addEventListener('change', (e) => { const v = clamp(parseFloat(e.target.value) || S.duration, 0.5, 600); edit(() => { S.duration = v; }); seek(state.t); });
  const tpl = $('#tplSel');
  for (const name of Object.keys(TEMPLATES)) tpl.append(el('option', { value: name, text: name }));
  tpl.addEventListener('change', () => { if (tpl.value) { loadScene(TEMPLATES[tpl.value]()); state.sel = null; seek(S.duration * 0.4); toast(`Loaded “${tpl.value}”. Undo brings back your previous scene.`); } tpl.value = ''; });
  $('#undoBtn').addEventListener('click', undo);
  $('#redoBtn').addEventListener('click', redo);
  $('#probBtn').addEventListener('click', () => { select(null); setTimeout(() => { const p = $('#probSect'); if (p) p.scrollIntoView({ block: 'start' }); }, 0); });
  $('#openBtn').addEventListener('click', () => pickText('.json,application/json', (txt) => { try { loadScene(txt); seek(0); toast(state.loadWarnings.length ? `Scene opened with ${state.loadWarnings.length} problem(s)` : 'Scene opened'); } catch (e) { toast('That file is not a valid scene: ' + e.message); } }));
  $('#saveBtn').addEventListener('click', () => saveFile(slug(ROOT.name) + '.json', new Blob([JSON.stringify(ROOT, null, 2)], { type: 'application/json' })));
  $('#jsonBtn').addEventListener('click', () => { $('#jsonText').value = JSON.stringify(ROOT, null, 2); $('#jsonErr').textContent = ''; openModal('#jsonModal'); });
  $('#graphBtn').addEventListener('click', (e) => { GE.on = !GE.on; e.target.classList.toggle('on', GE.on); renderTimeline(); });
  initGraph();
  $('#jsonApply').addEventListener('click', () => {
    try { loadScene($('#jsonText').value); closeModal('#jsonModal'); toast(state.loadWarnings.length ? `Applied with ${state.loadWarnings.length} problem(s): see Problems` : 'Scene updated'); }
    catch (e) { $('#jsonErr').textContent = 'Could not read this JSON: ' + e.message; }
  });
  $('#jsonCopy').addEventListener('click', () => { navigator.clipboard.writeText($('#jsonText').value).then(() => toast('Copied'), () => { $('#jsonText').select(); }); });
  $('#themeBtn').addEventListener('click', () => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('motion-foundry:theme', root.dataset.theme); } catch {}
  });
  try { const th = localStorage.getItem('motion-foundry:theme'); if (th) document.documentElement.dataset.theme = th; } catch {}

  // Add buttons
  $$('[data-add]').forEach((b) => b.addEventListener('click', () => {
    const type = b.dataset.add;
    if (['image', 'video', 'audio', 'model'].includes(type)) {
      pickFile(type, (src, name) => {
        const l = addLayer(type, { src }, { name });
        if (type === 'audio' || type === 'video') { l.start = 0; changed(); }
      });
    } else addLayer(type);
  }));

  // Stage bar
  const camBtns = () => { $('#shotCamBtn').classList.toggle('on', !state.freeCam); $('#freeCamBtn').classList.toggle('on', state.freeCam); };
  $('#shotCamBtn').addEventListener('click', () => { state.freeCam = false; controls.enabled = false; camBtns(); state.dirty = true; $('#stageMsg').textContent = ''; });
  $('#freeCamBtn').addEventListener('click', () => {
    if (!state.freeCam) {
      apply3D(state.t);
      freeCam.position.copy(shotCam.position); freeCam.quaternion.copy(shotCam.quaternion); freeCam.fov = shotCam.fov; freeCam.updateProjectionMatrix();
      controls.target.fromArray(valueAt(activeCamLayer(state.t), 'target', state.t));
    }
    state.freeCam = true; controls.enabled = true; camBtns(); state.dirty = true;
    $('#stageMsg').textContent = 'Drag to orbit · right-drag to pan · wheel to zoom · double-click an object to select';
  });
  $('#capCamBtn').addEventListener('click', () => {
    if (!state.freeCam) { toast('Switch to Free camera first, frame the shot, then key it.'); return; }
    const cam = activeCamLayer(state.t);
    const t = frameSnap(state.t);
    edit(() => {
      for (const [prop, v] of [['position', freeCam.position.toArray().map((x) => +x.toFixed(3))], ['target', controls.target.toArray().map((x) => +x.toFixed(3))], ['fov', +freeCam.fov.toFixed(2)]]) {
        const k = cam.keys[prop] || (cam.keys[prop] = []);
        if (!k.length && cam.props[prop] != null && t > 0) k.push({ t: 0, v: clone(cam.props[prop]), ease: 'inOut' });
        const i = keyIndexAt(cam, prop, t);
        if (i >= 0) k[i].v = v; else { k.push({ t, v, ease: $('#easeSel').value }); k.sort((a, b) => a.t - b.t); }
      }
    });
    toast(`Camera keyed at ${t.toFixed(2)}s`);
  });
  $('#safeBtn').addEventListener('click', (e) => { state.safe = !state.safe; e.target.classList.toggle('on', state.safe); state.dirty = true; });
  $('#gridBtn').addEventListener('click', (e) => { state.guides = !state.guides; e.target.classList.toggle('on', state.guides); state.dirty = true; });
  $('#stillBtn').addEventListener('click', async () => { const b = await renderStill(state.t); await saveFile(`${slug(S.name)}-${state.t.toFixed(2)}s.png`, b); });
  $('#zoomIn').addEventListener('click', () => setZoom(state.zoom * 1.25));
  $('#zoomOut').addEventListener('click', () => setZoom(state.zoom / 1.25));
  $('#zoomFit').addEventListener('click', () => setZoom(1));

  // Timeline bar
  for (const sel of ['#easeSel', '#keyEase']) for (const n of EASE_NAMES) $(sel).append(el('option', { value: n, text: n }));
  $('#easeSel').value = 'inOut';
  $('#keyEase').addEventListener('change', (e) => {
    const sk = state.selKey; const l = sk && S.layers.find((x) => x.id === sk.id);
    if (l && l.keys[sk.prop] && l.keys[sk.prop][sk.i]) edit(() => { l.keys[sk.prop][sk.i].ease = e.target.value; }, { soft: true });
  });
  $('#keyCurve').addEventListener('click', () => {
    const sk = state.selKey; const l = sk && S.layers.find((x) => x.id === sk.id);
    const k = l && l.keys[sk.prop] && l.keys[sk.prop][sk.i];
    if (!k) return;
    openCurveEditor(k.ease, (ease) => edit(() => { k.ease = ease; }));
  });
  $('#keyDel').addEventListener('click', () => {
    const sk = state.selKey; const l = sk && S.layers.find((x) => x.id === sk.id);
    if (!l) return;
    edit(() => { const arr = l.keys[sk.prop]; const v = arr[sk.i].v; arr.splice(sk.i, 1); if (!arr.length) { delete l.keys[sk.prop]; l.props[sk.prop] = v; } state.selKey = null; });
  });
  $('#playBtn').addEventListener('click', () => setPlaying(!state.playing));
  $('#homeBtn').addEventListener('click', () => seek(0));
  $('#prevBtn').addEventListener('click', () => seek(frameSnap(state.t) - 1 / S.fps));
  $('#nextBtn').addEventListener('click', () => seek(frameSnap(state.t) + 1 / S.fps));
  $('#loopBtn').addEventListener('click', (e) => { state.loop = !state.loop; e.target.classList.toggle('on', state.loop); });
  $('#tlZoom').addEventListener('input', (e) => { TL.pps = +e.target.value; renderTimeline(); });
  const rl = $('#rulerLane');
  rl.addEventListener('pointerdown', (e) => {
    const go = (ev) => seek(frameSnap((ev.clientX - rl.getBoundingClientRect().left) / TL.pps));
    go(e); rl.setPointerCapture(e.pointerId);
    const up = () => { rl.removeEventListener('pointermove', go); rl.removeEventListener('pointerup', up); };
    rl.addEventListener('pointermove', go); rl.addEventListener('pointerup', up);
  });
  $('#tlResize').addEventListener('pointerdown', (e) => {
    const y0 = e.clientY, h0 = $('#tl').getBoundingClientRect().height;
    const mv = (ev) => { document.documentElement.style.setProperty('--tl-h', clamp(h0 - (ev.clientY - y0), 120, innerHeight * 0.7) + 'px'); fitStage(); };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  });

  // Render dialog
  const pre = $('#rPreset');
  for (const [k, v] of Object.entries(PRESETS)) pre.append(el('option', { value: k, text: v.label }));
  const applyPreset = () => {
    const p = PRESETS[pre.value];
    if (p.fmt) $('#rFormat').value = p.fmt;
    if (p.mbps) { const q = $('#rQuality'); if (![...q.options].some((o) => +o.value === p.mbps)) q.append(el('option', { value: p.mbps, text: `${p.mbps} Mbps` })); q.value = String(p.mbps); }
    $('#rAlpha').checked = !!p.transparent;
    const mismatch = p.w && (p.w !== S.width || p.h !== S.height);
    $('#rResize').hidden = !mismatch;
    $('#rResize').textContent = mismatch ? `Resize scene to ${p.w}×${p.h}` : '';
    renderInfo();
  };
  const renderInfo = () => {
    const from = parseFloat($('#rFrom').value) || 0, to = parseFloat($('#rTo').value) || S.duration;
    $('#rInfo').textContent = `${S.width}×${S.height} · ${S.fps} fps · ${from.toFixed(2)}–${to.toFixed(2)}s · ${Math.max(0, Math.round((to - from) * S.fps))} frames${S.motionBlur.enabled ? ` · motion blur ×${S.motionBlur.samples}` : ''}`;
  };
  pre.addEventListener('change', applyPreset);
  $('#rResize').addEventListener('click', () => { const p = PRESETS[pre.value]; edit(() => { S.width = p.w; S.height = p.h; }); fitStage(); applyPreset(); });
  $('#rFrom').addEventListener('input', renderInfo); $('#rTo').addEventListener('input', renderInfo);
  $('#rMB').addEventListener('change', (e) => { edit(() => { S.motionBlur.enabled = e.target.checked; }); renderInfo(); });
  let lastRender = null, abort = null, alphaProbe = null;
  // Transparent video needs VP9-with-alpha encoding, which many systems lack: probe once and disable it if absent.
  const probeAlpha = async () => {
    if (alphaProbe == null) alphaProbe = typeof VideoEncoder !== 'undefined' && !!(await pickVideoCodec('webm', 1080, 1920, 8e6, true).catch(() => null));
    const off = !alphaProbe;
    $('#rAlpha').disabled = off;
    $('#rAlpha').closest('label').title = off ? 'This system cannot encode transparent video. Use transparent PNG stills, or the desktop command --frames for a PNG sequence.' : '';
    const opt = [...pre.options].find((o) => o.value === 'alpha'); if (opt) opt.disabled = off;
    if (off) { $('#rAlpha').checked = false; if (pre.value === 'alpha') { pre.value = 'reels'; applyPreset(); } }
  };
  $('#renderBtn').addEventListener('click', () => {
    $('#rFrom').value = 0; $('#rTo').value = S.duration; $('#rMB').checked = S.motionBlur.enabled;
    $('#rErr').textContent = ''; applyPreset(); openModal('#renderModal'); probeAlpha();
  });
  $('#rGo').addEventListener('click', async () => {
    if (abort) { abort.abort(); return; }
    abort = new AbortController();
    $('#rGo').textContent = 'Cancel'; $('#rErr').textContent = ''; $('#rSave').hidden = true; $('#rVideo').hidden = true;
    const t0 = performance.now();
    try {
      const fmt = $('#rFormat').value;
      const common = { from: parseFloat($('#rFrom').value) || 0, to: parseFloat($('#rTo').value) || S.duration, signal: abort.signal, onProgress: (f, msg) => { $('#rBar').style.width = (f * 100).toFixed(1) + '%'; $('#rStatus').textContent = msg; } };
      const res = fmt === 'gif' ? await exportGif(common)
        : fmt === 'zip' ? await exportPngZip({ ...common, transparent: $('#rAlpha').checked || $('#rAlpha').disabled })
        : await exportVideo({ ...common, format: fmt, mbps: +$('#rQuality').value, transparent: $('#rAlpha').checked });
      lastRender = res;
      const secs = ((performance.now() - t0) / 1000).toFixed(1);
      $('#rStatus').textContent = `Rendered ${res.frames} frames in ${secs}s · ${res.format.toUpperCase()} ${res.codec}${res.audio ? ' + ' + res.audio : ''} · ${(res.blob.size / 1e6).toFixed(1)} MB`;
      if (res.warnings.length) $('#rErr').textContent = 'Rendered with problems:\n' + res.warnings.join('\n');
      const v = $('#rVideo'); if (v.src) URL.revokeObjectURL(v.src);
      if (res.format === 'mp4' || res.format === 'webm') { v.src = URL.createObjectURL(res.blob); v.hidden = false; } else v.hidden = true;
      $('#rSave').hidden = false;
      syncTopBar();
    } catch (e) { $('#rErr').textContent = e.message || String(e); $('#rStatus').textContent = 'Stopped.'; }
    abort = null; $('#rGo').textContent = 'Render';
  });
  $('#rSave').addEventListener('click', () => { if (lastRender) saveFile(`${slug(S.name)}.${lastRender.format}`, lastRender.blob); });
  $('#rSheet').addEventListener('click', async () => { const b = await contactSheet([]); await saveFile(`${slug(S.name)}-sheet.png`, b); });

  // Keyboard
  addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (['input', 'textarea', 'select'].includes(tag) || $$('.modal').some((m) => !m.hidden)) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (e.code === 'Space') { e.preventDefault(); setPlaying(!state.playing); }
    else if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (mod && k === 'y') { e.preventDefault(); redo(); }
    else if (mod && k === 'd') { e.preventDefault(); for (const l of selectedLayers()) duplicateLayer(l); }
    else if (mod && k === 'a') { e.preventDefault(); state.multi = new Set(S.layers.map((l) => l.id)); state.sel = S.layers[0] && S.layers[0].id; renderLayerList(); renderInspector(); state.dirty = true; }
    else if (mod && e.shiftKey && k === 'c') { e.preventDefault(); precompose(); }
    else if (mod && k === 'c') { copyLayer(); }
    else if (mod && k === 'v') { e.preventDefault(); pasteLayer(); }
    else if (mod && (k === '=' || k === '+')) { e.preventDefault(); setZoom(state.zoom * 1.25); }
    else if (mod && k === '-') { e.preventDefault(); setZoom(state.zoom / 1.25); }
    else if (mod && k === '0') { e.preventDefault(); setZoom(1); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { const ls = selectedLayers(); if (ls.length) { e.preventDefault(); deleteLayers(ls); } }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); seek(frameSnap(state.t) - (e.shiftKey ? 1 : 1 / S.fps)); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); seek(frameSnap(state.t) + (e.shiftKey ? 1 : 1 / S.fps)); }
    else if (e.key === 'Home') { e.preventDefault(); seek(0); }
    else if (e.key === 'End') { e.preventDefault(); seek(S.duration); }
    else if (k === 'k' && !mod) { const l = selLayer(); if (l) keyAll(l); }
    else if (k === 'm' && !mod) addMarker();
    else if (k === 'w' && !mod) setGizmoMode('translate');
    else if (k === 'e' && !mod) setGizmoMode('rotate');
    else if (k === 'r' && !mod) setGizmoMode('scale');
    else if (e.key === 'Escape') { if (!state.sel && state.compPath.length) exitComp(state.compPath.length - 1); else select(null); }
  });
  addEventListener('resize', () => { fitStage(); placePlayhead(); });
  new ResizeObserver(() => fitStage()).observe($('#stage'));
  document.fonts.addEventListener('loadingdone', () => { state.dirty = true; });
}

/* ================= bezier curve editor ================= */
function openCurveEditor(ease, onApply) {
  let pts = [0.42, 0, 0.58, 1];
  const m = /^cubic\(([^)]+)\)$/.exec(ease || ''); if (m) { const a = m[1].split(',').map(Number); if (a.length === 4 && a.every(isFinite)) pts = a; }
  const presets = { 'ease': [0.25, 0.1, 0.25, 1], 'ease-out strong': [0.16, 1, 0.3, 1], 'ease-in strong': [0.7, 0, 0.84, 0], 'snappy': [0.2, 0.9, 0.1, 1], 'anticipate': [0.6, -0.28, 0.74, 0.05], 'overshoot': [0.34, 1.56, 0.64, 1] };
  const cv = $('#curveCanvas'), g = cv.getContext('2d'), N = cv.width, pad = 40, sz = N - pad * 2;
  const toPx = (x, y) => [pad + x * sz, pad + (1 - y) * sz], fromPx = (px, py) => [clamp((px - pad) / sz), (pad + sz - py) / sz];
  const draw = () => {
    const css = getComputedStyle(document.documentElement);
    g.clearRect(0, 0, N, N); g.fillStyle = css.getPropertyValue('--panel-2'); g.fillRect(pad, pad, sz, sz);
    g.strokeStyle = css.getPropertyValue('--line'); g.strokeRect(pad, pad, sz, sz);
    const f = cubicBezier(...pts);
    g.strokeStyle = css.getPropertyValue('--accent'); g.lineWidth = 3; g.beginPath();
    for (let i = 0; i <= 100; i++) { const [x, y] = toPx(i / 100, f(i / 100)); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = css.getPropertyValue('--sel'); g.fillStyle = css.getPropertyValue('--sel');
    for (const [a, b, c, d] of [[0, 0, pts[0], pts[1]], [1, 1, pts[2], pts[3]]]) { const [x1, y1] = toPx(a, b), [x2, y2] = toPx(c, d); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.beginPath(); g.arc(x2, y2, 7, 0, Math.PI * 2); g.fill(); }
    $('#curveVal').textContent = `cubic(${pts.map((v) => +v.toFixed(3)).join(', ')})`;
  };
  let drag = -1;
  cv.onpointerdown = (e) => { const r = cv.getBoundingClientRect(), px = (e.clientX - r.left) * N / r.width, py = (e.clientY - r.top) * N / r.height; const d1 = Math.hypot(...toPx(pts[0], pts[1]).map((v, i) => v - [px, py][i])), d2 = Math.hypot(...toPx(pts[2], pts[3]).map((v, i) => v - [px, py][i])); drag = d1 < d2 ? 0 : 2; cv.setPointerCapture(e.pointerId); cv.onpointermove(e); };
  cv.onpointermove = (e) => { if (drag < 0) return; const r = cv.getBoundingClientRect(); const [x, y] = fromPx((e.clientX - r.left) * N / r.width, (e.clientY - r.top) * N / r.height); pts[drag] = x; pts[drag + 1] = clamp(y, -1, 2); draw(); };
  cv.onpointerup = () => { drag = -1; };
  const pr = $('#curvePresets'); pr.replaceChildren(...Object.entries(presets).map(([n, v]) => { const b = el('button', { class: 'btn', text: n }); b.addEventListener('click', () => { pts = v.slice(); draw(); }); return b; }));
  $('#curveApply').onclick = () => { onApply(`cubic(${pts.map((v) => +v.toFixed(3)).join(',')})`); closeModal('#curveModal'); };
  openModal('#curveModal'); draw();
}

/* ================= scripting API =================
   window.MF lets Claude (or any script) drive the studio. MF.schema() documents the scene format. */
const MF = {
  version: '2.0.0',
  getScene: () => clone(ROOT),
  loadScene: (obj) => { loadScene(obj); seek(Math.min(state.t, S.duration)); return state.loadWarnings.slice(); },
  validate: (obj) => validateScene(obj ? (typeof obj === 'string' ? JSON.parse(obj) : obj) : S),
  problems: () => state.loadWarnings.concat([...assetErrors.values()]),
  newLayer: (type, props = {}, extra = {}) => makeLayer(type, props, extra),
  addLayer: (type, props = {}, extra = {}) => addLayer(type, props, extra).id,
  updateLayer: (id, patch = {}) => {
    const l = byId(id); if (!l) throw new Error('No layer ' + id);
    edit(() => { const { props, keys, ...rest } = patch; Object.assign(l, rest); if (props) Object.assign(l.props, props); if (keys) Object.assign(l.keys, keys); });
    afterLoad();
    return clone(byId(id));
  },
  removeLayer: (id) => { const l = byId(id); if (!l) throw new Error('No layer ' + id); deleteLayer(l); },
  setKey: (id, prop, t, v, ease = 'inOut') => {
    const l = byId(id); if (!l) throw new Error('No layer ' + id);
    if (!animKeysOf(l.type).has(prop)) throw new Error(`"${prop}" cannot be keyframed on ${l.type}`);
    if (!isEase(ease)) throw new Error('Unknown ease ' + ease);
    edit(() => { const k = l.keys[prop] || (l.keys[prop] = []); const i = k.findIndex((x) => Math.abs(x.t - t) < 0.5 / S.fps); if (i >= 0) Object.assign(k[i], { v, ease }); else { k.push({ t, v, ease }); k.sort((a, b) => a.t - b.t); } });
  },
  /* Film vocabulary (desktop/film/cinema.js). For cutting real footage use film.json and desktop/film.mjs. */
  cinema: () => clone(schemaDoc().cinema),
  look: (name, trims = {}) => { const k = CINEMA.LOOKS[name]; if (!k) throw new Error(`Unknown look "${name}". Use ${Object.keys(CINEMA.LOOKS).join(', ')}.`); edit(() => { Object.assign(S.grade, clone(k.g), trims); }); return clone(S.grade); },
  /* Named 3D camera move, written as ordinary keyframes on the camera layer: MF.cameraMove('crane_up', {start, end, amount}). */
  cameraMove: (name, o = {}) => {
    const cam = (o.id && byId(o.id)) || S.layers.find((l) => l.type === 'camera'), p = cam.props;
    const focal = o.focal || p.focalLength || 18 / Math.tan((p.fov || 35) * Math.PI / 360);
    const keys = CINEMA.cameraKeys(name, { position: p.position, target: p.target, start: cam.start || 0, end: layerEnd(cam, S), ...o, focal });
    edit(() => { for (const [k, v] of Object.entries(keys)) cam.keys[k] = v; });
    return clone(keys);
  },
  lightRig: (name) => {
    const rig = CINEMA.LIGHT_RIGS[name]; if (!rig) throw new Error(`Unknown light rig "${name}". Use ${Object.keys(CINEMA.LIGHT_RIGS).join(', ')}.`);
    edit(() => { S.layers = S.layers.filter((l) => l.type !== 'light').concat(rig.map((l) => makeLayer('light', clone(l.props), { id: 'rig_' + l.id, name: l.name }))); });
    afterLoad();
    return rig.map((l) => 'rig_' + l.id);
  },
  seek: (t) => seek(t),
  play: () => setPlaying(true),
  pause: () => setPlaying(false),
  templates: () => Object.keys(TEMPLATES),
  useTemplate: (name) => { loadScene(TEMPLATES[name]()); seek(0); },
  ready: () => ensureAssets(),
  still: async (t = state.t) => renderStill(t),
  sheet: async (times = []) => contactSheet(times),
  render: async (opts = {}) => exportVideo(opts),
  beats: async (layerId) => detectBeats(layerId),
  gif: async (opts = {}) => exportGif(opts),
  unrealPackage: async () => exportUnrealPackage(),
  // Bring an Unreal render back: pattern like "render/mf.%04d.png" (or the first frame's path). Undoable.
  importUnreal: (patternOrFirstFrame, opts = {}) => {
    const pattern = isSeq(patternOrFirstFrame) ? patternOrFirstFrame : framePattern(patternOrFirstFrame);
    if (!pattern) throw new Error('Pass a frame pattern (render/mf.%04d.png) or the first frame (render/mf.0000.png).');
    let r; edit(() => { r = attachUnrealRender(pattern, opts); });
    return { id: r.layer.id, hidden: r.hidden, pattern };
  },
  pngZip: async (opts = {}) => exportPngZip(opts),
  enterComp: (id) => enterComp(id),
  exitComp: () => exitComp(0),
  precompose: (ids) => { state.multi = new Set(ids); state.sel = ids[0]; precompose(); return state.sel; },
  select: (ids) => { state.multi = new Set(ids); state.sel = ids[ids.length - 1] || null; attachGizmo(); renderLayerList(); renderInspector(); renderTimeline(); state.dirty = true; },
  schema: () => schemaDoc(),
  parseWords: (json) => parseWordJson(json),
  easings: EASE_NAMES,
  fonts: FONTS,
};
window.MF = MF;

/* ================= desktop bridge ================= */
async function initDesktop() {
  const D = window.foundryDesktop;
  if (!D) return;
  document.documentElement.classList.add('desktop');
  D.onScene((json, base) => {
    try { if (base) state.assetBase = base; loadScene(json, { undoable: true, fromDisk: true }); seek(Math.min(state.t, S.duration)); toast(state.loadWarnings.length ? `Scene file reloaded with ${state.loadWarnings.length} problem(s)` : 'Scene file changed: reloaded'); }
    catch (e) { toast('Scene file has an error: ' + e.message); }
  });
  const job = await D.renderJob();
  if (job) state.headless = true;
  if (job && job.kind === 'batch') { await runBatch(D, job); return; }
  if (job) { await runJob(D, job); return; }
  const initial = await D.initialScene();
  if (initial && initial.json) {
    state.assetBase = initial.base || '';
    try { loadScene(initial.json, { undoable: false, fromDisk: true }); seek(S.duration * 0.4); hist.undo.length = 0; } catch (e) { toast('Could not open scene file: ' + e.message); }
  }
}
/* Many stills and clips from one launch (film.mjs uses this): starting the app is the slow part of a short shot. */
async function runBatch(D, job) {
  try {
    for (let i = 0; i < job.items.length; i++) {
      const it = job.items[i], t0 = performance.now();
      state.assetBase = it.base || ''; assetErrors.clear();
      const problems = validateScene(it.scene);
      loadScene(it.scene, { undoable: false, fromDisk: true });
      let blob, frames = 1, warnings;
      if (it.kind === 'still') { blob = await renderStill(it.at || 0); warnings = blob.warnings || []; }
      else { const r = await exportVideo({ format: 'mp4', mbps: it.mbps || 24, onProgress: (f) => D.progress((i + f) / job.items.length, it.label || it.out) }); blob = r.blob; frames = r.frames; warnings = r.warnings; }
      await D.writeItem(i, new Uint8Array(await blob.arrayBuffer()), { frames, secs: +((performance.now() - t0) / 1000).toFixed(1), warnings: problems.concat(warnings) });
    }
    await D.jobDone({ ok: true, info: { kind: 'batch', items: job.items.length } });
  } catch (e) { await D.jobDone({ ok: false, error: e.message || String(e) }); }
}
/* Headless jobs from the CLI. Every job reports problems; --strict turns them into a failure. */
async function runJob(D, job) {
  try {
    state.assetBase = job.base || '';
    if (job.kind === 'schema') { await D.jobDone({ ok: true, text: JSON.stringify(schemaDoc(), null, 2) }); return; }
    const raw = job.scene;
    const problems = validateScene(raw);
    loadScene(raw, { undoable: false, fromDisk: true });
    if (job.kind === 'validate') {
      const assetProblems = await ensureAssets();
      const all = problems.concat(assetProblems);
      await D.jobDone({ ok: all.length === 0, text: JSON.stringify({ ok: all.length === 0, problems: all, layers: S.layers.length, duration: S.duration, size: [S.width, S.height] }, null, 2), soft: true });
      return;
    }
    const strictFail = (w) => job.strict && w.length ? `Strict mode: ${w.length} problem(s):\n- ` + w.join('\n- ') : null;
    if (job.kind === 'still' || job.kind === 'sheet') {
      const times = job.times && job.times.length ? job.times : [];
      const blob = job.kind === 'sheet' || times.length > 1 ? await contactSheet(times) : await renderStill(times[0] ?? S.duration * 0.4, { transparent: !!job.transparent });
      const warnings = problems.concat(blob.warnings || []);
      const sf = strictFail(warnings); if (sf) throw new Error(sf);
      await D.jobDone({ ok: true, bytes: new Uint8Array(await blob.arrayBuffer()), info: { kind: job.kind, times, warnings } });
      return;
    }
    if (job.kind === 'ueattach') {
      const r = attachUnrealRender(job.pattern, { frames: job.frames, bottom: !!job.bottom });
      const sf = strictFail(problems); if (sf) throw new Error(sf);
      await D.jobDone({ ok: true, text: JSON.stringify(ROOT, null, 2), info: { kind: 'ueattach', layer: r.layer.id, hidden: r.hidden } });
      return;
    }
    if (job.kind === 'unreal') {
      const pkg = await exportUnrealPackage({ onProgress: (f, msg) => D.progress(f, msg) });
      const warnings = problems.concat(pkg.warnings);
      const sf = strictFail(warnings); if (sf) throw new Error(sf);
      for (const [name, bytes] of Object.entries(pkg.files)) await D.writeOut(name, bytes);
      await D.jobDone({ ok: true, info: { kind: 'unreal', objects: pkg.objects, frames: pkg.frames, files: Object.keys(pkg.files), warnings } });
      return;
    }
    if (job.kind === 'frames') {
      const res = await exportFrames({ from: job.from ?? 0, to: job.to ?? null, transparent: job.transparent ?? true, onFrame: (f, blob) => blob.arrayBuffer().then((ab) => D.writeFrame(f, new Uint8Array(ab))), onProgress: (f, msg) => D.progress(f, msg) });
      const warnings = problems.concat(res.warnings);
      const sf = strictFail(warnings); if (sf) throw new Error(sf);
      await D.jobDone({ ok: true, info: { kind: 'frames', frames: res.frames, warnings } });
      return;
    }
    const prog = (f, msg) => D.progress(f, msg);
    const res = job.format === 'gif' ? await exportGif({ from: job.from ?? 0, to: job.to ?? null, fps: job.gifFps || 15, width: job.gifWidth || 540, onProgress: prog })
      : job.format === 'zip' ? await exportPngZip({ from: job.from ?? 0, to: job.to ?? null, transparent: !job.opaque, onProgress: prog })
      : await exportVideo({ format: job.format || 'mp4', mbps: job.mbps || 14, from: job.from ?? 0, to: job.to ?? null, transparent: !!job.transparent, onProgress: prog });
    const warnings = problems.concat(res.warnings);
    const sf = strictFail(warnings); if (sf) throw new Error(sf);
    await D.jobDone({ ok: true, bytes: new Uint8Array(await res.blob.arrayBuffer()), info: { codec: res.codec, audio: res.audio, frames: res.frames, format: res.format, warnings } });
  } catch (e) { await D.jobDone({ ok: false, error: e.message || String(e) }); }
}

/* ================= boot ================= */
function boot() {
  try { const saved = localStorage.getItem('motion-foundry:scene'); if (saved && !window.foundryDesktop) { state.loadWarnings = validateScene(JSON.parse(saved)); ROOT = S = normalizeScene(JSON.parse(saved)); } } catch {}
  initChrome();
  initViewport();
  // Open on a representative frame, not the fade-in at 0s.
  state.t = frameSnap(S.duration * 0.4);
  fitStage();
  skipAutosave = true;
  changed();
  hist.undo.length = 0; $('#undoBtn').disabled = true;
  requestAnimationFrame(tick);
  initDesktop().catch((e) => console.error(e));
  if (!('VideoEncoder' in window)) $('#stageMsg').textContent = 'This browser cannot export video. Use Chrome, Edge or the desktop app.';
}
boot();
