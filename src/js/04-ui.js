/* ================= history ================= */
const hist = { undo: [], redo: [], lastKey: null, lastAt: 0 };
let skipAutosave = false;
state.loadWarnings = [];
state.multi = new Set();
state.compPath = [];   // ids of the compositions entered, outermost first
function snapshot() { return JSON.stringify(ROOT); }
/* Point S at the composition being edited (or the root). */
function resolveS() {
  const id = state.compPath[state.compPath.length - 1];
  if (id && ROOT.comps && ROOT.comps[id]) S = ROOT.comps[id];
  else { state.compPath = []; S = ROOT; }
}
function edit(fn, { key = null, soft = false } = {}) {
  const now = performance.now();
  if (!(key && key === hist.lastKey && now - hist.lastAt < 800)) {
    hist.undo.push(snapshot());
    if (hist.undo.length > 80) hist.undo.shift();
    hist.redo.length = 0;
  }
  hist.lastKey = key; hist.lastAt = now;
  fn();
  changed({ soft });
}
function undo() { if (!hist.undo.length) return; hist.redo.push(snapshot()); ROOT = JSON.parse(hist.undo.pop()); hist.lastKey = null; afterLoad(); }
function redo() { if (!hist.redo.length) return; hist.undo.push(snapshot()); ROOT = JSON.parse(hist.redo.pop()); hist.lastKey = null; afterLoad(); }

let saveTimer = 0;
function changed({ soft = false } = {}) {
  state.dirty = true;
  if (!soft) renderLayerList();
  renderTimeline();
  if (!soft) renderInspector(); else refreshInspector();
  syncTopBar();
  $('#undoBtn').disabled = !hist.undo.length; $('#redoBtn').disabled = !hist.redo.length;
  if (skipAutosave) { skipAutosave = false; return; }   // a load from disk is not an edit; never echo it back
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { const j = snapshot(); if (j.length < 4.5e6) localStorage.setItem('motion-foundry:scene', j); } catch {}
    if (window.foundryDesktop && window.foundryDesktop.autosave) window.foundryDesktop.autosave(JSON.stringify(ROOT, null, 2));
  }, 600);
}
function afterLoad() {
  ROOT = normalizeScene(ROOT);
  resolveS();
  if (state.sel && !S.layers.some((l) => l.id === state.sel)) state.sel = null;
  for (const id of [...state.multi]) if (!S.layers.some((l) => l.id === id)) state.multi.delete(id);
  state.selKey = null;
  renderCrumbs();
  state.t = clamp(state.t, 0, S.duration);
  attachGizmo();
  fitStage();
  changed();
}
function loadScene(obj, { undoable = true, fromDisk = false } = {}) {
  const raw = typeof obj === 'string' ? JSON.parse(obj) : obj;
  state.loadWarnings = validateScene(raw);
  const next = normalizeScene(raw);
  if (undoable) { hist.undo.push(snapshot()); hist.redo.length = 0; }
  ROOT = next; S = ROOT; state.compPath = []; state.multi.clear();
  assetErrors.clear();
  if (fromDisk) skipAutosave = true;
  afterLoad();
}

/* ================= selection & props ================= */
const selLayer = () => S.layers.find((l) => l.id === state.sel) || null;
/* add: Shift/Ctrl-click toggles a layer in the multi-selection; the last one clicked is the primary (inspected) layer. */
function select(id, { add = false } = {}) {
  if (add && id) {
    if (state.multi.has(id) && state.multi.size > 1) { state.multi.delete(id); id = [...state.multi].pop(); }
    else { if (state.sel) state.multi.add(state.sel); state.multi.add(id); }
  } else { state.multi.clear(); if (id) state.multi.add(id); }
  state.sel = id; state.selKey = null; attachGizmo(); renderLayerList(); renderInspector(); renderTimeline(); state.dirty = true;
}
const selectedLayers = () => S.layers.filter((l) => state.multi.has(l.id) || l.id === state.sel);

/* ================= compositions ================= */
function enterComp(id) {
  if (!ROOT.comps || !ROOT.comps[id] || state.compPath.includes(id)) return;
  state.compPath.push(id); state.sel = null; state.multi.clear();
  resolveS(); afterEnter();
}
function exitComp(depth) { state.compPath = state.compPath.slice(0, depth); state.sel = null; state.multi.clear(); resolveS(); afterEnter(); }
function afterEnter() { state.t = clamp(state.t, 0, S.duration); attachGizmo(); renderCrumbs(); fitStage(); changed({ soft: false }); }
function renderCrumbs() {
  const c = $('#crumbs'); if (!c) return;
  c.hidden = !state.compPath.length;
  const parts = [el('button', { class: 'btn', text: ROOT.name || 'Main' })];
  parts[0].addEventListener('click', () => exitComp(0));
  state.compPath.forEach((id, i) => { const b = el('button', { class: 'btn' + (i === state.compPath.length - 1 ? ' on' : ''), text: (ROOT.comps[id] || {}).name || id }); b.addEventListener('click', () => exitComp(i + 1)); parts.push(el('span', { class: 'lbl', text: '▸' }), b); });
  c.replaceChildren(el('span', { class: 'lbl', text: 'Editing' }), ...parts);
}
/* Precompose: move the selected layers into a new composition and put one comp layer in their place. */
function precompose() {
  const sel = selectedLayers().filter((l) => l.type !== 'camera');
  if (!sel.length) { toast('Select one or more layers to precompose.'); return; }
  ROOT.comps = ROOT.comps || {};
  let n = 1; while (ROOT.comps['comp' + n]) n++;
  const id = 'comp' + n;
  const has3D = sel.some((l) => IS3D(l));
  const moved = clone(sel);
  if (has3D) for (const l of S.layers) if ((l.type === 'light' || l.type === 'camera') && !sel.includes(l)) moved.push(clone(l));
  const firstIdx = S.layers.indexOf(sel[0]);
  edit(() => {
    ROOT.comps[id] = normalizeScene({ name: sel.length === 1 ? sel[0].name + ' comp' : `Comp ${n}`, width: S.width, height: S.height, fps: S.fps, duration: S.duration, background: { type: 'none' }, world: has3D ? clone(S.world) : { floor: false }, layers: moved }, { isComp: true });
    S.layers = S.layers.filter((l) => !sel.includes(l));
    const cl = makeLayer('comp', { comp: id }, { name: ROOT.comps[id].name, id: 'c_' + id });
    S.layers.splice(Math.min(firstIdx, S.layers.length), 0, cl);
    state.sel = cl.id; state.multi = new Set([cl.id]);
  });
  toast(`Precomposed ${sel.length} layer(s) into “${ROOT.comps[id].name}”. Double-click it to edit inside.`);
}
const frameSnap = (t) => Math.round(t * S.fps) / S.fps;
function keyIndexAt(l, prop, t) { const k = l.keys[prop]; if (!k) return -1; const half = 0.5 / S.fps; return k.findIndex((x) => Math.abs(x.t - t) < half); }
function setProp(l, prop, value) {
  const k = l.keys[prop];
  if (k && k.length) {
    const t = frameSnap(state.t);
    const i = keyIndexAt(l, prop, t);
    if (i >= 0) k[i].v = value;
    else { k.push({ t, v: value, ease: $('#easeSel').value }); k.sort((a, b) => a.t - b.t); }
  } else l.props[prop] = value;
}
function toggleKey(l, prop) {
  edit(() => {
    const t = frameSnap(state.t);
    const cur = valueAt(l, prop, state.t);
    const k = l.keys[prop] || (l.keys[prop] = []);
    const i = keyIndexAt(l, prop, t);
    if (i >= 0) { k.splice(i, 1); if (!k.length) { delete l.keys[prop]; l.props[prop] = cur; } }
    else { k.push({ t, v: clone(cur), ease: $('#easeSel').value }); k.sort((a, b) => a.t - b.t); }
  });
}
function animProps(l) { return SCHEMA[l.type].groups.flatMap((g) => g[1]).filter((p) => p.anim).map((p) => p.key); }
function keyAll(l) {
  edit(() => {
    const t = frameSnap(state.t);
    const want = l.type === 'camera' ? ['position', 'target', 'fov'] : IS3D(l) ? ['position', 'rotation', 'scale'] : ['x', 'y', 'scale', 'rotation', 'opacity'];
    for (const prop of want) {
      if (!animProps(l).includes(prop)) continue;
      const cur = clone(valueAt(l, prop, state.t));
      const k = l.keys[prop] || (l.keys[prop] = []);
      const i = keyIndexAt(l, prop, t);
      if (i >= 0) k[i].v = cur; else { k.push({ t, v: cur, ease: $('#easeSel').value }); k.sort((a, b) => a.t - b.t); }
    }
  });
}

/* ================= 3D gizmo ================= */
function attachGizmo() {
  const l = selLayer();
  const o = l && IS3D(l) && objs.get(l.id);
  const movable = o && !(l.type === 'light' && (l.props.kind === 'ambient' || l.props.kind === 'hemisphere'));
  if (movable) { if (gizmo.object !== o.obj) gizmo.attach(o.obj); }
  else if (gizmo.object) gizmo.detach();
  state.dirty = true;
}
let gizmoKey = '';
gizmo.addEventListener('dragging-changed', (e) => {
  controls.enabled = state.freeCam && !e.value;
  state.gizmoDragging = e.value ? state.sel : null;
  gizmoKey = e.value ? 'gizmo' + performance.now() : '';
  if (!e.value) { renderInspector(); renderTimeline(); }
});
gizmo.addEventListener('objectChange', () => {
  const l = selLayer(); if (!l) return;
  const o = objs.get(l.id); if (!o) return;
  const r3 = (a) => a.map((x) => +x.toFixed(3));
  edit(() => {
    if (gizmo.mode === 'translate') {
      const mo = IS3D(l) && l.type !== 'light' ? motionOffsets(l, state.t) : { dy: 0 };
      setProp(l, 'position', r3([o.obj.position.x, o.obj.position.y - mo.dy, o.obj.position.z]));
    } else if (gizmo.mode === 'rotate' && l.type !== 'light') {
      const mo = motionOffsets(l, state.t);
      setProp(l, 'rotation', r3([o.obj.rotation.x / DEG - mo.r[0], o.obj.rotation.y / DEG - mo.r[1], o.obj.rotation.z / DEG - mo.r[2]]).map((x) => +x.toFixed(1)));
    } else if (gizmo.mode === 'scale' && l.type !== 'light') setProp(l, 'scale', r3(o.obj.scale.toArray()));
  }, { key: gizmoKey, soft: true });
});
function setGizmoMode(m) { gizmo.setMode(m); $$('[data-gmode]').forEach((b) => b.classList.toggle('on', b.dataset.gmode === m)); state.dirty = true; }

