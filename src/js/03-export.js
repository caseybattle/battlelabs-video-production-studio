/* ================= fonts ================= */
const sceneFontCache = new Map();
async function loadSceneFonts() {
  const ps = [];
  for (const f of S.fonts || []) {
    const key = f.family + '|' + f.src + '|' + (f.weight || '') + '|' + (f.style || '');
    if (!sceneFontCache.has(key)) {
      sceneFontCache.set(key, (async () => {
        const face = new FontFace(f.family, await srcToArrayBuffer(f.src), { weight: String(f.weight || 'normal'), style: f.style || 'normal' });
        await face.load(); document.fonts.add(face); state.dirty = true; capCache.clear();
      })().catch(() => assetError(f.src, `Font "${f.family}"`)));
    }
    ps.push(sceneFontCache.get(key));
  }
  await Promise.all(ps);
}
const probe = mkCanvas().getContext('2d');
/* A font is "present" if text set in it measures differently from both generic fallbacks. */
function fontPresent(family, weight = 400, italic = false) {
  const s = 'Handgloves 0123 WMwm', pre = `${italic ? 'italic ' : ''}${weight} 40px `;
  probe.font = pre + 'monospace'; const m1 = probe.measureText(s).width;
  probe.font = pre + `"${family}", monospace`; const f1 = probe.measureText(s).width;
  probe.font = pre + 'serif'; const m2 = probe.measureText(s).width;
  probe.font = pre + `"${family}", serif`; const f2 = probe.measureText(s).width;
  return Math.abs(m1 - f1) > 0.01 || Math.abs(m2 - f2) > 0.01;
}

/* ================= asset readiness ================= */
async function ensureAssets() {
  sync3D();
  await loadSceneFonts();
  const waits = [], fontChecks = [];
  const scan = () => { for (const l of S.layers) layerAssets(l, waits, fontChecks); };
  scan();
  for (const cid of Object.keys(ROOT.comps || {})) inComp(cid, () => { sync3D(); scan(); });
  if (S.world.env === 'hdri' && S.world.hdri) waits.push(loadHdri(S.world.hdri).then((r) => hdriReady.set(S.world.hdri, r)).catch(() => {}));
  if (S.grade.lut) { currentLut(); if (lutPromise) waits.push(lutPromise); }
  await Promise.all(waits);
  await document.fonts.ready;
  const warn = [];
  const seen = new Set();
  for (const p of fontChecks) {
    const k = p.font + p.weight + p.italic;
    if (seen.has(k)) continue; seen.add(k);
    if (!fontPresent(p.font, p.weight, p.italic)) warn.push(`Font "${p.font}" ${p.weight}${p.italic ? ' italic' : ''} is not available; a fallback font was used.`);
  }
  for (const l of S.layers) if (l.type === 'comp' && !(ROOT.comps || {})[l.props.comp]) warn.push(`Comp layer "${l.name}" points at missing composition "${l.props.comp}".`);
  return warn.concat([...assetErrors.values()]);
}
function layerAssets(l, waits, fontChecks) {
  {
    const p = l.props;
    if (l.type === 'model') { const o = objs.get(l.id); if (o && o.ready) waits.push(o.ready); else if (!p.src) assetError('(no file)', `3D model layer "${l.name}"`); }
    if (l.type === 'image') { const e = getImage(p.src); if (e) waits.push(e.p); else assetError('(no file)', `Image layer "${l.name}"`); }
    if (l.type === 'video' && isSeq(p.src)) { const e = getImage(seqFrameSrc(p.src, seqIndex(l, l.start || 0))); if (e) waits.push(e.p); }
    else if (l.type === 'video') { const e = getVideo(l); if (e) waits.push(e.p); else assetError('(no file)', `Video layer "${l.name}"`); }
    if (l.type === 'mesh' && p.texture) { const e = getTexture(p.texture); if (e) waits.push(e.p); }
    if (l.type === 'audio' && p.src) waits.push(decodeSrc(p.src).then((b) => { if (!b) assetError(p.src, `Audio "${l.name}"`); }));
    if (l.drive) for (const dr of Object.values(l.drive)) if (dr && dr.source) waits.push(analysisFor(dr.source));
    if (l.type === 'lettering') { const st = LETTER_STYLES[p.style] || LETTER_STYLES.chrome, f = { font: p.font || st.font, weight: p.weight || st.weight }; waits.push(document.fonts.load(`${f.weight} 100px "${f.font}"`, p.text || 'A').catch(() => {})); fontChecks.push(f); }
    if (l.type === 'fx') waits.push(FX.fonts());
    if (l.type === 'text' || l.type === 'captions') {
      waits.push(document.fonts.load(fontStr(p, 40), (p.text || p.srt || 'Aa').slice(0, 200)).catch(() => {}));
      fontChecks.push(p);
    }
  }
}
const layerOn = layerActive;
async function seekAllVideos(t, depth = 0) {
  const ps = [];
  const tr = depth ? null : activeTransition(t), live = !!(tr && tr.live);
  const layerActive = (l, tt, s) => (live ? layerOn(l, Math.min(tt, tr.t - 1e-4), s) || layerOn(l, Math.max(tt, tr.t), s) : layerOn(l, tt, s));
  for (const l of S.layers) {
    if (l.type === 'video' && isSeq(l.props.src) && layerActive(l, t, S)) { const e = seqFrame(l, t); if (e) ps.push(e.p); continue; }
    if (l.type === 'fx' && layerActive(l, t, S)) { ps.push(renderFx(l, t)); continue; }
    if (l.type === 'comp' && depth < 4 && layerActive(l, t, S)) {
      const sub = (ROOT.comps || {})[l.props.comp];
      if (sub) { const lt = compLocalTime(l, sub, t); inComp(l.props.comp, () => { ps.push(seekAllVideos(lt, depth + 1)); }); }
    }
    if (l.type === 'video' && layerActive(l, t, S)) { const e = getVideo(l); if (e && e.ready) ps.push(seekVideo(e.v, videoTimeFor(l, t), l.name)); }
    if (l.type === 'mesh' && l.props.texture && isVideoSrc(l.props.texture) && layerActive(l, t, S)) {
      const e = getTexture(l.props.texture);
      if (e && e.ready && e.v.duration) ps.push(seekVideo(e.v, (t - (l.start || 0)) % e.v.duration, 'texture').then(() => { e.tex.needsUpdate = true; }));
    }
  }
  await Promise.all(ps);
}
function pauseAllMedia() {
  for (const e of vidCache.values()) e.v.pause();
  for (const e of texCache.values()) if (e.v) e.v.pause();
  if (typeof audioEls !== 'undefined') for (const a of audioEls.values()) a.pause();
}