/* ================= top bar ================= */
function syncTopBar() {
  const n = $('#sceneName'); if (document.activeElement !== n) n.value = S.name;
  const sz = `${S.width}x${S.height}`, sel = $('#sizeSel');
  if (![...sel.options].some((o) => o.value === sz)) sel.append(el('option', { value: sz, text: `Custom · ${S.width}×${S.height}` }));
  sel.value = sz;
  const fp = $('#fpsSel'); if (![...fp.options].some((o) => +o.value === S.fps)) fp.append(el('option', { value: S.fps, text: S.fps + ' fps' }));
  fp.value = String(S.fps);
  if (document.activeElement !== $('#durIn')) $('#durIn').value = S.duration;
  $('#layerCount').textContent = S.layers.length;
  const probs = state.loadWarnings.length + assetErrors.size;
  const pb = $('#probBtn'); pb.hidden = !probs; pb.textContent = `${probs} problem${probs === 1 ? '' : 's'}`;
}

/* ================= layer list (drag to reorder) ================= */
let dragLayerId = null;
function renderLayerList() {
  const ul = $('#layerList');
  ul.replaceChildren(...S.layers.map((l) => {
    const eye = el('button', { class: 'eye', title: l.visible === false ? 'Show' : 'Hide', text: l.visible === false ? '○' : '●' });
    eye.addEventListener('click', (e) => { e.stopPropagation(); edit(() => { l.visible = l.visible === false; }); });
    const sub = l.type === 'mesh' ? l.props.shape : l.type === 'light' ? l.props.kind : l.type === 'comp' ? 'comp ▸' : SCHEMA[l.type].label;
    const tog = (key, label, title) => {
      const b = el('button', { class: 'tog' + (l[key] ? ' on' : ''), text: label, title });
      b.addEventListener('click', (e) => { e.stopPropagation(); edit(() => { l[key] = !l[key]; if (!l[key]) delete l[key]; }); });
      return b;
    };
    const isSel = l.id === state.sel || state.multi.has(l.id);
    const li = el('li', { class: 'lrow' + (isSel ? ' sel' : '') + (l.visible === false ? ' hid' : '') + (l.locked ? ' locked' : ''), title: `${l.name} · id: ${l.id}${l.type === 'comp' ? ' · double-click to edit inside' : ''}`, draggable: 'true' },
      el('span', { class: 'dot', style: `background:${SCHEMA[l.type].color}` }),
      el('span', { class: 'nm', text: (l.props.parent ? '↳ ' : '') + l.name }),
      el('span', { class: 'ty', text: sub }),
      el('span', { class: 'togs' }, IS2D_DRAWN(l) || l.type === 'mesh' || l.type === 'model' ? tog('solo', 'S', 'Solo: preview only this (renders ignore solo)') : null, tog('locked', 'L', 'Lock: cannot be picked or dragged on the canvas or timeline'),
        l.type === 'camera' && S.layers.filter((x) => x.type === 'camera').length < 2 ? null : eye));
    li.addEventListener('click', (e) => select(l.id, { add: e.shiftKey || e.ctrlKey || e.metaKey }));
    li.addEventListener('dblclick', () => { if (l.type === 'comp') enterComp(l.props.comp); });
    li.addEventListener('dragstart', (e) => { dragLayerId = l.id; e.dataTransfer.effectAllowed = 'move'; });
    li.addEventListener('dragover', (e) => { e.preventDefault(); li.classList.add('drop'); });
    li.addEventListener('dragleave', () => li.classList.remove('drop'));
    li.addEventListener('drop', (e) => {
      e.preventDefault(); li.classList.remove('drop');
      const moving = state.multi.has(dragLayerId) && state.multi.size > 1 ? S.layers.filter((x) => state.multi.has(x.id)) : S.layers.filter((x) => x.id === dragLayerId);
      if (!moving.length || moving.includes(l)) return;
      edit(() => { S.layers = S.layers.filter((x) => !moving.includes(x)); S.layers.splice(S.layers.indexOf(l), 0, ...moving); });
    });
    return li;
  }));
}

/* ================= inspector ================= */
let inspFields = [];
const OPTIONAL_COLORS = new Set(['stroke', 'bg', 'color2', 'chroma', 'boxColor']);
function numInput(value, step, onInput, opts = {}) {
  const i = el('input', { class: 'field', type: 'number', step: step ?? 0.1, ...(opts.min != null ? { min: opts.min } : {}), ...(opts.max != null ? { max: opts.max } : {}) });
  i.value = fmtNum(value);
  i.addEventListener('input', () => { const v = parseFloat(i.value); if (isFinite(v)) onInput(v); });
  return i;
}
const fmtNum = (v) => (isNum(v) ? String(Math.round(v * 1000) / 1000) : '');
const allFonts = () => [...new Set(FONTS.concat((S.fonts || []).map((f) => f.family)))];

function buildControl(owner, def, get, set, keyable) {
  const val = get();
  const ctl = el('div', { class: 'ctl' });
  let refresh = () => {};
  const k = def.kind;
  if (k === 'num') {
    const i = numInput(val, def.step, (v) => set(v), def); ctl.append(i);
    refresh = () => { if (document.activeElement !== i) i.value = fmtNum(get()); };
  } else if (k === 'vec3') {
    const ins = [0, 1, 2].map((ix) => numInput((val || [])[ix], def.step, (v) => { const cur = clone(get() || [0, 0, 0]); cur[ix] = v; set(cur); }));
    ctl.append(...ins);
    refresh = () => { const cur = get() || []; ins.forEach((i, ix) => { if (document.activeElement !== i) i.value = fmtNum(cur[ix]); }); };
  } else if (k === 'range') {
    const r = el('input', { type: 'range', min: def.min ?? 0, max: def.max ?? 1, step: def.step ?? 0.01 }); r.value = val ?? 0;
    const n = numInput(val, def.step, (v) => { r.value = v; set(v); }); n.style.flex = '0 0 58px';
    r.addEventListener('input', () => { n.value = r.value; set(parseFloat(r.value)); });
    ctl.append(r, n);
    refresh = () => { const v = get(); if (document.activeElement !== r) r.value = v ?? 0; if (document.activeElement !== n) n.value = fmtNum(v); };
  } else if (k === 'color') {
    const c = el('input', { type: 'color' }); c.value = isColor(val) ? (val.length === 4 ? rgbToHex(hexToRgb(val)) : val) : '#000000';
    const tx = el('input', { class: 'field', type: 'text', placeholder: OPTIONAL_COLORS.has(def.key) ? 'none' : '#rrggbb' }); tx.value = val || '';
    c.addEventListener('input', () => { tx.value = c.value; set(c.value); });
    tx.addEventListener('change', () => { const v = tx.value.trim(); if (!v || isColor(v)) { set(v); if (v) c.value = v.length === 4 ? rgbToHex(hexToRgb(v)) : v; } });
    ctl.append(c, tx);
    refresh = () => { const v = get(); if (document.activeElement !== tx) tx.value = v || ''; if (isColor(v) && document.activeElement !== c) c.value = v.length === 4 ? rgbToHex(hexToRgb(v)) : v; };
  } else if (k === 'text') {
    const i = el('input', { class: 'field', type: 'text' }); i.value = val ?? ''; i.addEventListener('input', () => set(i.value)); ctl.append(i);
    refresh = () => { if (document.activeElement !== i) i.value = get() ?? ''; };
  } else if (k === 'area') {
    const a = el('textarea', { class: 'field', spellcheck: 'false' }); a.value = val ?? ''; a.addEventListener('input', () => set(a.value)); ctl.append(a);
    refresh = () => { if (document.activeElement !== a) a.value = get() ?? ''; };
  } else if (k === 'select' || k === 'font') {
    const opts = k === 'font' ? allFonts() : def.options;
    const s = el('select', { class: 'field' }, ...opts.map((o) => el('option', { value: o, text: o })));
    s.value = String(val); s.addEventListener('change', () => set(s.value)); ctl.append(s);
    refresh = () => { if (document.activeElement !== s) s.value = String(get()); };
  } else if (k === 'layer') {
    const s = el('select', { class: 'field' }, el('option', { value: '', text: 'None' }),
      ...S.layers.filter((x) => x !== owner && (def.key === 'duckUnder' ? (x.type === 'audio' || x.type === 'video') : def.key === 'maskBy' ? IS2D_DRAWN(x) : (IS3D_TYPE(owner.type) ? (x.type === 'mesh' || x.type === 'model' || x.type === 'group') : !IS3D_TYPE(x.type) && x.type !== 'audio'))).map((x) => el('option', { value: x.id, text: `${x.name} (${x.id})` })));
    s.value = val || ''; s.addEventListener('change', () => set(s.value)); ctl.append(s);
    refresh = () => { if (document.activeElement !== s) s.value = get() || ''; };
  } else if (k === 'comp') {
    const s = el('select', { class: 'field' }, el('option', { value: '', text: 'None' }), ...Object.entries(ROOT.comps || {}).map(([id, c]) => el('option', { value: id, text: `${c.name} (${id})` })));
    s.value = val || ''; s.addEventListener('change', () => set(s.value)); ctl.append(s);
    refresh = () => { if (document.activeElement !== s) s.value = get() || ''; };
  } else if (k === 'bool') {
    const c = el('input', { type: 'checkbox' }); c.checked = !!val; c.style.flex = '0 0 auto'; c.addEventListener('change', () => set(c.checked)); ctl.append(c);
    refresh = () => { c.checked = !!get(); };
  } else if (k === 'media') {
    const tx = el('input', { class: 'field', type: 'text', placeholder: 'https://… or choose a file' });
    tx.value = val && val.startsWith('data:') ? '(embedded file)' : (val || '');
    tx.addEventListener('change', () => { if (tx.value !== '(embedded file)') set(tx.value.trim()); });
    const b = el('button', { class: 'btn', text: 'File…' }); b.style.flex = '0 0 auto';
    const kind = def.key === 'texture' ? 'texture' : def.key === 'hdri' ? 'hdri' : def.key === 'lut' ? 'lut' : owner.type;
    b.addEventListener('click', () => pickFile(kind, (src, name) => { set(src); if (owner.name === TYPE_NAMES[owner.type]) edit(() => { owner.name = name; }, { soft: true }); }));
    ctl.append(tx, b);
    refresh = () => { const v = get(); if (document.activeElement !== tx) tx.value = v && v.startsWith('data:') ? '(embedded file)' : (v || ''); };
  }
  const row = el('div', { class: 'prow' }, el('label', { text: def.label, title: def.unit ? `${def.label}: ${def.unit}` : def.label }), ctl);
  if (def.anim && keyable) {
    const kb = el('button', { class: 'kbtn', title: 'Add or remove a keyframe at the playhead' }, el('i'));
    kb.addEventListener('click', () => toggleKey(owner, def.key));
    row.append(kb);
    const r0 = refresh;
    refresh = () => { r0(); const has = !!(owner.keys[def.key] && owner.keys[def.key].length); kb.className = 'kbtn' + (has ? ' has' : '') + (keyIndexAt(owner, def.key, frameSnap(state.t)) >= 0 ? ' at' : '') + (owner.drive && owner.drive[def.key] ? ' drv' : ''); };
  } else row.append(el('span'));
  inspFields.push(refresh);
  refresh();
  return row;
}

function sect(title, ...kids) { return el('div', { class: 'sect' }, el('h4', { text: title }), ...kids); }
const STRUCTURAL = new Set(['shape', 'kind', 'reveal', 'style', 'parent', 'maskBy', 'src', 'env', 'floorStyle', 'type']);

function renderInspector() {
  const box = $('#inspector');
  inspFields = [];
  const l = selLayer();
  if (!l) { box.replaceChildren(...sceneInspector()); return; }
  const parts = [];
  const many = selectedLayers();
  if (many.length > 1) {
    const b = el('div', { class: 'rowbtns' });
    const mk2 = (txt, fn, title) => { const x = el('button', { class: 'btn', text: txt, title: title || txt }); x.addEventListener('click', fn); b.append(x); };
    mk2('Precompose', precompose, 'Move these layers into a new composition');
    mk2('Parent to new null', () => {
      const flat = many.filter((x) => !IS3D_TYPE(x.type) && x.type !== 'audio');
      if (!flat.length) return toast('Parenting to a 2D null works on 2D layers.');
      const nl = makeLayer('null', {}, { name: 'Group null' });
      edit(() => { S.layers.splice(S.layers.indexOf(flat[0]), 0, nl); for (const x of flat) x.props.parent = nl.id; });
      select(nl.id);
    });
    mk2('Duplicate', () => { for (const x of many) duplicateLayer(x); });
    mk2('Hide / show', () => edit(() => { const v = many.some((x) => x.visible === false); for (const x of many) x.visible = v; }));
    mk2('Lock / unlock', () => edit(() => { const v = !many.every((x) => x.locked); for (const x of many) { if (v) x.locked = true; else delete x.locked; } }));
    mk2('Delete', () => deleteLayers(many));
    parts.push(el('div', { class: 'sect multi' }, el('h4', { text: `${many.length} layers selected` }), b, el('p', { class: 'hint', text: 'Dragging on the canvas or timeline moves them together. Shift/Ctrl-click a layer to add or remove it.' })));
  }
  if (l.type === 'comp') {
    const open = el('button', { class: 'btn primary', text: 'Edit inside ▸' });
    open.addEventListener('click', () => enterComp(l.props.comp));
    const sub = (ROOT.comps || {})[l.props.comp];
    parts.push(sect('Composition', open, el('p', { class: 'hint', text: sub ? `${sub.name}: ${sub.width}×${sub.height}, ${sub.duration}s, ${sub.layers.length} layers.` : 'Pick a composition below.' })));
  }
  const nameIn = el('input', { class: 'field', type: 'text' }); nameIn.value = l.name;
  nameIn.addEventListener('input', () => edit(() => { l.name = nameIn.value; }, { key: 'name' + l.id, soft: true }));
  const timing = [];
  timing.push(buildControl(l, P('start', 'Starts at s', 'num', { step: 0.05, min: 0 }), () => l.start || 0, (v) => edit(() => { l.start = Math.max(0, v); }, { key: 'start' + l.id, soft: true })));
  timing.push(buildControl(l, P('end', 'Ends at s', 'num', { step: 0.05, min: 0 }), () => layerEnd(l, S), (v) => edit(() => { l.end = v >= S.duration ? null : Math.max((l.start || 0) + 1 / S.fps, v); }, { key: 'end' + l.id, soft: true })));
  const btns = el('div', { class: 'rowbtns' });
  const mk = (txt, fn, title) => { const b = el('button', { class: 'btn', text: txt, title: title || txt }); b.addEventListener('click', fn); btns.append(b); };
  mk('Key all', () => keyAll(l), 'Keyframe the transform at the playhead (K)');
  mk('Duplicate', () => duplicateLayer(l));
  mk('↑', () => moveLayer(l, -1), 'Move toward the front');
  mk('↓', () => moveLayer(l, 1), 'Move toward the back');
  if (!(l.type === 'camera' && S.layers.filter((x) => x.type === 'camera').length < 2)) mk('Delete', () => deleteLayer(l));
  parts.push(sect(`${SCHEMA[l.type].label} · ${l.id}`, el('div', { class: 'prow' }, el('label', { text: 'Name' }), el('div', { class: 'ctl' }, nameIn), el('span')), ...timing, btns));
  if (IS3D(l) && !(l.type === 'light' && ['ambient', 'hemisphere'].includes(l.props.kind))) {
    const g = el('div', { class: 'rowbtns' });
    for (const [m, lab, key] of [['translate', 'Move', 'W'], ['rotate', 'Rotate', 'E'], ['scale', 'Scale', 'R']]) {
      const b = el('button', { class: 'btn' + (gizmo.mode === m ? ' on' : ''), text: `${lab} (${key})`, 'data-gmode': m });
      b.addEventListener('click', () => setGizmoMode(m)); g.append(b);
    }
    parts.push(sect('Gizmo', g, el('p', { class: 'hint', text: 'Drag the arrows or rings on the canvas. With keyframes on, each drag writes a key at the playhead.' })));
  }
  for (const [title, defs] of SCHEMA[l.type].groups) {
    parts.push(sect(title, ...defs.map((def) => buildControl(l, def, () => valueAt(l, def.key, state.t), (v) => edit(() => setProp(l, def.key, v), { key: def.key + l.id, soft: !STRUCTURAL.has(def.key) }), true))));
  }
  if (l.type === 'captions') {
    const b = el('button', { class: 'btn', text: 'Load .srt or Whisper .json…' });
    b.addEventListener('click', () => pickText('.srt,.vtt,.txt,.json', (txt, name) => edit(() => {
      if (/\.json$/i.test(name)) {
        try { l.props.words = JSON.stringify(parseWordJson(txt)); }
        catch (e) { toast('Could not read word timings: ' + e.message); }
      } else { l.props.srt = txt.replace(/^WEBVTT.*\n/, ''); l.props.words = ''; }
    })));
    parts.push(sect('Import', b, el('p', { class: 'hint', text: 'SRT cues, plain script lines (spread evenly over the layer), or word timestamps from Whisper for exact karaoke timing.' })));
  }
  if (l.type === 'audio' || l.type === 'video') {
    const b = el('button', { class: 'btn', text: 'Detect beats → markers' });
    b.addEventListener('click', async () => {
      b.disabled = true; b.textContent = 'Listening…';
      const beats = await detectBeats(l.id);
      const st = l.start || 0, off = l.props.offset || 0, sp = l.props.speed || 1;
      const ts = beats.map((s) => st + (s - off) / sp).filter((t) => t >= st && t <= layerEnd(l, S));
      edit(() => { const keep = S.markers.filter((m) => m.label !== 'beat'); S.markers = keep.concat(ts.map((t) => ({ t: +t.toFixed(3), label: 'beat' }))).sort((a, c) => a.t - c.t); });
      toast(`${ts.length} beats added as markers. Clip edges and keys snap to them.`);
      b.disabled = false; b.textContent = 'Detect beats → markers';
    });
    parts.push(sect('Beat sync', b));
  }
  if (l.type !== 'audio' && l.type !== 'camera') parts.push(driveSection(l));
  if (l.type === 'model') {
    const o = objs.get(l.id);
    parts.push(sect('Model', el('p', { class: 'hint', text: o && o.clips ? `${o.clips.length} built-in animation(s). Set "Built-in anim" to an index, or -1 for none.` : 'Load a .glb file (single file). It is centered and scaled to "Fit to size".' })));
  }
  if (l.type === 'camera') parts.push(sect('Tip', el('p', { class: 'hint', text: 'Free camera: frame the shot with the mouse, then "Key this view". Several camera layers with start/end times make cuts; the front-most active one shoots.' })));
  box.replaceChildren(...parts);
}
function refreshInspector() { for (const f of inspFields) f(); }