/* ================= audio: decoding, analysis, beats, waveform ================= */
const audioBufCache = new Map();
let decodeCtx = null;
function decodeSrc(src) {
  if (!audioBufCache.has(src)) {
    audioBufCache.set(src, (async () => {
      decodeCtx = decodeCtx || new OfflineAudioContext(2, 48000, 48000);
      const ab = await srcToArrayBuffer(src);
      return await decodeCtx.decodeAudioData(ab.slice(0));
    })().catch(() => null));
  }
  return audioBufCache.get(src);
}
/* Per-source loudness envelopes (100 Hz) for all / bass / mid / high, normalized to 0..1. */
const analysisCache = new Map();
const analysisReady = new Map();
function analysisFor(layerId) {
  const l = byId(layerId);
  if (!l || !l.props.src) return Promise.resolve(null);
  const src = l.props.src;
  if (!analysisCache.has(src)) {
    analysisCache.set(src, decodeSrc(src).then((buf) => {
      if (!buf) return null;
      const sr = buf.sampleRate, n = buf.length, ch = buf.numberOfChannels;
      const mono = new Float32Array(n);
      for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / ch; }
      const rate = 100, win = Math.floor(sr / rate), frames = Math.ceil(n / win);
      const a1 = 1 - Math.exp(-2 * Math.PI * 150 / sr), a2 = 1 - Math.exp(-2 * Math.PI * 2000 / sr);
      const out = { rate, all: new Float32Array(frames), bass: new Float32Array(frames), mid: new Float32Array(frames), high: new Float32Array(frames), duration: buf.duration };
      let l1 = 0, l2 = 0;
      for (let f = 0; f < frames; f++) {
        let sa = 0, sb = 0, sm = 0, sh = 0; const e = Math.min(n, (f + 1) * win);
        for (let i = f * win; i < e; i++) { const x = mono[i]; l1 += a1 * (x - l1); l2 += a2 * (x - l2); sa += x * x; sb += l1 * l1; sm += (l2 - l1) * (l2 - l1); sh += (x - l2) * (x - l2); }
        const c = Math.max(1, e - f * win);
        out.all[f] = Math.sqrt(sa / c); out.bass[f] = Math.sqrt(sb / c); out.mid[f] = Math.sqrt(sm / c); out.high[f] = Math.sqrt(sh / c);
      }
      for (const k of ['all', 'bass', 'mid', 'high']) {
        const arr = out[k], sorted = Array.from(arr).sort((a, b) => a - b), p95 = sorted[Math.floor(sorted.length * 0.95)] || 1;
        for (let i = 0; i < arr.length; i++) arr[i] = Math.min(1, arr[i] / (p95 || 1));
      }
      analysisReady.set(src, out); state.dirty = true;
      return out;
    }));
  }
  return analysisCache.get(src);
}
function audioLevel(layerId, t, band = 'all') {
  const l = byId(layerId);
  if (!l || !l.props.src) return 0;
  const a = analysisReady.get(l.props.src);
  if (!a) { analysisFor(layerId); return 0; }
  if (!layerActive(l, t, S)) return 0;
  const st = (l.props.offset || 0) + (t - (l.start || 0)) * (l.props.speed || 1);
  const arr = a[band] || a.all, f = st * a.rate, i = Math.floor(f);
  if (i < 0 || i >= arr.length - 1) return 0;
  return arr[i] + (arr[i + 1] - arr[i]) * (f - i);
}
/* Onset detection: spectral-flux-like rise in loudness, adaptive threshold, min gap. Returns source-time seconds. */
async function detectBeats(layerId, minGap = 0.28) {
  const a = await analysisFor(layerId);
  if (!a) return [];
  const e = a.bass.map((v, i) => v * 0.6 + a.all[i] * 0.4);
  const flux = new Float32Array(e.length);
  for (let i = 1; i < e.length; i++) flux[i] = Math.max(0, e[i] - e[i - 1]);
  const beats = []; const W = 50;
  for (let i = 1; i < flux.length - 1; i++) {
    let s = 0, c = 0; for (let j = Math.max(0, i - W); j < Math.min(flux.length, i + W); j++) { s += flux[j]; c++; }
    const thr = (s / c) * 2.2 + 0.015;
    if (flux[i] > thr && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1]) {
      const t = i / a.rate;
      if (!beats.length || t - beats[beats.length - 1] >= minGap) beats.push(t);
    }
  }
  return beats;
}
const peakCache = new Map();
async function waveformPeaks(src, n = 400) {
  const key = src + '|' + n;
  if (!peakCache.has(key)) peakCache.set(key, decodeSrc(src).then((buf) => {
    if (!buf) return null;
    const d = buf.getChannelData(0), step = Math.max(1, Math.floor(d.length / n)), out = new Float32Array(n);
    for (let i = 0; i < n; i++) { let m = 0; for (let j = i * step; j < Math.min(d.length, (i + 1) * step); j += 8) m = Math.max(m, Math.abs(d[j])); out[i] = m; }
    return { peaks: out, duration: buf.duration };
  }));
  return peakCache.get(key);
}