function driveSection(l) {
  const nums = SCHEMA[l.type].groups.flatMap((g) => g[1]).filter((p) => p.anim && (p.kind === 'num' || p.kind === 'range' || p.kind === 'vec3'));
  const sources = S.layers.filter((x) => (x.type === 'audio' || x.type === 'video') && x.props.src);
  const rows = Object.entries(l.drive || {}).map(([prop, dr]) => {
    const rm = el('button', { class: 'btn', text: 'Remove' });
    rm.addEventListener('click', () => edit(() => { delete l.drive[prop]; if (!Object.keys(l.drive).length) delete l.drive; }));
    const amt = numInput(dr.amount ?? 1, 0.05, (v) => edit(() => { dr.amount = v; }, { key: 'drv' + l.id + prop, soft: true }));
    amt.style.flex = '0 0 64px';
    return el('div', { class: 'prow' }, el('label', { text: prop }), el('div', { class: 'ctl' }, el('span', { class: 'hint', text: `${(byId(dr.source) || {}).name || dr.source} · ${dr.band || 'all'} ×` }), amt, rm), el('span'));
  });
  if (!sources.length) return sect('Audio reactive', ...rows, el('p', { class: 'hint', text: 'Add an audio or video layer to drive props from its loudness.' }));
  const pSel = el('select', { class: 'field' }, ...nums.map((p) => el('option', { value: p.key, text: p.label })));
  const sSel = el('select', { class: 'field' }, ...sources.map((x) => el('option', { value: x.id, text: x.name })));
  const bSel = el('select', { class: 'field' }, ...['bass', 'mid', 'high', 'all'].map((b) => el('option', { value: b, text: b })));
  const add = el('button', { class: 'btn', text: 'Add' });
  add.addEventListener('click', () => edit(() => { l.drive = l.drive || {}; l.drive[pSel.value] = { source: sSel.value, band: bSel.value, amount: ['scale'].includes(pSel.value) ? 0.3 : 0.5 }; analysisFor(sSel.value); }));
  return sect('Audio reactive', ...rows, el('div', { class: 'ctl', style: 'display:flex;gap:4px' }, pSel, sSel, bSel, add), el('p', { class: 'hint', text: 'Adds the source loudness (0–1) × amount to the prop every frame.' }));
}

function sceneInspector() {
  const bind = (obj, defs, key) => defs.map((def) => buildControl(obj, def, () => obj[def.key], (v) => edit(() => { obj[def.key] = v; }, { key: key + def.key, soft: !STRUCTURAL.has(def.key) && def.kind !== 'select' })));
  const out = [];
  const probs = state.loadWarnings.concat([...assetErrors.values()]);
  if (probs.length) out.push(el('div', { class: 'sect probs', id: 'probSect' }, el('h4', { text: `Problems (${probs.length})` }), ...probs.slice(0, 40).map((p) => el('p', { class: 'err', text: p }))));
  out.push(sect('Background', ...bind(S.background, [P('type', 'Type', 'select', { options: ['solid', 'gradient', 'radial'] }), P('color', 'Color', 'color'), P('color2', 'Color 2', 'color'), P('angle', 'Angle°', 'num', { step: 5 })], 'bg')));
  out.push(sect('3D world', ...bind(S.world, [P('env', 'Lighting env', 'select', { options: ['studio', 'hdri', 'none'] }), P('hdri', 'HDRI (.hdr/.jpg)', 'media'), P('hdriBackground', 'Show HDRI behind', 'bool'), P('envIntensity', 'Reflections', 'range', { min: 0, max: 3, step: 0.05 }), P('exposure', 'Exposure', 'range', { min: 0.2, max: 2.5, step: 0.01 }), P('floor', 'Floor', 'bool'), P('floorStyle', 'Floor style', 'select', { options: ['shadow', 'solid'] }), P('floorColor', 'Floor color', 'color'), P('floorShadow', 'Shadow strength', 'range', { min: 0, max: 1, step: 0.01 }), P('shadowSoftness', 'Shadow softness', 'range', { min: 0, max: 1, step: 0.01 }), P('fog', 'Fog', 'bool'), P('fogColor', 'Fog color', 'color'), P('fogNear', 'Fog near', 'num', { step: 0.5 }), P('fogFar', 'Fog far', 'num', { step: 0.5 })], 'world')));
  out.push(sect('Unreal atmosphere', el('p', { class: 'hint', text: 'Used when this shot renders in Unreal. The preview here shows fog color and distance only; height, volumetric light, beams and sky appear in the Unreal frames.' }), ...bind(S.world, [P('unrealOutput', 'Unreal output', 'select', { options: ['alpha', 'plate'] }), P('fogHeight', 'Fog height', 'num', { step: 0.5, min: 0.2, unit: 'world units' }), P('volumetricFog', 'Volumetric fog', 'bool'), P('fogGlow', 'Light glow in fog', 'range', { min: 0, max: 1, step: 0.01 }), P('lightShafts', 'Sun beams', 'bool'), P('sky', 'Sky (plate only)', 'bool')], 'world')));
  out.push(sect('Finish', ...bind(S.grade, [P('brightness', 'Brightness', 'range', { min: 0.5, max: 1.5, step: 0.01 }), P('contrast', 'Contrast', 'range', { min: 0.5, max: 1.6, step: 0.01 }), P('saturation', 'Saturation', 'range', { min: 0, max: 2, step: 0.01 }), P('temperature', 'Warmth', 'range', { min: -1, max: 1, step: 0.01 }), P('hue', 'Hue shift°', 'num', { step: 1 }), P('bloom', 'Glow / bloom', 'range', { min: 0, max: 1.5, step: 0.01 }), P('bloomThreshold', 'Glow threshold', 'range', { min: 0, max: 1, step: 0.01 }), P('bloomRadius', 'Glow size', 'range', { min: 0.2, max: 4, step: 0.05 }), P('chromatic', 'Chromatic aberr.', 'range', { min: 0, max: 1, step: 0.01 }), P('sharpen', 'Sharpen', 'range', { min: 0, max: 1, step: 0.01 }), P('vignette', 'Vignette', 'range', { min: 0, max: 1, step: 0.01 }), P('grain', 'Film grain', 'range', { min: 0, max: 0.3, step: 0.005 }), P('lut', 'LUT (.cube)', 'media'), P('lutStrength', 'LUT strength', 'range', { min: 0, max: 1, step: 0.01 }), P('fadeIn', 'Fade in s', 'num', { step: 0.05, min: 0 }), P('fadeOut', 'Fade out s', 'num', { step: 0.05, min: 0 }), P('fadeColor', 'Fade color', 'color')], 'grade')));
  const lookSel = el('select', { class: 'field' }, el('option', { value: '', text: 'Choose a film look…' }), ...Object.keys(CINEMA.LOOKS).map((k) => el('option', { value: k, text: `${k}: ${CINEMA.LOOKS[k].about}` })));
  lookSel.addEventListener('change', () => { if (lookSel.value) edit(() => { Object.assign(S.grade, clone(CINEMA.GRADE_EXTRA), clone(CINEMA.LOOKS[lookSel.value].g)); }); });
  const R = (k, n, max = 1, min = 0) => P(k, n, 'range', { min, max, step: 0.01 });
  out.push(sect('Film', el('div', { class: 'prow' }, el('label', { text: 'Look' }), el('div', { class: 'ctl' }, lookSel), el('span')),
    ...bind(S.grade, [R('film', 'Film curve'), R('splitTone', 'Split tone'), P('shadowTint', 'Shadow tint', 'color'), P('highlightTint', 'Highlight tint', 'color'), R('halation', 'Halation'), R('streak', 'Lens streak'), P('streakColor', 'Streak color', 'color'), R('distortion', 'Lens bend', 0.2, -0.2), R('edgeBlur', 'Soft edges'), R('weave', 'Gate weave', 2), R('flicker', 'Flicker', 2), P('grainSize', 'Grain size', 'range', { min: 1, max: 4, step: 0.1 }), P('letterbox', 'Letterbox ratio', 'num', { step: 0.01, min: 0, unit: '0 = off, 2.39 = widescreen' }), R('leak', 'Light leak'), P('leakColor', 'Leak color', 'color'), R('haze', 'Haze'), P('hazeColor', 'Haze color', 'color'), R('blinds', 'Window blinds')], 'film')));
  const mbPrev = el('input', { type: 'checkbox' }); mbPrev.checked = state.previewMB;
  mbPrev.addEventListener('change', () => { state.previewMB = mbPrev.checked; state.dirty = true; });
  out.push(sect('Motion blur', ...bind(S.motionBlur, [P('enabled', 'On in renders', 'bool'), P('samples', 'Samples', 'num', { step: 1, min: 2, max: 32 }), P('shutter', 'Shutter (0–1)', 'range', { min: 0.05, max: 1, step: 0.01 })], 'mb'),
    el('div', { class: 'prow' }, el('label', { text: 'Show in preview' }), el('div', { class: 'ctl' }, mbPrev), el('span'))));
  // Transitions
  const trRows = S.transitions.map((tr, i) => {
    const del = el('button', { class: 'btn', text: '✕', title: 'Remove transition' }); del.addEventListener('click', () => edit(() => { S.transitions.splice(i, 1); }));
    const go = el('button', { class: 'btn', text: '▸', title: 'Jump to it' }); go.addEventListener('click', () => seek(tr.t));
    const ty = el('select', { class: 'field' }, ...TRANSITIONS.map((x) => el('option', { value: x, text: x }))); ty.value = tr.type; ty.addEventListener('change', () => edit(() => { tr.type = ty.value; }));
    const di = el('select', { class: 'field' }, ...DIRS.map((x) => el('option', { value: x, text: x }))); di.value = tr.dir; di.addEventListener('change', () => edit(() => { tr.dir = di.value; }));
    const tt = numInput(tr.t, 0.05, (v) => edit(() => { tr.t = v; S.transitions.sort((a, b) => a.t - b.t); }, { key: 'trt' + i, soft: true }));
    const du = numInput(tr.dur, 0.05, (v) => edit(() => { tr.dur = Math.max(0.05, v); }, { key: 'trd' + i, soft: true }));
    tt.title = 'Cut time (s)'; du.title = 'Duration (s)';
    return el('div', { class: 'trrow' }, tt, du, ty, di, go, del);
  });
  const addTr = el('button', { class: 'btn', text: 'Add transition at playhead' });
  addTr.addEventListener('click', () => edit(() => { S.transitions.push({ t: frameSnap(state.t), dur: 0.5, type: 'crossfade', dir: 'left', color: '#000000' }); S.transitions.sort((a, b) => a.t - b.t); }));
  out.push(sect('Transitions', el('p', { class: 'hint', text: 'A transition blends what ends at the cut into what starts at it. Time · length · type · direction.' }), ...trRows, addTr));
  // Markers
  const mkRows = S.markers.slice(0, 60).map((m, i) => {
    const del = el('button', { class: 'btn', text: '✕' }); del.addEventListener('click', () => edit(() => { S.markers.splice(i, 1); }));
    const go = el('button', { class: 'btn', text: `${m.t.toFixed(2)}s` }); go.addEventListener('click', () => seek(m.t));
    const lab = el('input', { class: 'field', type: 'text' }); lab.value = m.label; lab.addEventListener('input', () => edit(() => { m.label = lab.value; }, { key: 'mk' + i, soft: true }));
    return el('div', { class: 'trrow' }, go, lab, del);
  });
  const addMk = el('button', { class: 'btn', text: 'Add marker (M)' }); addMk.addEventListener('click', addMarker);
  const clrMk = el('button', { class: 'btn', text: 'Clear all' }); clrMk.addEventListener('click', () => edit(() => { S.markers = []; }));
  out.push(sect(`Markers (${S.markers.length})`, ...mkRows, el('div', { class: 'rowbtns' }, addMk, clrMk)));
  // Fonts
  const fRows = S.fonts.map((f, i) => { const del = el('button', { class: 'btn', text: '✕' }); del.addEventListener('click', () => edit(() => { S.fonts.splice(i, 1); })); return el('div', { class: 'trrow' }, el('span', { text: `${f.family} ${f.weight || ''} ${f.style || ''}` }), del); });
  const addF = el('button', { class: 'btn', text: 'Add font file…' });
  addF.addEventListener('click', () => pickFile('font', (src, name) => {
    const family = name.replace(/[-_](regular|bold|black|light|medium|semibold|italic|variable|vf).*$/i, '').replace(/[-_]+/g, ' ').trim() || name;
    const weight = /black/i.test(name) ? '900' : /extrabold/i.test(name) ? '800' : /semibold/i.test(name) ? '600' : /bold/i.test(name) ? '700' : /medium/i.test(name) ? '500' : /light/i.test(name) ? '300' : '400';
    edit(() => { S.fonts.push({ family, src, weight, style: /italic/i.test(name) ? 'italic' : 'normal' }); });
    loadSceneFonts().then(() => { renderInspector(); toast(`Font "${family}" added. Pick it in any text layer.`); });
  }));
  out.push(sect('Brand fonts', ...fRows, addF));
  // Compositions (stored on the root scene, usable from any timeline)
  const cRows = Object.entries(ROOT.comps || {}).map(([id, c]) => {
    const open = el('button', { class: 'btn', text: 'Open' }); open.addEventListener('click', () => { if (S !== ROOT) exitComp(0); enterComp(id); });
    const place = el('button', { class: 'btn', text: 'Add', title: 'Add this composition as a layer here' });
    place.addEventListener('click', () => { if (c === S) return toast('A composition cannot contain itself.'); addLayer('comp', { comp: id }, { name: c.name }); });
    const del = el('button', { class: 'btn', text: '✕', title: 'Delete composition (layers that use it stop drawing)' });
    del.addEventListener('click', () => { if (c === S) return toast('Leave this composition before deleting it.'); edit(() => { delete ROOT.comps[id]; }); });
    return el('div', { class: 'trrow' }, el('span', { text: `${c.name} · ${c.width}×${c.height} · ${c.duration}s` }), open, place, del);
  });
  const newC = el('button', { class: 'btn', text: 'New composition' });
  newC.addEventListener('click', () => {
    ROOT.comps = ROOT.comps || {}; let n = 1; while (ROOT.comps['comp' + n]) n++;
    const id = 'comp' + n;
    edit(() => { ROOT.comps[id] = normalizeScene({ name: `Comp ${n}`, width: S.width, height: S.height, fps: S.fps, duration: S.duration, background: { type: 'none' }, layers: [] }, { isComp: true }); });
    addLayer('comp', { comp: id }, { name: `Comp ${n}` });
  });
  const preB = el('button', { class: 'btn', text: 'Precompose selection' }); preB.addEventListener('click', precompose);
  // Unreal Engine bridge
  const ueOut = el('button', { class: 'btn', text: 'Export 3D shot for Unreal' });
  ueOut.addEventListener('click', async () => {
    ueOut.disabled = true; ueOut.textContent = 'Packaging…';
    try {
      const pkg = await exportUnrealPackage();
      if (window.foundryDesktop && window.foundryDesktop.writeBundle) {
        const dir = await window.foundryDesktop.writeBundle(slug(S.name), pkg.files);
        toast(dir ? `Unreal package written to ${dir}. Run mf_unreal_render.py in Unreal.` : 'Export cancelled.');
      } else await saveFile(`${slug(S.name)}-unreal.zip`, new Blob([zipSync(pkg.files, { level: 6 })], { type: 'application/zip' }));
      if (pkg.warnings.length) toast(pkg.warnings[0]);
    } catch (e) { toast('Unreal export failed: ' + (e.message || e)); }
    ueOut.disabled = false; ueOut.textContent = 'Export 3D shot for Unreal';
  });
  const ueIn = el('button', { class: 'btn', text: 'Import Unreal render…' });
  ueIn.addEventListener('click', () => pickFile('image', (src) => {
    const pattern = framePattern(src);
    if (!pattern || src.startsWith('data:')) { toast('Pick the first frame (e.g. render/mf.0000.png) in the desktop app.'); return; }
    // A plate render (opaque full frame) goes under everything; the render script records the mode in _done.txt.
    const folder = pattern.slice(0, pattern.lastIndexOf('/') + 1);
    fetch(resolveSrc(folder + '_done.txt')).then((r) => (r.ok ? r.text() : '')).catch(() => '').then((txt) => {
      const bottom = /mode=plate/.test(txt);
      let r;
      edit(() => { r = attachUnrealRender(pattern, { bottom }); });
      select(r.layer.id);
      toast(bottom ? `Unreal plate placed under everything; ${r.hidden} 3D layer(s) hidden (undo to restore).` : `Unreal frames placed where the 3D layers were; ${r.hidden} 3D layer(s) hidden (undo to restore).`);
    });
  }));
  out.push(sect('Unreal Engine', el('p', { class: 'hint', text: 'Render this timeline\'s 3D in Unreal: export a package (geometry, per-frame animation, camera, lights and a render script), run mf_unreal_render.py in Unreal 5.3+, then import the frames back. 2D layers stay here and composite on top.' }), el('div', { class: 'rowbtns' }, ueOut, ueIn)));
  out.push(sect(`Compositions (${Object.keys(ROOT.comps || {}).length})`, el('p', { class: 'hint', text: 'Nested timelines with their own size, length and 3D world. Double-click a comp layer to edit inside it.' }), ...cRows, el('div', { class: 'rowbtns' }, newC, preB)));
  out.push(sect('Shortcuts', el('p', { class: 'hint', text: 'Space play · ← → frame · Shift+← → second · Home/End · K key all · M marker · W/E/R gizmo · Ctrl+C / Ctrl+V copy/paste layer · Ctrl+D duplicate · Delete remove · Ctrl+Z / Ctrl+Shift+Z undo/redo · Ctrl+wheel zoom stage · drag corners to scale, the dot to rotate.' })));
  return out;
}
function addMarker() { edit(() => { S.markers.push({ t: frameSnap(state.t), label: '' }); S.markers.sort((a, b) => a.t - b.t); }); }

/* ================= layer ops ================= */
function addLayer(type, props = {}, extra = {}) {
  const t = frameSnap(state.t);
  const l = makeLayer(type, props, extra);
  if (!IS3D(l) && !['audio', 'captions', 'null', 'camera'].includes(type) && t < S.duration - 0.5 && extra.start == null) l.start = t;
  if (type === 'light' || type === 'group' || type === 'camera') l.start = 0;
  edit(() => {
    if (IS3D(l)) { const i = S.layers.findIndex((x) => IS3D(x) || x.type === 'camera'); S.layers.splice(i < 0 ? S.layers.length : i, 0, l); }
    else S.layers.unshift(l);
  });
  select(l.id);
  return l;
}
function duplicateLayer(l) {
  const c = clone(l); c.id = uid(l.type[0]); c.name = l.name + ' copy';
  edit(() => { S.layers.splice(S.layers.indexOf(l), 0, c); });
  select(c.id);
}
function moveLayer(l, d) {
  const i = S.layers.indexOf(l), j = clamp(i + d, 0, S.layers.length - 1);
  if (i === j) return;
  edit(() => { S.layers.splice(i, 1); S.layers.splice(j, 0, l); });
}
function deleteLayers(list) {
  const cams = S.layers.filter((x) => x.type === 'camera').length;
  if (list.filter((x) => x.type === 'camera').length >= cams) list = list.filter((x) => x.type !== 'camera');   // always keep one camera
  if (!list.length) return;
  const ids = new Set(list.map((x) => x.id));
  edit(() => {
    S.layers = S.layers.filter((x) => !ids.has(x.id));
    for (const x of S.layers) for (const ref of ['parent', 'maskBy', 'duckUnder']) if (ids.has(x.props[ref])) x.props[ref] = '';
  });
  state.sel = null; state.multi.clear(); attachGizmo(); renderInspector(); renderLayerList(); renderTimeline();
}
function deleteLayer(l) { if (l) deleteLayers([l]); }
let layerClipboard = null;
function copyLayer() { const l = selLayer(); if (!l) return; layerClipboard = clone(l); try { navigator.clipboard.writeText(JSON.stringify(l, null, 2)); } catch {} toast(`Copied “${l.name}”`); }
function pasteLayer() {
  if (!layerClipboard) return;
  const c = clone(layerClipboard); c.id = uid(c.type[0]); c.name = c.name + ' copy';
  const dt = frameSnap(state.t) - (c.start || 0);
  if (!IS3D(c) && c.type !== 'camera') { c.start = (c.start || 0) + dt; if (c.end != null) c.end += dt; for (const arr of Object.values(c.keys)) for (const k of arr) k.t += dt; }
  edit(() => { const i = state.sel ? S.layers.findIndex((x) => x.id === state.sel) : 0; S.layers.splice(Math.max(0, i), 0, c); });
  select(c.id);
}