/* ================= audio mix ================= */
/* Audio sources on this timeline, including audio inside nested comps (shifted onto this timeline). */
function audioSources(depth = 0) {
  const out = [];
  for (const l of S.layers) {
    if (l.visible === false) continue;
    if (l.type === 'comp' && depth < 4) {
      const sub = (ROOT.comps || {})[l.props.comp];
      if (!sub) continue;
      if ((l.props.speed || 1) !== 1 || l.props.loop) { assetError(l.props.comp, `Audio inside comp "${l.name}" (it uses speed or loop, so it is not mixed)`); continue; }
      const shift = (l.start || 0) - (l.props.offset || 0), cEnd = layerEnd(l, S);
      inComp(l.props.comp, () => {
        for (const x of audioSources(depth + 1)) {
          const L = clone(x.l);
          L.start = Math.max(l.start || 0, (x.l.start || 0) + shift);
          L.end = Math.min(cEnd, layerEnd(x.l, S) + shift);
          L.props.offset = (x.l.props.offset || 0) + Math.max(0, (l.start || 0) - ((x.l.start || 0) + shift)) * x.rate;
          for (const arr of Object.values(L.keys || {})) for (const k of arr) k.t += shift;
          if (L.props.duckUnder) L.props.duckUnder = '';   // duck sources are resolved per composition
          if (L.end > L.start) out.push({ ...x, l: L });
        }
      });
      continue;
    }
    if (!l.props.src || isSeq(l.props.src)) continue;
    if (l.type === 'audio') out.push({ l, src: l.props.src, rate: 1 });
    if (l.type === 'video' && ((l.props.volume ?? 1) > 0 || (l.keys.volume && l.keys.volume.length))) out.push({ l, src: l.props.src, rate: l.props.speed || 1 });
  }
  return out;
}
/* Gain over time for one source: keyed volume x fades x ducking. */
function gainAt(l, t) {
  let g = valueAt(l, 'volume', t) ?? 1;
  const st = l.start || 0, en = layerEnd(l, S);
  if (l.props.fadeIn > 0) g *= clamp((t - st) / l.props.fadeIn);
  if (l.props.fadeOut > 0) g *= clamp((en - t) / l.props.fadeOut);
  if (l.props.duckUnder) {
    const lv = audioLevel(l.props.duckUnder, t, 'all');
    g *= 1 - (l.props.duckAmount ?? 0.6) * clamp((lv - 0.06) / 0.14);
  }
  return Math.max(0, g);
}
async function mixAudio(from = 0, to = S.duration, sampleRate = 48000) {
  const srcs = audioSources();
  if (!srcs.length) return null;
  const span = Math.max(0.01, to - from);
  const ctx = new OfflineAudioContext(2, Math.ceil(span * sampleRate), sampleRate);
  let any = false;
  for (const { l, src, rate } of srcs) {
    const buf = await decodeSrc(src);
    if (!buf) { assetError(src, `Audio for "${l.name}"`); continue; }
    if (l.props.duckUnder) await analysisFor(l.props.duckUnder);
    const st = Math.max(from, l.start || 0), en = Math.min(to, layerEnd(l, S));
    if (en <= st) continue;
    const node = ctx.createBufferSource();
    node.buffer = buf; node.playbackRate.value = rate;
    const gain = ctx.createGain();
    const steps = Math.max(2, Math.ceil((en - st) * 100));
    const curve = new Float32Array(steps);
    for (let i = 0; i < steps; i++) curve[i] = gainAt(l, st + (en - st) * i / (steps - 1));
    gain.gain.setValueCurveAtTime(curve, st - from, en - st);
    node.connect(gain).connect(ctx.destination);
    const ramp = l.keys && l.keys.speed && l.keys.speed.length;
    if (ramp) {
      const rc = new Float32Array(steps);
      for (let i = 0; i < steps; i++) rc[i] = Math.max(0.05, valueAt(l, 'speed', st + (en - st) * i / (steps - 1)));
      node.playbackRate.setValueCurveAtTime(rc, st - from, en - st);
      node.start(st - from, videoTimeFor(l, st));
      node.stop(en - from);
    } else {
      const srcOffset = (l.props.offset || 0) + (st - (l.start || 0)) * rate;
      node.start(st - from, srcOffset, (en - st) * rate);
    }
    any = true;
  }
  if (!any) return null;
  return await ctx.startRendering();
}

/* ================= video export =================
   Frames are rendered one at a time (seek -> draw -> encode), so output never drops frames. */
async function pickVideoCodec(fmt, W, H, bitrate, alpha) {
  const cands = fmt === 'mp4'
    ? ['avc1.640033', 'avc1.4d0033', 'avc1.640034', 'avc1.42003e']
    : ['vp09.00.40.08', 'vp09.00.10.08', 'vp8'];
  for (const codec of cands) {
    const cfg = { codec, width: W, height: H, bitrate, framerate: S.fps, ...(alpha ? { alpha: 'keep', hardwareAcceleration: 'prefer-software' } : {}), ...(codec.startsWith('avc') ? { avc: { format: 'avc' } } : {}) };
    try { const r = await VideoEncoder.isConfigSupported(cfg); if (r.supported) return r.config; } catch {}
  }
  return null;
}
async function pickAudioCodec(fmt) {
  const cands = fmt === 'mp4' ? [['mp4a.40.2', 'aac'], ['opus', 'opus']] : [['opus', 'opus']];
  for (const [codec, mux] of cands) {
    const cfg = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 };
    try { const r = await AudioEncoder.isConfigSupported(cfg); if (r.supported) return { cfg: r.config, mux }; } catch {}
  }
  return null;
}
const BT709 = { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false };