/* ================= files ================= */
const ACCEPT = { image: 'image/*', video: 'video/*', audio: 'audio/*', model: '.glb,.gltf,model/gltf-binary', texture: 'image/*,video/*', hdri: '.hdr,.jpg,.jpeg,.png,.exr', lut: '.cube', font: '.woff2,.woff,.ttf,.otf' };
function readAsDataURL(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); }); }
/* Unreal return path. "render/mf.0000.png" -> "render/mf.%04d.png" (null if the name has no frame number). */
function framePattern(src) {
  const m = /(\d+)(\.(png|jpe?g|exr))$/i.exec(src || '');
  return m ? src.slice(0, m.index) + `%0${m[1].length}d` + m[2] : null;
}
/* Put an Unreal frame sequence into the current timeline. Alpha renders go where the 3D layers were, so 2D layers
   above them still composite on top; opaque full-frame plates (bloom, fog, sky kept) go to the bottom with
   { bottom: true }. The 3D layers it replaces are hidden, not deleted. Callers wrap this in edit() for undo. */
function attachUnrealRender(pattern, { frames = 0, bottom = false, hide3D = true, name = 'Unreal render' } = {}) {
  if (!isSeq(pattern)) throw new Error(`Not a frame pattern: ${pattern} (expected something like render/mf.%04d.png)`);
  const threeD = S.layers.filter((x) => x.type === 'mesh' || x.type === 'model');
  // S.layers[0] is the TOP of the stack (compose() draws from the end of the array to the start), so "bottom" means
  // the end of the list. Splicing plates in at index 0 put the opaque plate over every caption and 2D overlay.
  const at = bottom ? S.layers.length : (threeD.length ? S.layers.indexOf(threeD[0]) : 0);
  const l = makeLayer('video', { src: pattern, fit: 'cover', w: 1, h: 1, volume: 0, seqFrames: frames > 0 ? frames : Math.round(S.duration * S.fps) }, { name, start: 0 });
  S.layers.splice(at, 0, l);
  if (hide3D) for (const x of threeD) x.visible = false;
  // A plate already contains Unreal's floor; the preview floor would be drawn over it by the (now empty) 3D pass.
  if (bottom && hide3D) S.world.floor = false;
  return { layer: l, hidden: hide3D ? threeD.length : 0 };
}
function pickFile(type, cb) {
  const inp = $('#fileIn');
  inp.value = ''; inp.accept = ACCEPT[type] || '*/*';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    const name = f.name.replace(/\.[^.]+$/, '');
    // Desktop: reference the file on disk instead of embedding it in the scene.
    const p = window.foundryDesktop ? window.foundryDesktop.filePath(f) : '';
    if (p) { cb(p.replace(/\\/g, '/'), name); return; }
    if (f.size > 80e6) toast('Large file: it will be embedded in the scene, which may be slow.');
    let src = await readAsDataURL(f);
    if (type === 'hdri' && /\.hdr$/i.test(f.name)) src = src.replace(/^data:[^;]*/, 'data:image/vnd.radiance');
    cb(src, name);
  };
  inp.click();
}
function pickText(accept, cb) {
  const inp = $('#fileIn');
  inp.value = ''; inp.accept = accept;
  inp.onchange = async () => { const f = inp.files[0]; if (f) cb(await f.text(), f.name); };
  inp.click();
}