/* Browsers turn canvas pixels into video with the old SD colour matrix. HD players expect BT.709, so do it here. */
let yuvCtx = null, yuvBuf = null;
function frame709(src, W, H, init) {
  if (W % 2 || H % 2) return new VideoFrame(src, init);
  if (!yuvCtx || yuvCtx.canvas.width !== W || yuvCtx.canvas.height !== H) { yuvCtx = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true, alpha: false }); yuvBuf = new Uint8Array(W * H * 3 / 2); }
  yuvCtx.drawImage(src, 0, 0, W, H);
  const d = new Uint32Array(yuvCtx.getImageData(0, 0, W, H).data.buffer), o = yuvBuf, w2 = W >> 1, U = W * H, V = U + (U >> 2);
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = y * W + x, a = d[i], b = d[i + 1], c = d[i + W], e = d[i + W + 1];
    o[i] = (11966 * (a & 255) + 40254 * (a >> 8 & 255) + 4064 * (a >> 16 & 255) + 1081344) >> 16;
    o[i + 1] = (11966 * (b & 255) + 40254 * (b >> 8 & 255) + 4064 * (b >> 16 & 255) + 1081344) >> 16;
    o[i + W] = (11966 * (c & 255) + 40254 * (c >> 8 & 255) + 4064 * (c >> 16 & 255) + 1081344) >> 16;
    o[i + W + 1] = (11966 * (e & 255) + 40254 * (e >> 8 & 255) + 4064 * (e >> 16 & 255) + 1081344) >> 16;
    const r = (a & 255) + (b & 255) + (c & 255) + (e & 255), g = (a >> 8 & 255) + (b >> 8 & 255) + (c >> 8 & 255) + (e >> 8 & 255), l = (a >> 16 & 255) + (b >> 16 & 255) + (c >> 16 & 255) + (e >> 16 & 255), j = (y >> 1) * w2 + (x >> 1);
    o[U + j] = (-6596 * r - 22189 * g + 28784 * l + 33685504) >> 18;
    o[V + j] = (28784 * r - 26145 * g - 2639 * l + 33685504) >> 18;
  }
  return new VideoFrame(o, { ...init, format: 'I420', codedWidth: W, codedHeight: H, colorSpace: BT709 });
}

async function exportVideo({ format = 'mp4', mbps = 14, from = 0, to = null, transparent = false, motionBlur = null, onProgress = () => {}, signal } = {}) {
  if (typeof VideoEncoder === 'undefined') throw new Error('This browser cannot encode video (WebCodecs missing). Use Chrome, Edge, or the desktop app.');
  if (transparent) format = 'webm';
  const W = S.width, H = S.height, fps = S.fps;
  const f0 = Math.max(0, Math.round(from * fps)), f1 = Math.min(Math.round(S.duration * fps), Math.round((to ?? S.duration) * fps));
  const total = f1 - f0;
  if (total <= 0) throw new Error(`Empty frame range ${from}–${to}.`);
  let vcfg = await pickVideoCodec(format, W, H, mbps * 1e6, transparent);
  if (!vcfg && format === 'mp4') { format = 'webm'; vcfg = await pickVideoCodec('webm', W, H, mbps * 1e6, false); }
  if (!vcfg) throw new Error(transparent ? 'This system cannot encode transparent video (VP9 with alpha). For a transparent master use a PNG sequence: in the desktop app run --frames scene.json --out folder, or save transparent stills.' : `No video encoder for ${W}×${H} in this browser.`);
  state.exporting = true;
  const wasPlaying = state.playing; state.playing = false;
  pauseAllMedia();
  const prevTransparent = state.transparent; state.transparent = transparent;
  let warnings = [];
  try {
    onProgress(0, 'Loading assets…');
    warnings = await ensureAssets();
    onProgress(0, 'Mixing audio…');
    const mixed = transparent ? null : await mixAudio(f0 / fps, f1 / fps);
    const acodec = mixed ? await pickAudioCodec(format) : null;
    const target = format === 'mp4' ? new Mp4Target() : new WebmTarget();
    const muxer = format === 'mp4'
      ? new Mp4Muxer({ target, fastStart: 'in-memory', firstTimestampBehavior: 'offset', video: { codec: 'avc', width: W, height: H, frameRate: fps }, ...(acodec ? { audio: { codec: acodec.mux, numberOfChannels: 2, sampleRate: 48000 } } : {}) })
      : new WebmMuxer({ target, firstTimestampBehavior: 'offset', video: { codec: vcfg.codec.startsWith('vp8') ? 'V_VP8' : 'V_VP9', width: W, height: H, frameRate: fps, ...(transparent ? { alpha: true } : {}) }, ...(acodec ? { audio: { codec: 'A_OPUS', numberOfChannels: 2, sampleRate: 48000 } } : {}) });
    let encErr = null;
    const venc = new VideoEncoder({
      output: (c, m) => { if (m && m.decoderConfig) m.decoderConfig.colorSpace = BT709; muxer.addVideoChunk(c, m); },
      error: (e) => { encErr = e; },
    });
    venc.configure(vcfg);
    const useMB = motionBlur ?? S.motionBlur.enabled;
    for (let i = 0; i < total; i++) {
      if (signal && signal.aborted) throw new Error('Render cancelled.');
      if (encErr) throw encErr;
      const t = (f0 + i) / fps;
      await seekAllVideos(t);
      renderFrame(t, { shot: true, mb: useMB });
      const stampT = { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }, frame = transparent ? new VideoFrame(view, { ...stampT, alpha: 'keep' }) : frame709(view, W, H, stampT);
      venc.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();
      if (venc.encodeQueueSize > 6) await new Promise((r) => { const chk = () => (venc.encodeQueueSize <= 2 ? r() : setTimeout(chk, 2)); chk(); });
      if (i % 3 === 0) { onProgress(i / total, `Frame ${i + 1} of ${total}`); await new Promise((r) => setTimeout(r, 0)); }
    }
    await venc.flush();
    if (encErr) throw encErr;
    if (mixed && acodec) {
      onProgress(1, 'Encoding audio…');
      const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => { encErr = e; } });
      aenc.configure(acodec.cfg);
      const chunk = 4800, L = mixed.getChannelData(0), R = mixed.getChannelData(1);
      for (let o = 0; o < mixed.length; o += chunk) {
        const n = Math.min(chunk, mixed.length - o);
        const data = new Float32Array(n * 2);
        data.set(L.subarray(o, o + n), 0); data.set(R.subarray(o, o + n), n);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(o * 1e6 / 48000), data });
        aenc.encode(ad); ad.close();
      }
      await aenc.flush();
      if (encErr) throw encErr;
    }
    muxer.finalize();
    onProgress(1, 'Done');
    const mime = format === 'mp4' ? 'video/mp4' : 'video/webm';
    return { blob: new Blob([target.buffer], { type: mime }), format, codec: vcfg.codec, audio: acodec ? acodec.mux : null, frames: total, warnings };
  } finally {
    state.exporting = false;
    state.transparent = prevTransparent;
    state.playing = wasPlaying;
    state.dirty = true;
  }
}