/* ================= timeline ================= */
const TL = { pps: 90 };
const labelW = () => $('#ruler .corner').getBoundingClientRect().width || 168;
function snapTime(t, exclude) {
  const thr = 7 / TL.pps;
  const cands = [0, S.duration, state.t, ...S.markers.map((m) => m.t), ...S.transitions.map((x) => x.t)];
  for (const l of S.layers) if (l.id !== exclude) { cands.push(l.start || 0); cands.push(layerEnd(l, S)); }
  let best = null, bd = thr;
  for (const c of cands) { const d = Math.abs(c - t); if (d < bd) { bd = d; best = c; } }
  return best == null ? frameSnap(t) : best;
}
function drawWave(clip, l) {
  if (state.headless) return;   // a render job has nobody to show the waveform to
  waveformPeaks(l.props.src, 600).then((w) => {
    if (!w || !clip.isConnected) return;
    const c = el('canvas', { class: 'wave' });
    const st = l.start || 0, en = layerEnd(l, S), sp = l.props.speed || 1, off = l.props.offset || 0;
    const wpx = Math.max(4, (en - st) * TL.pps); c.width = Math.min(4000, Math.round(wpx)); c.height = 18;
    const g = c.getContext('2d'); g.fillStyle = 'rgba(255,255,255,.75)';
    for (let x = 0; x < c.width; x++) {
      const srcT = off + (x / c.width) * (en - st) * sp;
      const i = Math.floor(srcT / w.duration * w.peaks.length);
      const v = i >= 0 && i < w.peaks.length ? w.peaks[i] : 0;
      const h = Math.max(1, v * 16); g.fillRect(x, 9 - h / 2, 1, h);
    }
    clip.prepend(c);
  });
}
function renderTimeline() {
  const pps = TL.pps, laneW = S.duration * pps + 60;
  $('#tlInner').style.width = (labelW() + laneW) + 'px';
  const rl = $('#rulerLane'); rl.style.width = laneW + 'px';
  const ticks = [];
  const step = pps > 160 ? 0.25 : pps > 60 ? 0.5 : 1;
  for (let s = 0; s <= S.duration + 1e-6; s += step) {
    const major = Math.abs(s - Math.round(s)) < 1e-6;
    ticks.push(el('div', { class: 'tick' + (major ? ' major' : ''), style: `left:${s * pps}px` }, major ? el('b', { text: s + 's' }) : null));
  }
  for (const m of S.markers) { const d = el('div', { class: 'marker' + (m.label === 'beat' ? ' beat' : ''), style: `left:${m.t * pps}px`, title: `${m.label || 'Marker'} · ${m.t.toFixed(2)}s` }); d.addEventListener('pointerdown', (e) => { e.stopPropagation(); seek(m.t); }); ticks.push(d); }
  for (const tr of S.transitions) ticks.push(el('div', { class: 'trbadge', style: `left:${(tr.t - tr.dur / 2) * pps}px;width:${tr.dur * pps}px`, title: `${tr.type} transition at ${tr.t}s` }));
  rl.replaceChildren(...ticks);
  const rows = [];
  for (const l of S.layers) {
    const isSel = l.id === state.sel;
    const lane = el('div', { class: 'lane' });
    const st = l.start || 0, en = layerEnd(l, S);
    const clip = el('div', { class: 'clip', style: `left:${st * pps}px;width:${Math.max(4, (en - st) * pps)}px;background:${SCHEMA[l.type].color}` },
      el('div', { class: 'h l' }), el('span', { text: l.name }), el('div', { class: 'h r' }));
    clipDrag(clip, l);
    if ((l.type === 'audio' || l.type === 'video') && l.props.src) drawWave(clip, l);
    lane.append(clip);
    const times = new Set();
    for (const arr of Object.values(l.keys)) for (const k of arr) times.add(k.t);
    if (!isSel) for (const kt of times) lane.append(el('div', { class: 'key ghost', style: `left:${kt * pps}px` }));
    const name = el('div', { class: 'tlname' }, el('span', { class: 'dot', style: `width:8px;height:8px;border-radius:2px;flex:0 0 8px;background:${SCHEMA[l.type].color}` }), el('span', { text: l.name }));
    name.addEventListener('click', () => select(l.id));
    rows.push(el('div', { class: 'tlrow' + (isSel ? ' sel' : '') }, name, lane));
    if (isSel) {
      for (const [prop, arr] of Object.entries(l.keys)) {
        const sl = el('div', { class: 'lane' });
        arr.forEach((k, i) => {
          const isK = state.selKey && state.selKey.id === l.id && state.selKey.prop === prop && state.selKey.i === i;
          const d = el('div', { class: 'key' + (isK ? ' selk' : ''), style: `left:${k.t * pps}px`, title: `${prop} @ ${k.t.toFixed(2)}s · ${k.ease}` });
          keyDrag(d, l, prop, i);
          sl.append(d);
        });
        rows.push(el('div', { class: 'tlrow sub sel' }, el('div', { class: 'tlname', text: prop }), sl));
      }
    }
  }
  $('#tlRows').replaceChildren(...rows);
  const ks = state.selKey && S.layers.find((x) => x.id === state.selKey.id);
  const kobj = ks && ks.keys[state.selKey.prop] && ks.keys[state.selKey.prop][state.selKey.i];
  $('#keyTools').hidden = !kobj;
  if (kobj) { const sel = $('#keyEase'); if (![...sel.options].some((o) => o.value === kobj.ease)) sel.append(el('option', { value: kobj.ease, text: kobj.ease })); sel.value = kobj.ease || 'inOut'; }
  renderGraph();
  placePlayhead();
}
/* ================= graph editor ================= */
const GE = { on: false, pts: [], series: [] };
const GE_COLORS = ['#e2553c', '#2f6fdb', '#3c8d7a', '#c99a12', '#7a5bc4', '#d14f8a', '#4a9bd1', '#8a6d3b'];
function graphSeries(l) {
  const out = [];
  for (const [prop, arr] of Object.entries(l.keys || {})) {
    const v0 = arr[0].v;
    if (isNum(v0)) out.push({ prop, comp: -1 });
    else if (Array.isArray(v0) && v0.every(isNum)) v0.forEach((_, i) => out.push({ prop, comp: i }));
  }
  return out;
}
const compVal = (v, comp) => (comp < 0 ? v : v[comp]);
function renderGraph() {
  const cv = $('#graph');
  if (!GE.on) { cv.hidden = true; $('#tlRows').hidden = false; return; }
  $('#tlRows').hidden = true; cv.hidden = false;
  const dpr = window.devicePixelRatio || 1, lw = labelW(), pps = TL.pps;
  const W = lw + S.duration * pps + 60, H = Math.max(140, $('#tlBody').clientHeight - 26);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const css = getComputedStyle(document.documentElement), fg = css.getPropertyValue('--fg'), mut = css.getPropertyValue('--muted'), line = css.getPropertyValue('--line');
  g.clearRect(0, 0, W, H);
  GE.pts = [];
  const l = selLayer();
  g.font = '12px Inter, system-ui, sans-serif';
  if (!l || !graphSeries(l).length) { g.fillStyle = mut; g.fillText('Select a layer with numeric keyframes to edit its curves.', lw + 12, 24); return; }
  const top = 14, bot = 18, ph = H - top - bot;
  g.strokeStyle = line; g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const y = top + ph * i / 4; g.beginPath(); g.moveTo(lw, y); g.lineTo(W, y); g.stroke(); }
  GE.series = graphSeries(l).map((s, si) => {
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i <= 200; i++) { const v = compVal(valueAt(l, s.prop, S.duration * i / 200), s.comp); mn = Math.min(mn, v); mx = Math.max(mx, v); }
    for (const k of l.keys[s.prop]) { const v = compVal(k.v, s.comp); mn = Math.min(mn, v); mx = Math.max(mx, v); }
    if (mx - mn < 1e-6) { mn -= 1; mx += 1; }
    const pad = (mx - mn) * 0.1;
    return { ...s, mn: mn - pad, mx: mx + pad, color: GE_COLORS[si % GE_COLORS.length] };
  });
  const yOf = (s, v) => top + (1 - (v - s.mn) / (s.mx - s.mn)) * ph;
  GE.series.forEach((s, si) => {
    g.strokeStyle = s.color; g.lineWidth = 2; g.beginPath();
    const arr = l.keys[s.prop], t0 = arr[0].t, t1 = arr[arr.length - 1].t;
    for (let x = lw + t0 * pps; x <= lw + t1 * pps + 0.5; x += 2) { const t = (x - lw) / pps; const y = yOf(s, compVal(valueAt(l, s.prop, t), s.comp)); x === lw + t0 * pps ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.stroke();
    arr.forEach((k, i) => {
      const x = lw + k.t * pps, y = yOf(s, compVal(k.v, s.comp));
      const isK = state.selKey && state.selKey.id === l.id && state.selKey.prop === s.prop && state.selKey.i === i;
      g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = isK ? s.color : css.getPropertyValue('--panel'); g.strokeStyle = s.color; g.lineWidth = 2; g.fillRect(-4, -4, 8, 8); g.strokeRect(-4, -4, 8, 8); g.restore();
      GE.pts.push({ s, i, x, y });
    });
    // legend in the label column
    const ly = top + 6 + si * 18;
    g.fillStyle = css.getPropertyValue('--panel'); g.fillRect(0, ly - 12, lw - 1, 18);
    g.fillStyle = s.color; g.fillRect(8, ly - 7, 10, 10);
    g.fillStyle = fg; g.fillText(`${s.prop}${s.comp >= 0 ? '.' + 'xyz'[s.comp] : ''}`, 24, ly + 2);
    g.fillStyle = mut; g.fillText(`${+s.mn.toFixed(2)}…${+s.mx.toFixed(2)}`, 96, ly + 2);
  });
}
function initGraph() {
  const cv = $('#graph');
  cv.addEventListener('pointerdown', (e) => {
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    let best = null, bd = 10;
    for (const p of GE.pts) { const d = Math.hypot(p.x - px, p.y - py); if (d < bd) { bd = d; best = p; } }
    const l = selLayer();
    if (!best || !l) { if (px > labelW()) seek(frameSnap((px - labelW()) / TL.pps)); return; }
    const k = l.keys[best.s.prop][best.i];
    state.selKey = { id: l.id, prop: best.s.prop, i: best.i };
    seek(k.t);
    const t0 = k.t, v0 = compVal(k.v, best.s.comp), s = best.s, key = 'graph' + performance.now();
    const ph = cv.clientHeight - 32;
    cv.setPointerCapture(e.pointerId);
    const mv = (ev) => {
      const dx = ev.clientX - e.clientX, dy = ev.clientY - e.clientY;
      edit(() => {
        const nv = v0 - dy / ph * (s.mx - s.mn);
        if (s.comp < 0) k.v = +nv.toFixed(4); else { k.v = clone(k.v); k.v[s.comp] = +nv.toFixed(4); }
        if (!ev.shiftKey) { k.t = clamp(ev.altKey ? frameSnap(t0 + dx / TL.pps) : snapTime(t0 + dx / TL.pps, null), 0, S.duration); l.keys[s.prop].sort((a, b) => a.t - b.t); state.selKey.i = l.keys[s.prop].indexOf(k); }
      }, { key, soft: true });
      seek(k.t);
    };
    const up = () => { cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerup', up); renderInspector(); };
    cv.addEventListener('pointermove', mv); cv.addEventListener('pointerup', up);
  });
}

function placePlayhead() {
  const ph = $('#playhead');
  ph.style.left = (labelW() + state.t * TL.pps) + 'px';
  ph.style.height = Math.max($('#tlBody').clientHeight, $('#tlInner').offsetHeight + 22) + 'px';
  $('#timecode').textContent = `${fmtTime(state.t, S.fps)} / ${fmtTime(S.duration, S.fps)}`;
}
function dragOn(elm, onStart, onMove, onEnd) {
  elm.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.stopPropagation(); e.preventDefault();
    const x0 = e.clientX, ctx = onStart(e) || {};
    let moved = false;
    const mv = (ev) => { moved = true; onMove((ev.clientX - x0) / TL.pps, ctx, ev); };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); onEnd && onEnd(moved, ctx); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  });
}
function clipDrag(clip, l) {
  dragOn(clip, (e) => {
    if (e.shiftKey || e.ctrlKey || e.metaKey) { select(l.id, { add: true }); return { skip: true }; }
    if (state.sel !== l.id) { if (!state.multi.has(l.id)) state.multi = new Set([l.id]); state.sel = l.id; attachGizmo(); renderLayerList(); renderInspector(); }
    if (l.locked) { toast(`“${l.name}” is locked.`); return { skip: true }; }
    const mode = e.target.classList.contains('l') ? 'l' : e.target.classList.contains('r') ? 'r' : 'm';
    const members = (state.multi.size > 1 && state.multi.has(l.id) ? selectedLayers() : [l]).filter((x) => !x.locked).map((x) => ({ x, st: x.start || 0, en: layerEnd(x, S), keys: clone(x.keys) }));
    return { mode, st: l.start || 0, en: layerEnd(l, S), keys: clone(l.keys), members, key: 'clip' + l.id + performance.now() };
  }, (dt, c, ev) => {
    if (c.skip) return;
    edit(() => {
      if (c.mode === 'm') {
        let ns = c.st + dt;
        if (!ev.altKey) { const sS = snapTime(ns, l.id), sE = snapTime(ns + (c.en - c.st), l.id) - (c.en - c.st); ns = Math.abs(sS - ns) <= Math.abs(sE - ns) ? sS : sE; }
        let d = ns - c.st;
        for (const m of c.members) d = clamp(d, -m.st, S.duration - m.st - 1 / S.fps);
        for (const m of c.members) {
          const x = m.x;
          x.start = m.st + d; x.end = m.en >= S.duration && d >= 0 ? null : Math.min(S.duration, m.en + d);
          if (x.end != null && x.end >= S.duration) x.end = null;
          for (const [p, arr] of Object.entries(m.keys)) x.keys[p] = arr.map((k) => ({ ...k, t: Math.max(0, k.t + d) }));
        }
      } else if (c.mode === 'l') l.start = clamp(ev.altKey ? frameSnap(c.st + dt) : snapTime(c.st + dt, l.id), 0, layerEnd(l, S) - 1 / S.fps);
      else { const e2 = clamp(ev.altKey ? frameSnap(c.en + dt) : snapTime(c.en + dt, l.id), (l.start || 0) + 1 / S.fps, S.duration); l.end = e2 >= S.duration ? null : e2; }
    }, { key: c.key, soft: true });
  }, (moved) => { if (!moved) renderTimeline(); renderInspector(); });
}
function keyDrag(d, l, prop, i) {
  dragOn(d, () => {
    state.selKey = { id: l.id, prop, i };
    const k = l.keys[prop][i];
    seek(k.t);
    return { t0: k.t, k, key: 'key' + l.id + prop + performance.now() };
  }, (dt, c, ev) => {
    edit(() => { c.k.t = clamp(ev.altKey ? frameSnap(c.t0 + dt) : snapTime(c.t0 + dt, null), 0, S.duration); l.keys[prop].sort((a, b) => a.t - b.t); state.selKey.i = l.keys[prop].indexOf(c.k); }, { key: c.key, soft: true });
    seek(c.k.t);
  }, () => renderTimeline());
}

/* ================= playback ================= */
function seek(t) {
  state.t = clamp(t, 0, S.duration);
  state.dirty = true;
  placePlayhead();
  refreshInspector();
}
function setPlaying(p) {
  state.playing = p;
  $('#playBtn').textContent = p ? '❚❚' : '▶';
  if (p && state.t >= S.duration - 1e-3) state.t = 0;
  syncMedia(true);
}
const audioEls = new Map();
function syncMedia(force = false) {
  const items = [];
  for (const l of S.layers) {
    if (l.type === 'video') { const e = getVideo(l); if (e) items.push({ l, m: e.v, vol: gainAt(l, state.t) }); }
    if (l.type === 'audio' && l.props.src) {
      let a = audioEls.get(l.id);
      if (!a || a._src !== l.props.src) { a && a.pause(); a = new Audio(resolveSrc(l.props.src)); a._src = l.props.src; a.preload = 'auto'; audioEls.set(l.id, a); }
      items.push({ l, m: a, vol: gainAt(l, state.t) });
    }
  }
  for (const [id, a] of audioEls) if (!S.layers.some((l) => l.id === id)) { a.pause(); audioEls.delete(id); }
  for (const e of texCache.values()) if (e.v) { if (state.playing && !state.exporting) { if (e.v.paused) e.v.play().catch(() => {}); } else if (!e.v.paused) e.v.pause(); }
  for (const { l, m, vol } of items) {
    const on = layerActive(l, state.t, S) && l.visible !== false;
    const want = videoTimeFor(l, state.t);
    m.volume = clamp(vol ?? 1, 0, 1);
    m.playbackRate = l.props.speed || 1;
    if (state.playing && on && !state.exporting) {
      if (m.paused) { m.currentTime = want; m.play().catch(() => {}); }
      else if (Math.abs(m.currentTime - want) > 0.25) m.currentTime = want;
    } else {
      if (!m.paused) m.pause();
      if (l.type === 'video' && on && (force || Math.abs(m.currentTime - want) > 0.5 / S.fps) && m.readyState >= 1) m.currentTime = want;
    }
  }
}

let lastTs = 0;
function tick(ts) {
  const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0;
  lastTs = ts;
  if (state.playing && !state.exporting) {
    let t = state.t + dt;
    if (t >= S.duration) { if (state.loop) { t = 0; syncMedia(true); } else { t = S.duration; setPlaying(false); } }
    state.t = t; state.dirty = true; placePlayhead();
    if (Math.round(t * 10) !== Math.round((t - dt) * 10)) refreshInspector();
  }
  if (!state.exporting) {
    syncMedia();
    if (state.dirty || state.playing || hasLiveMedia()) {
      state.dirty = false;
      try { renderFrame(state.t); } catch (e) { console.error(e); $('#stageMsg').textContent = 'Render error: ' + e.message; }
    }
  }
  requestAnimationFrame(tick);
}
const hasLiveMedia = () => S.layers.some((l) => (l.type === 'model' && objs.get(l.id) && objs.get(l.id).mixer) || (l.type === 'mesh' && l.props.texture && isVideoSrc(l.props.texture)));

/* ================= stage sizing, zoom & viewport ================= */
function fitStage() {
  const st = $('#stage').getBoundingClientRect();
  const pad = 24, ar = S.width / S.height;
  let w = st.width - pad * 2, h = w / ar;
  if (h > st.height - pad * 2) { h = st.height - pad * 2; w = h * ar; }
  w *= state.zoom; h *= state.zoom;
  const fb = $('#frameBox');
  fb.style.width = Math.max(40, w) + 'px'; fb.style.height = Math.max(40, h) + 'px';
  $('#zoomLbl').textContent = Math.round(state.zoom * 100) + '%';
}
function setZoom(z) { state.zoom = clamp(z, 0.25, 6); fitStage(); }
function framePoint(e) {
  const r = view.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * S.width, y: (e.clientY - r.top) / r.height * S.height, nx: ((e.clientX - r.left) / r.width) * 2 - 1, ny: -((e.clientY - r.top) / r.height) * 2 + 1, sc: S.width / r.width };
}
function hit2D(pt) {
  for (const l of S.layers) {
    if (IS3D(l) || l.locked || !layerActive(l, state.t, S)) continue;
    const b = hitBoxes.get(l.id);
    if (b && pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) return l;
  }
  return null;
}
const raycaster = new THREE.Raycaster();
function hit3D(pt) {
  raycaster.setFromCamera(new THREE.Vector2(pt.nx, pt.ny), state.freeCam ? freeCam : shotCam);
  const cands = [];
  for (const l of S.layers) { if ((l.type === 'mesh' || l.type === 'model') && !l.locked && layerActive(l, state.t, S)) { const o = objs.get(l.id); if (o) cands.push([o.obj, l]); } }
  const hits = raycaster.intersectObjects(cands.map((c) => c[0]), true);
  if (!hits.length) return null;
  let n = hits[0].object;
  while (n) { const c = cands.find((x) => x[0] === n); if (c) return c[1]; n = n.parent; }
  return null;
}
/* Snap a 2D layer center to frame center, thirds and other layers' centers. */
function snap2D(l, x, y, pt) {
  const thr = 0.012;
  const xs = [0.5, 1 / 3, 2 / 3], ys = [0.5, 1 / 3, 2 / 3];
  for (const o of S.layers) { if (o === l || IS3D(o) || !layerActive(o, state.t, S)) continue; const b = hitBoxes.get(o.id); if (b) { xs.push((b.x + b.w / 2) / S.width); ys.push((b.y + b.h / 2) / S.height); } }
  const lines = [];
  let bx = null, by = null;
  for (const c of xs) if (Math.abs(c - x) < thr && (bx == null || Math.abs(c - x) < Math.abs(bx - x))) bx = c;
  for (const c of ys) if (Math.abs(c - y) < thr && (by == null || Math.abs(c - y) < Math.abs(by - y))) by = c;
  if (bx != null) { x = bx; lines.push({ x: bx }); }
  if (by != null) { y = by; lines.push({ y: by }); }
  state.snapLines = lines;
  return [x, y];
}
function initViewport() {
  view.addEventListener('pointerdown', (e) => {
    if (gizmo.dragging || gizmo.axis) return;      // the 3D gizmo owns this press
    if (state.freeCam && e.button !== 0) return;
    const pt = framePoint(e);
    const l0 = selLayer();
    // 2D handles on the current selection: scale corners and the rotate dot
    const f = selectionFrame();
    if (f && l0 && !IS3D(l0) && l0.type !== 'captions') {
      const near = (x, y) => Math.hypot(pt.x - x, pt.y - y) < f.hs * 2.2;
      const cx = f.b.x + f.b.w / 2, cy = f.b.y + f.b.h / 2;
      const key = 'handle' + l0.id + performance.now();
      let mode = null;
      if (near(f.rot[0], f.rot[1])) mode = 'rot'; else if (f.corners.some(([x, y]) => near(x, y))) mode = 'scale';
      if (mode) {
        const s0 = valueAt(l0, 'scale', state.t) ?? 1, r0 = valueAt(l0, 'rotation', state.t) ?? 0;
        const d0 = Math.hypot(pt.x - cx, pt.y - cy) || 1, a0 = Math.atan2(pt.y - cy, pt.x - cx);
        view.setPointerCapture(e.pointerId);
        const mv = (ev) => {
          const p2 = framePoint(ev);
          edit(() => {
            if (mode === 'scale') setProp(l0, 'scale', +(s0 * (Math.hypot(p2.x - cx, p2.y - cy) / d0)).toFixed(3));
            else { let r = r0 + (Math.atan2(p2.y - cy, p2.x - cx) - a0) / DEG; if (ev.shiftKey) r = Math.round(r / 15) * 15; setProp(l0, 'rotation', +r.toFixed(1)); }
          }, { key, soft: true });
        };
        const up = () => { view.removeEventListener('pointermove', mv); view.removeEventListener('pointerup', up); renderInspector(); };
        view.addEventListener('pointermove', mv); view.addEventListener('pointerup', up);
        return;
      }
    }
    const l2 = hit2D(pt);
    if (state.freeCam && !l2) { const l3 = hit3D(pt); if (l3 && e.detail >= 2) select(l3.id); return; }
    if (l2) {
      if (e.shiftKey || e.ctrlKey || e.metaKey) { select(l2.id, { add: true }); return; }
      if (state.multi.has(l2.id) && state.multi.size > 1) { state.sel = l2.id; renderInspector(); renderLayerList(); } else select(l2.id);
      if (l2.type === 'captions') return;
      const group = selectedLayers().filter((x) => !IS3D_TYPE(x.type) && x.type !== 'captions' && x.type !== 'audio' && !x.locked && 'x' in x.props);
      const starts = group.map((x) => [x, valueAt(x, 'x', state.t), valueAt(x, 'y', state.t)]);
      const x0 = valueAt(l2, 'x', state.t), y0 = valueAt(l2, 'y', state.t), key = 'drag' + l2.id + performance.now();
      view.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        const p2 = framePoint(ev);
        let nx = x0 + (p2.x - pt.x) / S.width, ny = y0 + (p2.y - pt.y) / S.height;
        if (!ev.altKey && !l2.props.parent && group.length === 1) [nx, ny] = snap2D(l2, nx, ny, p2); else state.snapLines = [];
        const dx = nx - x0, dy = ny - y0;
        edit(() => { for (const [x, sx, sy] of starts) { setProp(x, 'x', +(sx + dx).toFixed(4)); setProp(x, 'y', +(sy + dy).toFixed(4)); } }, { key, soft: true });
      };
      const up = () => { state.snapLines = []; state.dirty = true; view.removeEventListener('pointermove', mv); view.removeEventListener('pointerup', up); renderInspector(); };
      view.addEventListener('pointermove', mv); view.addEventListener('pointerup', up);
      return;
    }
    const l3 = hit3D(pt);
    select(l3 ? l3.id : null);
  });
  $('#stage').addEventListener('wheel', (e) => {
    if (!(e.ctrlKey || e.metaKey) || state.freeCam) return;
    e.preventDefault(); setZoom(state.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12));
  }, { passive: false });
}