/* PNG frames, one call per frame (used for image sequences and transparent masters). */
async function exportFrames({ from = 0, to = null, transparent = true, onFrame, onProgress = () => {}, signal } = {}) {
  const fps = S.fps, f0 = Math.round(from * fps), f1 = Math.min(Math.round(S.duration * fps), Math.round((to ?? S.duration) * fps));
  state.exporting = true; pauseAllMedia();
  const prevT = state.transparent; state.transparent = transparent;
  try {
    const warnings = await ensureAssets();
    for (let f = f0; f < f1; f++) {
      if (signal && signal.aborted) throw new Error('Render cancelled.');
      const t = f / fps;
      await seekAllVideos(t);
      renderFrame(t, { shot: true, mb: S.motionBlur.enabled });
      const blob = await new Promise((r) => view.toBlob(r, 'image/png'));
      await onFrame(f, blob);
      onProgress((f - f0 + 1) / (f1 - f0), `Frame ${f - f0 + 1} of ${f1 - f0}`);
    }
    return { frames: f1 - f0, warnings };
  } finally { state.exporting = false; state.transparent = prevT; state.dirty = true; }
}

/* Animated GIF: frames at a reduced size and rate, one palette per frame (good for UI loops, stickers, previews). */
async function exportGif({ from = 0, to = null, fps = 15, width = 540, onProgress = () => {}, signal } = {}) {
  const end = to ?? S.duration, n = Math.max(1, Math.round((end - from) * fps));
  const w = Math.max(16, Math.round(Math.min(width, S.width))), h = Math.round(w * S.height / S.width);
  const small = mkCanvas(); small.width = w; small.height = h;
  const sx = small.getContext('2d', { willReadFrequently: true });
  const gif = GIFEncoder();
  state.exporting = true; pauseAllMedia();
  try {
    const warnings = await ensureAssets();
    for (let i = 0; i < n; i++) {
      if (signal && signal.aborted) throw new Error('Render cancelled.');
      const t = from + i / fps;
      await seekAllVideos(t);
      renderFrame(t, { shot: true, mb: S.motionBlur.enabled });
      sx.drawImage(view, 0, 0, w, h);
      const { data } = sx.getImageData(0, 0, w, h);
      const palette = quantize(data, 256);
      gif.writeFrame(applyPalette(data, palette), w, h, { palette, delay: Math.round(1000 / fps) });
      onProgress((i + 1) / n, `GIF frame ${i + 1} of ${n}`);
      if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    gif.finish();
    return { blob: new Blob([gif.bytes()], { type: 'image/gif' }), format: 'gif', codec: `gif ${w}×${h} @${fps}fps`, audio: null, frames: n, warnings };
  } finally { state.exporting = false; state.dirty = true; }
}
/* PNG sequence in one .zip (transparent by default): the portable way to hand an alpha master to another editor. */
async function exportPngZip({ from = 0, to = null, transparent = true, onProgress = () => {}, signal } = {}) {
  const files = {};
  const res = await exportFrames({ from, to, transparent, signal, onProgress, onFrame: async (f, blob) => { files[`frame_${String(f).padStart(5, '0')}.png`] = new Uint8Array(await blob.arrayBuffer()); } });
  const zipped = zipSync(files, { level: 0 });
  return { blob: new Blob([zipped], { type: 'application/zip' }), format: 'zip', codec: `PNG sequence${transparent ? ' with alpha' : ''}`, audio: null, frames: res.frames, warnings: res.warnings };
}

/* In a hidden job window toBlob waits for idle time and a GPU copy that nobody is asking for (7 s a picture). Reading a
   pixel first brings the canvas to memory, and OffscreenCanvas encodes right away. */
function viewPng() {
  if (!state.headless) return new Promise((r) => view.toBlob(r, 'image/png'));
  view.getContext('2d').getImageData(0, 0, 1, 1);
  const c = new OffscreenCanvas(view.width, view.height); c.getContext('2d').drawImage(view, 0, 0);
  return c.convertToBlob({ type: 'image/png' });
}
async function renderStill(t = state.t, { transparent = false } = {}) {
  state.exporting = true; pauseAllMedia();
  const prevT = state.transparent; state.transparent = transparent;
  try {
    const warnings = await ensureAssets();
    await seekAllVideos(t);
    renderFrame(t, { shot: true, mb: S.motionBlur.enabled });
    const blob = await viewPng();
    blob.warnings = warnings;
    return blob;
  } finally { state.exporting = false; state.transparent = prevT; state.dirty = true; }
}

/* Contact sheet: several times on one labeled image, for fast review. */
async function contactSheet(times, { cols = 0, thumbW = 360 } = {}) {
  times = times.length ? times : [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => +(S.duration * f).toFixed(2));
  cols = cols || Math.min(5, times.length);
  const rows = Math.ceil(times.length / cols);
  const tw = thumbW, th = Math.round(tw * S.height / S.width), pad = 12, lab = 28;
  const c = mkCanvas(); c.width = cols * (tw + pad) + pad; c.height = rows * (th + pad + lab) + pad;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f3ef'; g.fillRect(0, 0, c.width, c.height);
  let warnings = [];
  for (let i = 0; i < times.length; i++) {
    const b = await renderStill(times[i]);
    warnings = b.warnings;
    const x = pad + (i % cols) * (tw + pad), y = pad + Math.floor(i / cols) * (th + pad + lab);
    g.drawImage(view, x, y, tw, th);
    g.fillStyle = '#23221f'; g.font = '600 18px Inter, system-ui, sans-serif';
    g.fillText(`${times[i].toFixed(2)}s · frame ${Math.round(times[i] * S.fps)}`, x, y + th + 21);
  }
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  blob.warnings = warnings;
  return blob;
}

/* ================= Unreal Engine bridge =================
   Packages the current timeline's 3D for Unreal: shot.glb (geometry + materials, one node per mesh named
   "<layerId>__<n>", in object space), shot.json (every frame's transforms already in Unreal space: Z-up, cm,
   left-handed), and mf_unreal_render.py, which rebuilds the shot as a Level Sequence and renders it with Movie
   Render Queue to PNG frames that come back in as a layer. Coordinates: UE = (-z, x, y) * 100; quaternions
   (x, y, z, w) -> (z, -x, -y, w). */
const UNREAL_SCRIPT = /*UNREAL_SCRIPT*/'';
const toUE = (v) => [+(-v.z * 100).toFixed(2), +(v.x * 100).toFixed(2), +(v.y * 100).toFixed(2)];
const quatUE = (q) => [+q.z.toFixed(6), +(-q.x).toFixed(6), +(-q.y).toFixed(6), +q.w.toFixed(6)];
/* Scene world -> Unreal atmosphere, in Unreal's own units so the script only applies numbers.
   Exponential height fog: Unreal divides FogDensity and FogHeightFalloff by 1000 internally, so the extinction is
   FogDensity/1000 per cm. The preview's linear fog is 50% at the midpoint of near..far; FogDensity = 1386 / span_cm
   (2 ln 2 * 1000 / span) makes Unreal's fog 50% there too and ~94% at fogFar, so the two agree through the middle
   of the range instead of only at the far end. Falloff 1000 / (fogHeight in cm) halves the density about every
   fogHeight going up. Approximations: calibrate against the first Unreal frame.
   cutoffCm: in alpha output, fog stops just past the farthest object so empty background pixels stay transparent. */
function unrealAtmosphere(w, cutoffCm = 0) {
  const out = w.unrealOutput === 'plate' ? 'plate' : 'alpha';
  const rgb = hexToRgb(w.fogColor || '#ffffff').map((c) => +(c / 255).toFixed(4));
  const span = Math.max(0.5, (+w.fogFar || 26) - (+w.fogNear || 0)) * 100;
  return {
    output: out,
    fog: w.fog ? {
      color: rgb,
      density: +Math.min(10, 1386 / span).toFixed(4),
      // Unreal clamps FogHeightFalloff at 2 (calibration 2026-11-26), so fog heights under 5 world units all
      // behave like 5; clamping here keeps the shot file honest about what renders.
      heightFalloff: +Math.min(2, 1000 / (Math.max(0.2, +w.fogHeight || 4) * 100)).toFixed(4),
      startCm: +Math.max(0, (+w.fogNear || 0) * 100).toFixed(1),
      // Volumetric fog fills the air in front of an empty background, so in alpha output it makes the background
      // semi-opaque (calibration: alpha 80/255) and washes the objects; it only renders in plate output.
      volumetric: out === 'plate' && !!w.volumetricFog,
      glow: clamp(+w.fogGlow || 0),
      cutoffCm: out === 'alpha' && cutoffCm > 0 ? +cutoffCm.toFixed(0) : 0,
    } : null,
    lightShafts: !!w.lightShafts,
    sky: out === 'plate' && !!w.sky,
  };
}
/* Soft light for Unreal. The preview's shadows are filled mostly by its studio environment map (RoomEnvironment
   at envIntensity), which the bridge used to drop, so Unreal's shadows came out black. envFill is that environment's
   diffuse irradiance in Motion Foundry light units (same units as a light's intensity): 4.2 per unit of envIntensity,
   calibrated 2026-11-27 from calib/s15 (preview wall in gobo shadow vs sun: 6.7:1 scene-linear after undoing ACES,
   key 5.0 at cos 0.65 -> fill 0.57, minus the hemisphere's 0.15). HDRI environments use the same figure (approximate).
   shadowSoftness drives the key light's source angle/radius; groundColor tints the sky light's lower hemisphere. */
const ENV_FILL_PER_INTENSITY = 4.2;
function unrealLighting(w, lightLayers) {
  const hemi = lightLayers.find((l) => l.props.kind === 'hemisphere');
  return {
    shadowSoftness: +clamp(+(w.shadowSoftness ?? 0.5)).toFixed(3),
    envFill: w.env === 'none' ? 0 : +((+(w.envIntensity ?? 1)) * ENV_FILL_PER_INTENSITY).toFixed(4),
    groundColor: hexToRgb((hemi && hemi.props.groundColor) || w.floorColor || '#b9a68e'),
  };
}
// Farthest camera-to-object distance over the shot (cm), padded by the largest object's radius and 25%.
function farthestCm(objects, camFrames, root) {
  const box = new THREE.Box3().setFromObject(root), sph = new THREE.Sphere();
  box.getBoundingSphere(sph);
  let maxD = 0;
  for (const o of objects) o.frames.forEach((f, i) => {
    const c = camFrames[i]; if (!c) return;
    const scale = Math.max(Math.abs(f[7]), Math.abs(f[8]), Math.abs(f[9]));
    maxD = Math.max(maxD, Math.hypot(f[0] - c[0], f[1] - c[1], f[2] - c[2]) + sph.radius * 100 * scale);
  });
  return maxD ? maxD * 1.25 + 200 : 0;
}
async function exportUnrealPackage({ onProgress = () => {} } = {}) {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  state.exporting = true; pauseAllMedia();
  try {
    const warnings = await ensureAssets();
    sync3D();
    const fps = S.fps, N = Math.round(S.duration * fps);
    const layers = S.layers.filter((l) => (l.type === 'mesh' || l.type === 'model') && objs.get(l.id));
    // Geometry in object space: each layer's meshes relative to the layer's own transform.
    apply3D(0);
    const exportRoot = new THREE.Scene();
    const inv = new THREE.Matrix4(), rel = new THREE.Matrix4();
    for (const l of layers) {
      const o = objs.get(l.id).obj;
      o.updateMatrixWorld(true);
      inv.copy(o.matrixWorld).invert();
      let n = 0;
      o.traverse((m) => {
        if (!m.isMesh) return;
        rel.multiplyMatrices(inv, m.matrixWorld);
        const g = m.geometry.clone().applyMatrix4(rel);
        const mats = [].concat(m.material).map((x) => { const c = x.clone(); if (c.map && c.map.image instanceof HTMLVideoElement) c.map = null; c.opacity = 1; c.transparent = false; return c; });
        const mesh = new THREE.Mesh(g, mats.length === 1 ? mats[0] : mats);
        mesh.name = `${l.id}__${n++}`; g.name = mesh.name;
        exportRoot.add(mesh);
      });
      if (!n) warnings.push(`Layer "${l.name}" has no geometry yet; it was skipped.`);
    }
    onProgress(0.1, 'Writing shot.glb…');
    const glb = await new GLTFExporter().parseAsync(exportRoot, { binary: true });
    // Per-frame transforms (world space, so parenting, spin and float are baked in).
    const objectsOut = layers.map((l) => ({ id: l.id, name: l.name, frames: [] }));
    const camFrames = [];
    // Animated lights and rack focus: sampled every frame, attached to shot.json only when they change (see below).
    const lightLayers = S.layers.filter((l) => l.type === 'light');
    const lightFrames = lightLayers.map(() => []);
    const dofFrames = [];
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    const aspect = S.width / S.height, sensorW = 36, sensorH = +(36 / aspect).toFixed(4);
    for (let f = 0; f < N; f++) {
      const t = f / fps;
      const look = apply3D(t);
      lightLayers.forEach((l, i) => {
        const pos = new THREE.Vector3().fromArray(valueAt(l, 'position', t) || [0, 5, 0]);
        const d = new THREE.Vector3().fromArray(l.props.target || [0, 0, 0]).sub(pos);
        const on = layerActive(l, t, S);
        lightFrames[i].push([...toUE(pos), -d.z, d.x, d.y, on ? valueAt(l, 'intensity', t) : 0, ...hexToRgb(valueAt(l, 'color', t))]);
      });
      dofFrames.push([+((+look.focus || 0) * 100).toFixed(1), +(16 - clamp(+look.aperture || 0) * 14.6).toFixed(2)]);
      layers.forEach((l, i) => {
        const o = objs.get(l.id).obj;
        o.updateMatrixWorld(true);
        o.matrixWorld.decompose(p, q, sc);
        // Visibility column: 0 outside the layer's in/out window (stacked typing states, pops), else its keyed opacity
        // (1 for ordinary layers, so their frames serialise exactly as before).
        const op = valueAt(l, 'opacity', t);
        const active = layerActive(l, t, S) ? (isNum(op) ? +clamp(op).toFixed(3) : 1) : 0;
        objectsOut[i].frames.push([...toUE(p), ...quatUE(q), +sc.x.toFixed(5), +sc.z.toFixed(5), +sc.y.toFixed(5), active]);
      });
      shotCam.updateMatrixWorld(true);
      const focal = (sensorH / 2) / Math.tan(shotCam.fov * DEG / 2);
      camFrames.push([...toUE(shotCam.position), ...quatUE(shotCam.quaternion), 1, 1, 1, +focal.toFixed(3)]);
      if (f % 15 === 0) { onProgress(0.1 + 0.8 * f / N, `Baking frame ${f + 1} of ${N}`); await new Promise((r) => setTimeout(r, 0)); }
    }
    // object frames: [x, y, z, qx, qy, qz, qw, sx, sy, sz, visible] (visible = 0 off, else opacity 0..1); camera frames: [x, y, z, qx, qy, qz, qw, 1, 1, 1, focalMm]
    // cuts: the exact in/out switch times of layers that switch on or off mid-shot, in frames (fractional), as
    // [[frame, visible], ...]. Typing states start between frames (e.g. 1.78 s = frame 53.4); with motion blur the
    // preview samples each frame around its centre, so Unreal needs the true switch time, not the next whole frame,
    // to show the same state. Absent for layers that never switch (their shot.json stays as before).
    layers.forEach((l, i) => {
      const fr = objectsOut[i].frames;
      if (fr.every((x) => x[10] === fr[0][10]) || fr.some((x) => x[10] > 0 && x[10] < 1)) return;
      const cuts = [];
      const s = (l.start || 0) * fps, e = layerEnd(l, S) * fps;
      if (s > 0 && s < N) cuts.push([+s.toFixed(3), 1]);
      if (e > 0 && e < N) cuts.push([+e.toFixed(3), 0]);
      if (cuts.length) objectsOut[i].cuts = cuts;
    });
    const cam = activeCamLayer(0);
    // Static fields describe the light as before; "frames" is added only when something animates, so static shots
    // export byte-for-byte as they always did. light frames: [x, y, z, dx, dy, dz, intensity, r, g, b] (location cm,
    // direction toward the target, both Unreal space; Motion Foundry intensity, 0 while the layer is off; colour 0-255).
    const varies = (rows) => rows.some((r) => r.some((v, k) => v !== rows[0][k]));
    const lights = lightLayers.map((l, i) => {
      const pos = new THREE.Vector3().fromArray(l.props.position || [0, 5, 0]);
      const tgt = new THREE.Vector3().fromArray(l.props.target || [0, 0, 0]);
      const d = tgt.clone().sub(pos);
      const out = { id: l.id, kind: l.props.kind, color: hexToRgb(l.props.color), intensity: l.props.intensity, location: toUE(pos), direction: [-d.z, d.x, d.y], angle: l.props.angle };
      if (varies(lightFrames[i])) out.frames = lightFrames[i];
      return out;
    });
    // dof frames: [focusCm, fstop] per frame, from whichever camera is shooting; present only for rack focus / iris pulls.
    const dof = cam.props.dof ? { focusCm: +(valueAt(cam, 'focus', 0) * 100).toFixed(1), fstop: +(16 - clamp(valueAt(cam, 'aperture', 0)) * 14.6).toFixed(2) } : null;
    if (dof && varies(dofFrames)) dof.frames = dofFrames;
    const shot = {
      format: 'motion-foundry-unreal-shot/1', name: S.name, fps, frames: N, width: S.width, height: S.height,
      background: S.background, meshFix: [0, 90, 0], temporalSamples: S.motionBlur.enabled ? Math.max(4, S.motionBlur.samples) : 1,
      // shutter (fraction of a frame, centred on the frame like the preview) only with motion blur
      ...(S.motionBlur.enabled ? { shutter: +clamp(+S.motionBlur.shutter || 0.5).toFixed(3) } : {}),
      objects: objectsOut,
      camera: { sensor: [sensorW, sensorH], frames: camFrames, dof },
      lights,
      atmosphere: unrealAtmosphere(S.world, farthestCm(objectsOut, camFrames, exportRoot)),
      // Plate output with fog: auto exposure pulled the bright fog ~1.5 stops dark (measured (154,135,120) for
      // fogColor (246,215,195)); exposureComp brightens it back. The scene's exposure slider adds on top.
      ...(S.world.unrealOutput === 'plate' && S.world.fog ? { exposureComp: +(1.5 + Math.log2(Math.max(0.05, +S.world.exposure || 1))).toFixed(3) } : {}),
      // The floor (y = 0) for contact shadows; plate output only. Solid floors use floorColor, shadow-catcher floors
      // take the fog colour so the ground melts into the haze like a studio cyclorama.
      // roughness 0.95 is the preview's floor material (02-render.js floorSolid); 0.65 made the Unreal desk glossier.
      ...(S.world.floor ? { floor: { color: hexToRgb(S.world.floorStyle === 'solid' ? S.world.floorColor : (S.world.fog ? S.world.fogColor : S.world.floorColor)), roughness: 0.95 } } : {}),
      lighting: unrealLighting(S.world, lightLayers),
    };
    const w = S.world;
    if (w.unrealOutput !== 'plate' && w.fog && (w.volumetricFog || w.lightShafts)) warnings.push('Unreal output is alpha: volumetric fog is turned off and sun shafts will mostly disappear, because they only show against a background. Set Unreal output to plate for them.');
    if (w.unrealOutput !== 'plate' && w.floor) warnings.push('Unreal output is alpha: the floor is left out, so objects get no contact shadows. Use plate output for grounded shots.');
    if (w.unrealOutput !== 'plate' && w.sky) warnings.push('Sky only renders with Unreal output set to plate; it was left out.');
    apply3D(state.t);
    onProgress(1, 'Done');
    const enc = new TextEncoder();
    return { files: { 'shot.glb': new Uint8Array(glb), 'shot.json': enc.encode(JSON.stringify(shot)), 'mf_unreal_render.py': enc.encode(UNREAL_SCRIPT) }, warnings, frames: N, objects: layers.length };
  } finally { state.exporting = false; state.dirty = true; }
}

/* ================= saving files =================
   Desktop app: native save. Claude artifact: downloads capability. Plain browser: link. */
async function saveFile(filename, blob) {
  if (window.foundryDesktop) {
    const p = await window.foundryDesktop.saveFile(filename, new Uint8Array(await blob.arrayBuffer()));
    if (p) toast('Saved ' + p);
    return !!p;
  }
  if (window.claude && window.claude.use) {
    try {
      const dl = await window.claude.use('downloads');
      if (dl) { await dl.save({ filename, data: blob }); return true; }
    } catch (e) {
      if (e && e.code === 'declined') return false;
      toast('Could not save: ' + (e.message || e.code || e));
      return false;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return true;
}
const slug = (s) => String(s || 'scene').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scene';
