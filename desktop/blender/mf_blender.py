"""Motion Foundry Blender plate engine.

  blender -b -P desktop/blender/mf_blender.py -- <shot.json> --out <dir>
          [--scale 0.6667] [--samples 64] [--frames 0-179] [--still N[,N..]]
          [--res WxH] [--threads N] [--force]

Reads a shot JSON (units: metres, Z up, time in seconds) and builds and renders
the scene with Cycles on the CPU: OIDN denoise, AgX (Filmic fallback), 16-bit
PNG, motion blur, persistent data. Everything is procedural: geometry from
bevel / subdivision / solidify, materials from shader nodes. No downloads.

Sequence frames are written as f_00000.png ... and skipped when they already
exist (resumable). --still N writes still_0NNN.png at full detail instead.
"""
import bpy, bmesh, sys, os, json, math, time, random
from mathutils import Vector, Matrix, Euler, Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))


# ----------------------------------------------------------------- utilities
def log(*a):
    print("[mf]", *a, flush=True)


def srgb(c):
    """'#rrggbb' or [r,g,b] (sRGB 0..1) -> linear RGBA tuple."""
    if isinstance(c, str):
        c = c.lstrip('#')
        c = [int(c[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]

    def f(u):
        return u / 12.92 if u <= 0.04045 else ((u + 0.055) / 1.055) ** 2.4
    return (f(c[0]), f(c[1]), f(c[2]), 1.0)


EASES = {
    'linear': lambda u: u,
    'inOutSine': lambda u: 0.5 - 0.5 * math.cos(math.pi * u),
    'inOutQuad': lambda u: 2 * u * u if u < .5 else 1 - (-2 * u + 2) ** 2 / 2,
    'inOutCubic': lambda u: 4 * u ** 3 if u < .5 else 1 - (-2 * u + 2) ** 3 / 2,
    'outCubic': lambda u: 1 - (1 - u) ** 3,
    'inCubic': lambda u: u ** 3,
    'outQuint': lambda u: 1 - (1 - u) ** 5,
}


def lerp(a, b, u):
    if isinstance(a, (list, tuple)):
        return [x + (y - x) * u for x, y in zip(a, b)]
    return a + (b - a) * u


def evalkeys(keys, t, field, default=None):
    """Piecewise eased interpolation of keys[i][field]; ease belongs to the arriving key.
    A key may carry 'arc': [dx,dy,dz], a parabolic bulge added on the way to it (for 'at')."""
    ks = [k for k in keys if field in k]
    if not ks:
        return default
    if t <= ks[0]['t']:
        return ks[0][field]
    for a, b in zip(ks, ks[1:]):
        if t <= b['t']:
            u = (t - a['t']) / max(1e-9, b['t'] - a['t'])
            u = EASES[b.get('ease', 'inOutSine')](u)
            v = lerp(a[field], b[field], u)
            if field == 'at' and 'arc' in b:
                v = [x + d * 4 * u * (1 - u) for x, d in zip(v, b['arc'])]
            return v
    return ks[-1][field]


def link(ob, parent=None):
    bpy.context.scene.collection.objects.link(ob)
    if parent is not None:
        ob.parent = parent
    return ob


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    e.empty_display_size = 0.02
    return link(e, parent)


def place(ob, spec):
    ob.location = spec.get('at', (0, 0, 0))
    r = spec.get('rot', 0)
    if isinstance(r, (int, float)):
        r = (0, 0, r)
    ob.rotation_euler = [math.radians(a) for a in r]
    s = spec.get('scale', 1)
    ob.scale = (s, s, s) if isinstance(s, (int, float)) else s


def smooth(me):
    for p in me.polygons:
        p.use_smooth = True


def mesh_obj(name, bm, mat=None, parent=None, shade=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if shade:
        smooth(me)
    ob = bpy.data.objects.new(name, me)
    if mat:
        me.materials.append(mat)
    return link(ob, parent)


def bevel(ob, width, segs=3):
    if width <= 0:
        return
    m = ob.modifiers.new('bevel', 'BEVEL')
    m.width = width
    m.segments = segs
    m.limit_method = 'ANGLE'
    m.angle_limit = math.radians(40)
    m.harden_normals = True
    w = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
    w.keep_sharp = True


def box(name, size, loc=(0, 0, 0), mat=None, parent=None, bev=0.0, segs=3, rot=None):
    """Box centred at loc; bevelled edges catch highlights."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    ob = mesh_obj(name, bm, mat, parent)
    ob.location = loc
    if rot:
        ob.rotation_euler = rot
    bevel(ob, bev, segs)
    return ob


def add_box(bm, size, loc, rot=None):
    m = Matrix.Translation(loc)
    if rot:
        m = m @ Euler(rot).to_matrix().to_4x4()
    m = m @ Matrix.Diagonal((*size, 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=m)


def lathe(name, profile, mat=None, parent=None, steps=48, subsurf=2):
    """Revolve [(r,z),...] around Z. r == 0 at either end closes with a pole."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r <= 1e-7:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / steps),
                                        r * math.sin(2 * math.pi * i / steps), z)) for i in range(steps)])
    for a, b in zip(rings, rings[1:]):
        for i in range(steps):
            j = (i + 1) % steps
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm, mat, parent)
    if subsurf:
        s = ob.modifiers.new('sub', 'SUBSURF')
        s.levels = s.render_levels = subsurf
    return ob


def tube(name, pts, radius, mat=None, parent=None, res=6, scale_y=1.0):
    """Smooth tube through points (curve with a round bevel)."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = res
    cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
    sp.resolution_u = 16
    ob = bpy.data.objects.new(name, cu)
    if mat:
        cu.materials.append(mat)
    return link(ob, parent)


# ----------------------------------------------------------------- materials
class Nodes:
    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.nt = self.mat.node_tree
        self.bsdf = next(n for n in self.nt.nodes if n.type == 'BSDF_PRINCIPLED')
        self.out = next(n for n in self.nt.nodes if n.type == 'OUTPUT_MATERIAL')

    def n(self, kind, **props):
        node = self.nt.nodes.new(kind)
        for k, v in props.items():
            if k in node.inputs:
                node.inputs[k].default_value = v
            else:
                setattr(node, k, v)
        return node

    def l(self, a, b):
        self.nt.links.new(a, b)

    def set(self, **kw):
        for k, v in kw.items():
            self.bsdf.inputs[k.replace('_', ' ')].default_value = v

    def coords(self, scale=(1, 1, 1), kind='Object'):
        tc = self.n('ShaderNodeTexCoord')
        mp = self.n('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = scale
        self.l(tc.outputs[kind], mp.inputs['Vector'])
        return mp.outputs['Vector']

    def noise(self, vec, scale, detail=4.0, rough=0.55, dist=0.0):
        nz = self.n('ShaderNodeTexNoise')
        nz.inputs['Scale'].default_value = scale
        nz.inputs['Detail'].default_value = detail
        nz.inputs['Roughness'].default_value = rough
        nz.inputs['Distortion'].default_value = dist
        self.l(vec, nz.inputs['Vector'])
        return nz.outputs[0]

    def ramp(self, fac, stops):
        r = self.n('ShaderNodeValToRGB')
        els = r.color_ramp.elements
        while len(els) < len(stops):
            els.new(0.5)
        for e, (p, c) in zip(els, stops):
            e.position = p
            e.color = c
        self.l(fac, r.inputs['Fac'])
        return r.outputs['Color']

    def bump(self, height, strength=0.1, dist=0.001):
        b = self.n('ShaderNodeBump')
        b.inputs['Strength'].default_value = strength
        b.inputs['Distance'].default_value = dist
        self.l(height, b.inputs['Height'])
        self.l(b.outputs['Normal'], self.bsdf.inputs['Normal'])
        return b

    def maprange(self, val, a, b):
        m = self.n('ShaderNodeMapRange')
        m.inputs['To Min'].default_value = a
        m.inputs['To Max'].default_value = b
        self.l(val, m.inputs['Value'])
        return m.outputs[0]


def shade(c, k):
    return (c[0] * k, c[1] * k, c[2] * k, 1.0)


def m_plaster(name, color='#f4e3c6', **_):
    N = Nodes(name)
    c = srgb(color)
    v = N.coords()
    big = N.noise(v, 1.3, 3.0, 0.5)
    N.l(N.ramp(big, [(0.25, shade(c, 0.97)), (0.75, c)]), N.bsdf.inputs['Base Color'])
    N.set(Roughness=0.92, Specular_IOR_Level=0.25)
    fine = N.noise(v, 55.0, 6.0, 0.65)
    N.bump(fine, 0.25, 0.0015)
    return N.mat


def m_wood(name, color='#dcc7a6', grain_axis='x', gloss=0.42, **_):
    """Oak: long stretched grain, darker pores, satin lacquer."""
    N = Nodes(name)
    c = srgb(color)
    st = {'x': (0.12, 1.0, 1.0), 'y': (1.0, 0.12, 1.0)}[grain_axis]
    v = N.coords(st)
    bands = N.noise(v, 9.0, 5.0, 0.6, 1.6)
    v2 = N.coords(tuple(s * (0.25 if s < 1 else 1) for s in st))
    pores = N.noise(v2, 160.0, 3.0, 0.7)
    col = N.ramp(bands, [(0.25, shade(c, 0.72)), (0.5, shade(c, 0.93)), (0.75, c)])
    mix = N.n('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY')
    mix.inputs['Factor'].default_value = 1.0
    N.l(col, mix.inputs['A'])
    N.l(N.ramp(pores, [(0.32, shade((1, 1, 1), 0.72)), (0.5, (1, 1, 1, 1))]), mix.inputs['B'])
    N.l(mix.outputs['Result'], N.bsdf.inputs['Base Color'])
    N.l(N.maprange(bands, gloss - 0.08, gloss + 0.12), N.bsdf.inputs['Roughness'])
    N.set(Coat_Weight=0.25, Coat_Roughness=0.25)
    N.bump(pores, 0.12, 0.0004)
    return N.mat


def m_ceramic(name, color='#e74c3c', **_):
    """Glazed stoneware: saturated body under a clear glossy coat, slightly uneven."""
    N = Nodes(name)
    c = srgb(color)
    v = N.coords()
    blot = N.noise(v, 22.0, 3.0, 0.5)
    N.l(N.ramp(blot, [(0.3, shade(c, 0.82)), (0.65, c)]), N.bsdf.inputs['Base Color'])
    N.set(Roughness=0.38, Coat_Weight=1.0, Coat_Roughness=0.06, Coat_IOR=1.5,
          Subsurface_Weight=0.0)
    N.bump(N.noise(v, 14.0, 2.0, 0.5), 0.05, 0.002)
    return N.mat


def m_aluminium(name, color='#d6d4cf', rough=0.34, **_):
    """Bead-blasted anodised aluminium."""
    N = Nodes(name)
    N.set(Base_Color=srgb(color), Metallic=1.0, Roughness=rough)
    v = N.coords()
    N.l(N.maprange(N.noise(v, 9.0, 2.0, 0.5), rough - 0.04, rough + 0.05), N.bsdf.inputs['Roughness'])
    N.bump(N.noise(v, 2600.0, 1.0, 0.5), 0.05, 0.00005)
    return N.mat


def m_plastic(name, color='#26272b', rough=0.46, **_):
    N = Nodes(name)
    N.set(Base_Color=srgb(color), Roughness=rough, Specular_IOR_Level=0.5)
    v = N.coords()
    N.l(N.maprange(N.noise(v, 70.0, 3.0, 0.6), rough - 0.14, rough + 0.1), N.bsdf.inputs['Roughness'])
    N.bump(N.noise(v, 1800.0, 1.0, 0.5), 0.04, 0.00004)
    return N.mat


def m_glass(name, color='#ffffff', rough=0.0, **_):
    N = Nodes(name)
    N.set(Base_Color=srgb(color), Roughness=rough, Transmission_Weight=1.0, IOR=1.5)
    return N.mat


def m_darkglass(name, color='#0c0d10', **_):
    N = Nodes(name)
    N.set(Base_Color=srgb(color), Roughness=0.08, Coat_Weight=1.0, Coat_Roughness=0.03)
    return N.mat


def m_paper(name, color='#fbf8f1', **_):
    N = Nodes(name)
    N.set(Base_Color=shade(srgb(color), 0.9), Roughness=0.85, Specular_IOR_Level=0.2,
          Sheen_Weight=0.15)
    v = N.coords()
    N.bump(N.noise(v, 700.0, 3.0, 0.6), 0.08, 0.0001)
    return N.mat


def m_pages(name, color='#fbf8f1', **_):
    """Page block: fine horizontal lines so the edge reads as stacked sheets."""
    N = Nodes(name)
    v = N.coords()
    w = N.n('ShaderNodeTexWave', wave_type='BANDS', bands_direction='Z')
    w.inputs['Scale'].default_value = 1400.0
    w.inputs['Distortion'].default_value = 0.4
    N.l(v, w.inputs['Vector'])
    c = shade(srgb(color), 0.88)
    N.l(N.ramp(w.outputs['Fac'], [(0.2, shade(c, 0.8)), (0.7, c)]), N.bsdf.inputs['Base Color'])
    N.set(Roughness=0.9)
    N.bump(w.outputs['Fac'], 0.3, 0.0002)
    return N.mat


def m_fabric(name, color='#2a9d8f', **_):
    """Book cloth: crossed fine weave, sheen at grazing angles."""
    N = Nodes(name)
    c = srgb(color)
    v = N.coords()
    wa = N.n('ShaderNodeTexWave', wave_type='BANDS', bands_direction='X')
    wb = N.n('ShaderNodeTexWave', wave_type='BANDS', bands_direction='Y')
    for w in (wa, wb):
        w.inputs['Scale'].default_value = 900.0
        w.inputs['Distortion'].default_value = 1.5
        w.inputs['Detail Scale'].default_value = 3.0
        N.l(v, w.inputs['Vector'])
    mx = N.n('ShaderNodeMath', operation='MULTIPLY')
    N.l(wa.outputs['Fac'], mx.inputs[0])
    N.l(wb.outputs['Fac'], mx.inputs[1])
    N.l(N.ramp(mx.outputs[0], [(0.0, shade(c, 0.78)), (0.6, c)]), N.bsdf.inputs['Base Color'])
    N.set(Roughness=0.8, Sheen_Weight=0.6, Sheen_Roughness=0.4, Specular_IOR_Level=0.3)
    N.bump(mx.outputs[0], 0.35, 0.00025)
    return N.mat


def m_leaf(name, color='#3f8f4a', **_):
    """Leaf: waxy top, per-leaf hue shift, light passes through when backlit."""
    N = Nodes(name)
    c = srgb(color)
    info = N.n('ShaderNodeObjectInfo')
    v = N.coords()
    veins = N.noise(v, 60.0, 3.0, 0.6)
    col = N.ramp(info.outputs['Random'], [(0.0, shade(c, 0.7)), (0.6, c),
                                          (1.0, (c[0] * 1.5, c[1] * 1.15, c[2] * 0.7, 1))])
    tc = N.n('ShaderNodeTexCoord')
    sep = N.n('ShaderNodeSeparateXYZ')
    N.l(tc.outputs['Object'], sep.inputs[0])
    ab = N.n('ShaderNodeMath', operation='ABSOLUTE')
    N.l(sep.outputs['Y'], ab.inputs[0])
    vein = N.ramp(ab.outputs[0], [(0.0, (1, 1, 1, 1)), (0.0016, (0, 0, 0, 1))])
    vm = N.n('ShaderNodeMix', data_type='RGBA', blend_type='MIX')
    N.l(vein, vm.inputs['Factor'])
    N.l(col, vm.inputs['A'])
    vm.inputs['B'].default_value = (c[0] * 1.9 + 0.05, c[1] * 1.5 + 0.05, c[2] * 1.2, 1)
    col = vm.outputs['Result']
    N.l(col, N.bsdf.inputs['Base Color'])
    N.set(Roughness=0.32, Coat_Weight=0.3, Coat_Roughness=0.15)
    bm_ = N.n('ShaderNodeMath', operation='ADD')
    N.l(veins, bm_.inputs[0])
    N.l(vein, bm_.inputs[1])
    N.bump(bm_.outputs[0], 0.2, 0.0008)
    tr = N.n('ShaderNodeBsdfTranslucent')
    hs = N.n('ShaderNodeHueSaturation')
    hs.inputs['Saturation'].default_value = 1.25
    hs.inputs['Value'].default_value = 1.6
    N.l(col, hs.inputs['Color'])
    N.l(hs.outputs['Color'], tr.inputs['Color'])
    mx = N.n('ShaderNodeMixShader')
    mx.inputs['Fac'].default_value = 0.35
    N.l(N.bsdf.outputs[0], mx.inputs[1])
    N.l(tr.outputs[0], mx.inputs[2])
    N.l(mx.outputs[0], N.out.inputs['Surface'])
    return N.mat


def m_soil(name, color='#3a2a20', **_):
    N = Nodes(name)
    v = N.coords()
    nz = N.noise(v, 260.0, 5.0, 0.8)
    c = srgb(color)
    N.l(N.ramp(nz, [(0.3, shade(c, 0.45)), (0.7, c)]), N.bsdf.inputs['Base Color'])
    N.set(Roughness=0.95)
    N.bump(nz, 1.0, 0.004)
    return N.mat


def m_liquid(name, color='#2a1509', **_):
    N = Nodes(name)
    N.set(Base_Color=srgb(color), Roughness=0.03, Coat_Weight=1.0, Coat_Roughness=0.0)
    return N.mat


def m_emit(name, color='#fbf8f1', strength=2.5, gloss=True, falloff=0.0, radius=0.17, coat_rough=0.08, **_):
    """Self-lit display surface with a faint glass reflection on top."""
    N = Nodes(name)
    c = srgb(color)
    N.set(Base_Color=(0.01, 0.01, 0.01, 1), Roughness=0.25, Emission_Color=c,
          Emission_Strength=strength, Specular_IOR_Level=0.5 if gloss else 0.0,
          Coat_Weight=0.6 if gloss else 0.0, Coat_Roughness=coat_rough)
    if falloff:        # LCD backlight: a touch dimmer towards the corners
        tc = N.n('ShaderNodeTexCoord')
        ln = N.n('ShaderNodeVectorMath', operation='LENGTH')
        N.l(tc.outputs['Object'], ln.inputs[0])
        mr = N.n('ShaderNodeMapRange')
        mr.inputs['From Min'].default_value = radius * 0.35
        mr.inputs['From Max'].default_value = radius
        mr.inputs['To Min'].default_value = strength
        mr.inputs['To Max'].default_value = strength * (1 - falloff)
        N.l(ln.outputs['Value'], mr.inputs['Value'])
        N.l(mr.outputs[0], N.bsdf.inputs['Emission Strength'])
    return N.mat


PRESETS = {
    'plaster': m_plaster, 'wood': m_wood, 'ceramic': m_ceramic, 'aluminium': m_aluminium,
    'plastic': m_plastic, 'glass': m_glass, 'darkglass': m_darkglass, 'paper': m_paper,
    'pages': m_pages, 'fabric': m_fabric, 'leaf': m_leaf, 'soil': m_soil, 'liquid': m_liquid,
    'emit': m_emit,
}
# Named presets. A shot can override or add under "materials": {"name": {"preset":..,"color":..}}.
NAMED = {
    'plaster_cream': {'preset': 'plaster', 'color': '#f4e3c6'},
    'plaster_white': {'preset': 'plaster', 'color': '#f8f1e4'},
    'oak': {'preset': 'wood', 'color': '#dcc7a6'},
    'oak_floor': {'preset': 'wood', 'color': '#c9a77c', 'gloss': 0.5},
    'ceramic_coral': {'preset': 'ceramic', 'color': '#e74c3c'},
    'ceramic_cream': {'preset': 'ceramic', 'color': '#f8f4ee'},
    'ceramic_teal': {'preset': 'ceramic', 'color': '#2a9d8f'},
    'aluminium': {'preset': 'aluminium', 'color': '#d6d4cf'},
    'aluminium_dark': {'preset': 'aluminium', 'color': '#55565a', 'rough': 0.4},
    'brass': {'preset': 'aluminium', 'color': '#c8a97e', 'rough': 0.28},
    'key_plastic': {'preset': 'plastic', 'color': '#2b2c30'},
    'plastic_cream': {'preset': 'plastic', 'color': '#f1ece3', 'rough': 0.35},
    'rubber': {'preset': 'plastic', 'color': '#1c1d21', 'rough': 0.8},
    'glass': {'preset': 'glass'},
    'bezel': {'preset': 'darkglass'},
    'paper': {'preset': 'paper'},
    'pages': {'preset': 'pages'},
    'fabric_teal': {'preset': 'fabric', 'color': '#2a9d8f'},
    'fabric_coral': {'preset': 'fabric', 'color': '#e74c3c'},
    'leaf': {'preset': 'leaf'},
    'soil': {'preset': 'soil'},
    'coffee': {'preset': 'liquid'},
}
_cache = {}


def material(spec):
    if spec is None:
        return None
    key = json.dumps(spec, sort_keys=True)
    if key in _cache:
        return _cache[key]
    d = dict(NAMED[spec]) if isinstance(spec, str) else dict(spec)
    if 'preset' not in d and 'base' in d:
        b = dict(NAMED[d.pop('base')])
        b.update(d)
        d = b
    name = spec if isinstance(spec, str) else d['preset'] + '_' + str(len(_cache))
    preset = d.pop('preset')
    _cache[key] = PRESETS[preset](name, **d)
    return _cache[key]


# ----------------------------------------------------------------- props
FONTS = {}


def font(path):
    if path and os.path.exists(path):
        if path not in FONTS:
            FONTS[path] = bpy.data.fonts.load(path)
        return FONTS[path]
    return None


def text_obj(name, body, size, mat, parent, loc, fnt=None, align='LEFT'):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = body
    cu.size = size
    cu.align_x = align
    cu.resolution_u = 6
    if fnt:
        cu.font = fnt
    cu.materials.append(mat)
    ob = bpy.data.objects.new(name, cu)
    ob.location = loc
    return link(ob, parent)


SCREENS = []     # live screens: updated every frame before rendering


class Screen:
    """A text editor drawn with real geometry on a display: lines, gutter, cursor, timed edits."""

    def __init__(self, parent, w, h, spec):
        self.spec = spec
        s = spec
        fnt = font(s.get('font', 'C:/Windows/Fonts/consolab.ttf')) or font('C:/Windows/Fonts/consola.ttf')
        glow = s.get('strength', 2.6)
        bg = material({'preset': 'emit', 'color': s.get('bg', '#fbf8f1'), 'strength': glow,
                       'falloff': s.get('falloff', 0.18), 'radius': math.hypot(w, h) / 2,
                       'coat_rough': s.get('glass_rough', 0.1)})
        bar = material({'preset': 'emit', 'color': s.get('bar', '#efe7d8'), 'strength': glow})
        ink = material({'preset': 'emit', 'color': s.get('ink', '#1d1b18'), 'strength': glow * 0.9, 'gloss': False})
        dim = material({'preset': 'emit', 'color': s.get('dim', '#a89f8f'), 'strength': glow * 0.9, 'gloss': False})
        self.hot = material({'preset': 'emit', 'color': s.get('accent', '#d11d00'), 'strength': glow * 0.9, 'gloss': False})
        chipm = material({'preset': 'emit', 'color': s.get('chip', '#fbe1da'), 'strength': glow})
        self.ink = ink
        # local frame: x right, y up, z out of the glass; origin at the screen centre
        root = empty('screen', (0, 0, 0), parent)
        self.root = root
        box('scr_bg', (w, h, 0.0001), (0, 0, 0), bg, root)
        barh = h * 0.115
        box('scr_bar', (w, barh, 0.0001), (0, h / 2 - barh / 2, 0.0001), bar, root)
        # measure the font's real monospace advance, then size the text so the longest line
        # (including any retyped version) fills 'fit' of the usable width
        probe = text_obj('scr_probe', 'M' * 20, 1.0, ink, root, (0, 0, 0), fnt)
        bpy.context.view_layer.update()
        adv1 = probe.dimensions.x / 20.0 or 0.6
        bpy.data.objects.remove(probe, do_unlink=True)
        x0 = -w / 2 + w * 0.13
        longest = max([len(b) for b in s.get('lines', [''])] + [len(e['to']) for e in s.get('edits', [])])
        size = s.get('size') or (w * s.get('fit', 0.74)) / (max(1, longest + 1) * adv1)
        self.size = size
        a = self.adv = size * adv1                 # all metrics hang off the measured advance
        self.mid = 0.58 * a                         # baseline to the optical middle of a line
        gut = -w / 2 + w * 0.04
        pitch = a * s.get('leading', 3.0)
        nl = max(1, len(s.get('lines', [])))
        top = (h / 2 - barh) - ((h - barh) - (nl - 1) * pitch) / 2 - self.mid
        # title tab: three dots and the file name
        for i, c in enumerate(s.get('dots', ['#e74c3c', '#c8a97e', '#2a9d8f'])):
            dm = material({'preset': 'emit', 'color': c, 'strength': glow, 'gloss': False})
            d = lathe('dot', [(0, 0.0003), (w * 0.011, 0.0003)], dm, root, steps=20, subsurf=0)
            d.location = (-w / 2 + w * 0.05 + i * w * 0.035, h / 2 - barh / 2, 0)
        text_obj('scr_title', s.get('title', ''), size * 0.5, dim, root,
                 (0, h / 2 - barh / 2 - self.mid * 0.5, 0.0004), fnt, 'CENTER')
        self.lines = []
        for i, body in enumerate(s.get('lines', [])):
            y = top - i * pitch
            text_obj('scr_no%d' % i, str(i + 1), size * 0.5, dim, root, (gut, y + self.mid * 0.4, 0.0004), fnt)
            t = text_obj('scr_line%d' % i, body, size, ink, root, (x0, y, 0.0004), fnt)
            self.lines.append({'ob': t, 'body': body, 'y': y})
        self.cursor = box('scr_cursor', (a * 0.17, a * 2.1, 0.0001), (0, 0, 0.0005), ink, root)
        self.chip = box('scr_chip', (w * 0.92, pitch * 0.86, 0.0001), (0, 0, 0.0002), chipm, root)
        self.chip.hide_render = True
        self.x0 = x0
        self.cur_line = s.get('cursor_line', len(self.lines) - 1)

    def update(self, t):
        cur = self.cur_line
        typing = False
        for ln in self.lines:
            ln['now'] = ln['body']
        self.chip.hide_render = True
        for e in self.spec.get('edits', []):
            ln = self.lines[e['line']]
            if t < e['t']:
                continue
            old, new = ln['now'], e['to']
            p = 0
            while p < min(len(old), len(new)) and old[p] == new[p]:
                p += 1
            nd, na = len(old) - p, len(new) - p
            dur = e.get('dur', 0.36)
            u = min(1.0, (t - e['t']) / dur)
            step = int(round(u * (nd + na)))
            ln['now'] = old[:len(old) - step] if step <= nd else new[:p + (step - nd)]
            cur = e['line']
            typing = u < 1.0
            if e.get('mark', True):
                ln['ob'].data.materials[0] = self.hot
                self.chip.hide_render = False
                self.chip.location.y = ln['y'] + self.mid
        for ln in self.lines:
            if ln['ob'].data.body != ln['now']:
                ln['ob'].data.body = ln['now']
        ln = self.lines[cur]
        self.cursor.location.x = self.x0 + (len(ln['now']) + 0.3) * self.adv
        self.cursor.location.y = ln['y'] + self.mid
        blink = typing or (t % 1.0) < 0.55
        self.cursor.hide_render = not blink


def p_laptop(name, spec):
    """Open aluminium laptop, 31 x 21.5 cm. Local frame: user at -Y, deck top at z = 0.014."""
    root = empty(name)
    W, D, T = spec.get('w', 0.31), spec.get('d', 0.215), 0.014
    alu = material(spec.get('material', 'aluminium'))
    keym = material(spec.get('keys', 'key_plastic'))
    deck = box(name + '.deck', (W, D, T), (0, 0, T / 2), alu, root, bev=0.0035, segs=5)
    # keyboard well
    kw, kd = 0.279, 0.112
    ky0 = 0.036
    box(name + '.well', (kw + 0.004, kd + 0.004, 0.0006), (0, ky0, T + 0.0001), material('aluminium_dark'), root)
    bm = bmesh.new()
    rows = [[1.0357] * 14, [1] * 13 + [1.5], [1.5] + [1] * 12 + [1], [1.75] + [1] * 11 + [1.75],
            [2.25] + [1] * 10 + [2.25], [1, 1, 1, 1.25, 5, 1.25, 1, 1, 1, 1]]
    pitch = kw / 14.5
    gap = 0.0026
    y = ky0 + kd / 2
    for ri, row in enumerate(rows):
        rh = pitch * (0.55 if ri == 0 else 1.0)
        x = -kw / 2
        for wu in row:
            kwid = wu * pitch
            add_box(bm, (kwid - gap, rh - gap, 0.0016), (x + kwid / 2, y - rh / 2, T + 0.0012))
            x += kwid
        y -= rh
    keys = mesh_obj(name + '.keys', bm, keym, root)
    bevel(keys, 0.0007, 2)
    if spec.get('legends', True):
        lm = material({'preset': 'plastic', 'color': '#c9c7c2', 'rough': 0.5})
        lf = font(spec.get('legend_font', 'C:/Windows/Fonts/arialbd.ttf'))
        chars = [None, list('`1234567890-=') + [None], [None] + list('QWERTYUIOP[]') + [None],
                 [None] + list('ASDFGHJKL;') + ["'", None], [None] + list('ZXCVBNM,./') + [None], [None] * 10]
        y = ky0 + kd / 2
        for ri, row in enumerate(rows):
            rh = pitch * (0.55 if ri == 0 else 1.0)
            x = -kw / 2
            for ci, wu in enumerate(row):
                ch = chars[ri][ci] if chars[ri] else None
                if ch:
                    text_obj(name + '.lg', ch, 0.0058, lm, root, (x + wu * pitch / 2, y - rh / 2 - 0.002, T + 0.00205), lf, 'CENTER')
                x += wu * pitch
            y -= rh
    # trackpad: a hair below the deck with a fine groove
    box(name + '.pad', (0.125, 0.076, 0.0006), (0, -0.064, T + 0.00005), material({'preset': 'aluminium', 'color': '#cfcdc8', 'rough': 0.24}), root, bev=0.0002, segs=1)
    box(name + '.padgap', (0.1262, 0.0772, 0.0004), (0, -0.064, T + 0.00002), material('aluminium_dark'), root)
    # rubber feet
    for sx in (-1, 1):
        for sy in (-1, 1):
            f = lathe(name + '.foot', [(0, 0), (0.005, 0), (0.006, 0.001), (0.006, 0.002)], material('rubber'), root, steps=16, subsurf=0)
            f.location = (sx * (W / 2 - 0.03), sy * (D / 2 - 0.02), -0.0018)
    # hinge barrel
    hy, hz = D / 2 - 0.004, T + 0.002
    hb = lathe(name + '.hinge', [(0, -0.12), (0.0052, -0.12), (0.0055, -0.118), (0.0055, 0.118), (0.0052, 0.12), (0, 0.12)], material('aluminium_dark'), root, steps=24, subsurf=0)
    hb.rotation_euler = (0, math.radians(90), 0)
    hb.location = (0, hy, hz)
    # lid, modelled lying open flat behind the deck (screen up), then raised about the hinge
    lid = empty(name + '.lid', (0, hy, hz), root)
    ang = spec.get('open', 108.0)
    lid.rotation_euler = (math.radians(180 - ang), 0, 0)
    LH, LT = 0.212, 0.0052
    box(name + '.lidshell', (W, LH, LT), (0, LH / 2 + 0.002, -LT / 2 + 0.003), alu, lid, bev=0.0022, segs=4)
    box(name + '.bezel', (W - 0.004, LH - 0.004, 0.0004), (0, LH / 2 + 0.002, 0.003), material('bezel'), lid, bev=0.0001, segs=1)
    sw, sh = W - 0.018, LH - 0.026
    scr = empty(name + '.screen', (0, LH / 2 + 0.006, 0.0034), lid)
    cam = lathe(name + '.cam', [(0, 0.0001), (0.0014, 0.0001)], material('rubber'), lid, steps=12, subsurf=0)
    cam.location = (0, LH - 0.0035, 0.0032)
    if 'screen' in spec:
        sc = Screen(scr, sw, sh, spec['screen'])
        SCREENS.append(sc)
        gl = spec['screen'].get('glow', 0.0)      # watts: the screen as a soft key on the keyboard
        if gl:
            li = bpy.data.lights.new(name + '.glow', 'AREA')
            li.shape = 'RECTANGLE'
            li.size, li.size_y = sw * 0.9, sh * 0.9
            li.energy = gl
            li.color = srgb(spec['screen'].get('bg', '#fbf8f1'))[:3]
            lo = link(bpy.data.objects.new(li.name, li), scr)
            lo.location = (0, 0, 0.003)
            lo.rotation_euler = (math.pi, 0, 0)
    else:
        box(name + '.scr', (sw, sh, 0.0002), (0, 0, 0), material('bezel'), scr)
    return root


def p_mug(name, spec):
    """Stoneware mug, 8.2 cm across, 9.5 cm tall, 4 mm wall, rolled lip, pulled handle."""
    root = empty(name)
    mat = material(spec.get('material', 'ceramic_coral'))
    R, H = spec.get('r', 0.041), spec.get('h', 0.095)
    prof = [(0, 0.002), (R - 0.012, 0.002), (R - 0.008, 0.0), (R - 0.004, 0.0), (R - 0.0012, 0.0025), (R, 0.008),
            (R, H * 0.5), (R, H - 0.008), (R - 0.0003, H - 0.003), (R - 0.0014, H), (R - 0.0028, H - 0.0016),
            (R - 0.004, H - 0.008), (R - 0.004, 0.016), (R - 0.008, 0.008), (R - 0.016, 0.0065), (0, 0.0065)]
    lathe(name + '.body', prof, mat, root, steps=72)
    h = tube(name + '.handle', [(R - 0.003, 0, H * 0.80), (R + 0.022, 0, H * 0.80), (R + 0.032, 0, H * 0.56),
                                (R + 0.024, 0, H * 0.30), (R - 0.003, 0, H * 0.22)], 0.0058, mat, root)
    h.scale = (1, 1.5, 1)
    if spec.get('fill', True):
        d = lathe(name + '.coffee', [(0, 0), (R - 0.0042, 0)], material(spec.get('liquid', 'coffee')), root, steps=40, subsurf=0)
        d.location.z = H - 0.016
    return root


def p_plant(name, spec):
    """Small pilea in a glazed pot: round cupped leaves on thin arcing stems."""
    root = empty(name)
    rnd = random.Random(spec.get('seed', 7))
    pot = material(spec.get('material', 'ceramic_cream'))
    R, H = spec.get('r', 0.055), spec.get('h', 0.095)
    prof = [(0, 0), (R * 0.72, 0), (R * 0.78, 0.003), (R * 0.82, 0.01), (R, H - 0.01), (R + 0.002, H - 0.003),
            (R + 0.001, H), (R - 0.003, H), (R - 0.005, H - 0.006), (R - 0.006, H - 0.02), (0, H - 0.02)]
    lathe(name + '.pot', prof, pot, root, steps=40)
    soil = lathe(name + '.soil', [(0, 0), (R - 0.006, 0)], material('soil'), root, steps=32, subsurf=0)
    soil.location.z = H - 0.014
    leafm = material(spec.get('leaf', 'leaf'))
    stemm = material({'preset': 'leaf', 'color': '#6b8f3a'})
    n = spec.get('leaves', 17)
    spread = spec.get('spread', 1.0)
    for i in range(n):
        az = 2 * math.pi * (i / n) * 2.4 + rnd.uniform(-0.3, 0.3)
        k = (i + 1) / n
        reach = (0.03 + 0.10 * k + rnd.uniform(-0.01, 0.012)) * spread
        rise = (0.18 - 0.09 * k + rnd.uniform(-0.015, 0.02)) * spread * spec.get('height', 1.0)
        base = Vector((0.012 * math.cos(az) * rnd.random(), 0.012 * math.sin(az) * rnd.random(), H - 0.016))
        tip = base + Vector((reach * math.cos(az), reach * math.sin(az), rise))
        mid = base + Vector((reach * 0.28 * math.cos(az), reach * 0.28 * math.sin(az), rise * 0.72))
        tube(name + '.stem', [base, mid, tip], 0.0011, stemm, root, res=3)
        lr = rnd.uniform(0.02, 0.034) * (0.75 + 0.35 * k) * spread
        bm = bmesh.new()
        rings = [[bm.verts.new((0, 0, 0))]]
        segs = 20
        for fr in (0.45, 0.8, 1.0):
            ring = []
            for s in range(segs):
                a = 2 * math.pi * s / segs
                rr = lr * fr * (1 + 0.05 * math.sin(3 * a + i))
                ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), 0.22 * (rr ** 2) / lr - 0.003 * fr * math.cos(2 * a) + 0.10 * abs(rr * math.sin(a)))))
            rings.append(ring)
        for s in range(segs):
            j = (s + 1) % segs
            bm.faces.new((rings[0][0], rings[1][s], rings[1][j]))
            for a_, b_ in ((1, 2), (2, 3)):
                bm.faces.new((rings[a_][s], rings[b_][s], rings[b_][j], rings[a_][j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        leaf = mesh_obj(name + '.leaf', bm, leafm, root)
        so = leaf.modifiers.new('solid', 'SOLIDIFY')
        so.thickness = 0.0013
        sb = leaf.modifiers.new('sub', 'SUBSURF')
        sb.levels = sb.render_levels = 1
        # petiole joins off centre; blade tilts up and outwards
        tilt = rnd.uniform(0.35, 1.0) * (0.5 + k)
        leaf.rotation_euler = (rnd.uniform(-0.45, 0.45), tilt, az + rnd.uniform(-0.6, 0.6))
        off = Euler(leaf.rotation_euler).to_matrix() @ Vector((lr * 0.35, 0, 0))
        leaf.location = tip + off
    return root


def p_notebook(name, spec):
    """A5 hardback notebook: cloth boards, page block, elastic closure, ribbon."""
    root = empty(name)
    W, L, T = spec.get('w', 0.148), spec.get('l', 0.21), spec.get('t', 0.014)
    cov = material(spec.get('material', 'fabric_teal'))
    box(name + '.back', (W, L, 0.002), (0, 0, 0.001), cov, root, bev=0.0008, segs=2)
    box(name + '.pages', (W - 0.005, L - 0.006, T - 0.004), (0.0012, 0, T / 2), material('pages'), root, bev=0.0003, segs=1)
    box(name + '.front', (W, L, 0.002), (0, 0, T - 0.001), cov, root, bev=0.0008, segs=2)
    box(name + '.spine', (0.002, L, T), (-W / 2 + 0.001, 0, T / 2), cov, root, bev=0.0009, segs=3)
    band = material(spec.get('band', 'rubber'))
    box(name + '.band', (0.007, L + 0.0012, T + 0.0012), (W / 2 - 0.022, 0, T / 2), band, root, bev=0.0004, segs=1)
    box(name + '.ribbon', (0.005, 0.03, 0.0004), (0.01, -L / 2 - 0.012, 0.0022), material(spec.get('ribbon', 'fabric_coral')), root)
    return root


def p_pen(name, spec):
    """Metal pen lying on its side along local X, 13.8 cm."""
    root = empty(name)
    body = material(spec.get('material', 'plastic_cream'))
    metal = material(spec.get('metal', 'brass'))
    r = 0.0046
    holder = empty(name + '.axis', (0, 0, r), root)
    holder.rotation_euler = (0, math.radians(90), 0)
    lathe(name + '.body', [(0, -0.062), (r * 0.9, -0.062), (r, -0.060), (r, 0.04), (r * 0.97, 0.041)], body, holder, steps=24, subsurf=1)
    lathe(name + '.grip', [(r * 0.97, 0.041), (r * 0.95, 0.058), (0.0022, 0.07), (0.0006, 0.076), (0, 0.076)], metal, holder, steps=24, subsurf=1)
    lathe(name + '.cap', [(0, -0.066), (r * 0.8, -0.066), (r * 1.02, -0.064), (r * 1.02, -0.058), (r, -0.058)], metal, holder, steps=24, subsurf=1)
    box(name + '.clip', (0.04, 0.0022, 0.0009), (-0.04, 0, 2 * r + 0.0009), metal, root, bev=0.0003, segs=2)
    return root


def p_desk(name, spec):
    """Oak desk: bevelled top with apron and square legs. Origin under the top centre, on the floor."""
    root = empty(name)
    W, D, H, T = spec.get('w', 1.4), spec.get('d', 0.75), spec.get('h', 0.74), spec.get('t', 0.032)
    wood = material(spec.get('material', 'oak'))
    box(name + '.top', (W, D, T), (0, 0, H - T / 2), wood, root, bev=0.004, segs=4)
    box(name + '.apron_f', (W - 0.12, 0.02, 0.07), (0, -D / 2 + 0.06, H - T - 0.035), wood, root, bev=0.002)
    box(name + '.apron_b', (W - 0.12, 0.02, 0.07), (0, D / 2 - 0.06, H - T - 0.035), wood, root, bev=0.002)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(name + '.leg', (0.05, 0.05, H - T), (sx * (W / 2 - 0.07), sy * (D / 2 - 0.07), (H - T) / 2), wood, root, bev=0.004)
    return root


def p_box(name, spec):
    root = empty(name)
    box(name + '.b', spec.get('size', (0.1, 0.1, 0.1)), (0, 0, spec.get('size', (0, 0, 0.1))[2] / 2),
        material(spec.get('material', 'plaster_white')), root, bev=spec.get('bevel', 0.002))
    return root


def p_coaster(name, spec):
    root = empty(name)
    lathe(name + '.c', [(0, 0), (0.046, 0), (0.048, 0.0015), (0.048, 0.0045), (0.046, 0.006), (0, 0.006)],
          material(spec.get('material', 'oak')), root, steps=40, subsurf=1)
    return root


PROPS = {'laptop': p_laptop, 'mug': p_mug, 'plant': p_plant, 'notebook': p_notebook, 'pen': p_pen,
         'desk': p_desk, 'box': p_box, 'coaster': p_coaster}


# ----------------------------------------------------------------- architecture
def b_floor(spec):
    s = spec.get('size', (8, 8))
    c = spec.get('at', (0, 0, 0))
    return box('floor', (s[0], s[1], 0.05), (c[0], c[1], c[2] - 0.025), material(spec.get('material', 'oak_floor')))


def b_ceiling(spec):
    s = spec.get('size', (8, 8))
    c = spec.get('at', (0, 0, 3.0))
    return box('ceiling', (s[0], s[1], 0.05), (c[0], c[1], c[2] + 0.025), material(spec.get('material', 'plaster_white')))


def b_wall(spec):
    """Wall from floor point 'from' to 'to'. Optional windows: openings (no glass, so the sun
    stays clean) with frame, mullions and optional blinds: the gobo for the key light."""
    a, b = Vector((*spec['from'], 0)), Vector((*spec['to'], 0))
    L = (b - a).length
    H, T = spec.get('height', 3.0), spec.get('thickness', 0.14)
    root = empty(spec.get('name', 'wall'), a)
    root.rotation_euler = (0, 0, math.atan2(b.y - a.y, b.x - a.x))
    mat = material(spec.get('material', 'plaster_cream'))
    frame = material(spec.get('frame', 'plaster_white'))
    wins = sorted(spec.get('windows', []), key=lambda w: w['span'][0])
    x = 0.0
    for wi, w in enumerate(wins):
        x0, x1 = w['span']
        sill, head = w.get('sill', 0.9), w.get('head', 2.4)
        if x0 > x:
            box('wall.pier', (x0 - x, T, H), ((x + x0) / 2, 0, H / 2), mat, root)
        box('wall.below', (x1 - x0, T, sill), ((x0 + x1) / 2, 0, sill / 2), mat, root)
        box('wall.above', (x1 - x0, T, H - head), ((x0 + x1) / 2, 0, (H + head) / 2), mat, root)
        bar = w.get('bar', 0.05)
        bd = w.get('bar_depth', 0.06)
        cx, cz = (x0 + x1) / 2, (sill + head) / 2
        for xx in (x0 + bar / 2, x1 - bar / 2):
            box('win.jamb', (bar, bd, head - sill), (xx, 0, cz), frame, root, bev=0.004)
        for zz in (sill + bar / 2, head - bar / 2):
            box('win.rail', (x1 - x0, bd, bar), (cx, 0, zz), frame, root, bev=0.004)
        box('win.sill', (x1 - x0 + 0.06, T + 0.08, 0.03), (cx, 0, sill - 0.015), frame, root, bev=0.004)
        nv = w.get('mullions_v', 2)
        for i in range(nv):
            xx = x0 + (x1 - x0) * (i + 1) / (nv + 1)
            box('win.mullion', (bar * 0.8, bd, head - sill), (xx, 0, cz), frame, root, bev=0.003)
        for zz in w.get('mullions_h', []):
            box('win.transom', (x1 - x0, bd, bar * 0.8), (cx, 0, zz), frame, root, bev=0.003)
        bl = w.get('blinds')
        if bl:
            pitch, sw_ = bl.get('pitch', 0.05), bl.get('slat', 0.045)
            tilt = math.radians(bl.get('tilt', 25))
            z0 = sill + (head - sill) * (1 - bl.get('drop', 1.0))
            bm = bmesh.new()
            z = head - 0.03
            while z > z0:
                add_box(bm, (x1 - x0 - 0.02, sw_, 0.002), (cx, bl.get('offset', 0.0), z), (tilt, 0, 0))
                z -= pitch
            mesh_obj('win.blinds', bm, material(bl.get('material', 'plastic_cream')), root, shade=False)
        x = x1
    if x < L:
        box('wall.pier', (L - x, T, H), ((x + L) / 2, 0, H / 2), mat, root)
    return root


def b_haze(spec):
    """Air: a box of thin Principled Volume so low sun through a window shows as soft shafts."""
    lo, hi = Vector(spec.get('min', (-1, -4, 0))), Vector(spec.get('max', (5, 2.2, 3.1)))
    mat = bpy.data.materials.new('haze')
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        if n.type != 'OUTPUT_MATERIAL':
            nt.nodes.remove(n)
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    vol = nt.nodes.new('ShaderNodeVolumePrincipled')
    vol.inputs['Color'].default_value = srgb(spec.get('color', '#fff1dc'))
    vol.inputs['Density'].default_value = spec.get('density', 0.05)
    vol.inputs['Anisotropy'].default_value = spec.get('anisotropy', 0.75)
    nt.links.new(vol.outputs[0], out.inputs['Volume'])
    ob = box('haze', tuple(hi - lo), tuple((hi + lo) / 2), mat)
    ob.visible_shadow = False
    return ob


# ----------------------------------------------------------------- lights, camera, world
ANIM = []   # callables(t) that set values; keyed on every frame so motion blur is real


def sun_dir(az, el):
    """Direction the light travels. az: degrees from +X towards +Y of the travel direction; el: sun height."""
    a, e = math.radians(az), math.radians(el)
    return Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), -math.sin(e)))


def b_sun(spec):
    li = bpy.data.lights.new(spec.get('name', 'sun'), 'SUN')
    ob = link(bpy.data.objects.new(li.name, li))
    ob.rotation_mode = 'QUATERNION'
    keys = spec.get('keys') or [dict(spec, t=0)]
    li.angle = math.radians(spec.get('angle', 1.5))
    state = {'q': None}

    def apply(t, f):
        d = sun_dir(evalkeys(keys, t, 'az', 40), evalkeys(keys, t, 'el', 25))
        q = d.to_track_quat('-Z', 'Y')
        if state['q'] is not None and q.dot(state['q']) < 0:
            q.negate()
        state['q'] = q.copy()
        ob.rotation_quaternion = q
        ob.keyframe_insert('rotation_quaternion', frame=f)
        li.energy = evalkeys(keys, t, 'strength', 4.0)
        li.color = lerp_color(keys, t) if any('color' in k for k in keys) else (1.0, 0.9, 0.75)
        li.angle = math.radians(evalkeys(keys, t, 'angle', spec.get('angle', 1.5)))
        for p in ('energy', 'color', 'angle'):
            li.keyframe_insert(p, frame=f)
    ANIM.append(apply)
    return ob


def lerp_color(keys, t):
    """Interpolate hex colours in linear light."""
    ks = [dict(k, _c=list(srgb(k['color'])[:3])) for k in keys if 'color' in k]
    return evalkeys(ks, t, '_c')


def b_area(spec):
    li = bpy.data.lights.new(spec.get('name', 'area'), 'AREA')
    li.shape = 'RECTANGLE'
    li.size, li.size_y = spec.get('size', (1, 1))
    li.spread = math.radians(spec.get('spread', 180))
    ob = link(bpy.data.objects.new(li.name, li))
    ob.location = spec['at']
    d = Vector(spec.get('target', (0, 0, 0))) - Vector(spec['at'])
    ob.rotation_euler = d.to_track_quat('-Z', 'Z').to_euler()
    keys = spec.get('keys') or [dict(spec, t=0)]
    li.use_shadow = spec.get('shadow', True)

    def apply(t, f):
        li.energy = evalkeys(keys, t, 'strength', 100.0)
        li.color = lerp_color(keys, t) if any('color' in k for k in keys) else (1, 1, 1)
        li.keyframe_insert('energy', frame=f)
        li.keyframe_insert('color', frame=f)
    ANIM.append(apply)
    return ob


def b_world(spec):
    w = bpy.data.worlds.new('world')
    w.use_nodes = True
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
    keys = spec.get('keys') or [dict(spec, t=0)]
    if spec.get('hdr'):
        path = spec['hdr'] if os.path.isabs(spec['hdr']) else os.path.join(SHOT_DIR, spec['hdr'])
        env = nt.nodes.new('ShaderNodeTexEnvironment')
        env.image = bpy.data.images.load(path)
        mp = nt.nodes.new('ShaderNodeMapping')
        tc = nt.nodes.new('ShaderNodeTexCoord')
        mp.inputs['Rotation'].default_value = (0, 0, math.radians(spec.get('rot', 0)))
        nt.links.new(tc.outputs['Generated'], mp.inputs['Vector'])
        nt.links.new(mp.outputs['Vector'], env.inputs['Vector'])
        nt.links.new(env.outputs['Color'], bg.inputs['Color'])
    elif spec.get('sky'):
        sk = nt.nodes.new('ShaderNodeTexSky')
        try:
            sk.sky_type = spec['sky'].get('type', 'HOSEK_WILKIE')
            sk.turbidity = spec['sky'].get('turbidity', 3.0)
            sk.sun_direction = -sun_dir(spec['sky'].get('az', 40), spec['sky'].get('el', 25))
        except Exception as e:
            log('sky fallback', e)
        nt.links.new(sk.outputs['Color'], bg.inputs['Color'])
    bpy.context.scene.world = w

    def apply(t, f):
        if not (spec.get('hdr') or spec.get('sky')):
            bg.inputs['Color'].default_value = (*lerp_color(keys, t), 1) if any('color' in k for k in keys) else (1, 1, 1, 1)
            bg.inputs['Color'].keyframe_insert('default_value', frame=f)
        bg.inputs['Strength'].default_value = evalkeys(keys, t, 'strength', 0.5)
        bg.inputs['Strength'].keyframe_insert('default_value', frame=f)
    ANIM.append(apply)


def b_camera(spec, named):
    cam = bpy.data.cameras.new('camera')
    ob = link(bpy.data.objects.new('camera', cam))
    bpy.context.scene.camera = ob
    cam.sensor_fit = 'AUTO'
    cam.sensor_width = spec.get('sensor', 36.0)
    cam.clip_start, cam.clip_end = 0.02, 100
    cam.dof.use_dof = spec.get('dof', True)
    cam.dof.aperture_blades = spec.get('blades', 0)
    aim = empty('camera.aim')
    foc = empty('camera.focus')
    tr = ob.constraints.new('TRACK_TO')
    tr.target = aim
    tr.track_axis, tr.up_axis = 'TRACK_NEGATIVE_Z', 'UP_Y'
    cam.dof.focus_object = foc
    keys = spec['keys']
    fk = spec.get('focus')

    def focus_at(t):
        if isinstance(fk, str):
            return list(named[fk].matrix_world.translation)
        if isinstance(fk, list) and fk and isinstance(fk[0], dict):
            return evalkeys(fk, t, 'at')
        return fk or evalkeys(keys, t, 'look')

    sh = spec.get('shake', 0.0)       # metres of slow handheld drift

    def apply(t, f):
        p = Vector(evalkeys(keys, t, 'at'))
        if sh:
            p += Vector((math.sin(t * 2.3 + 0.4) + 0.5 * math.sin(t * 5.1 + 1.7),
                         0.4 * math.sin(t * 1.7 + 2.0),
                         math.sin(t * 2.9 + 4.1) + 0.5 * math.sin(t * 6.3 + 0.2))) * sh
        ob.location = p
        aim.location = evalkeys(keys, t, 'look')
        foc.location = focus_at(t)
        cam.lens = evalkeys(keys, t, 'lens', spec.get('lens', 50.0))
        cam.dof.aperture_fstop = evalkeys(keys, t, 'fstop', spec.get('fstop', 2.8))
        for o in (ob, aim, foc):
            o.keyframe_insert('location', frame=f)
        cam.keyframe_insert('lens', frame=f)
        cam.dof.keyframe_insert('aperture_fstop', frame=f)
    ANIM.append(apply)
    return ob


# ----------------------------------------------------------------- scene + render
def setup_render(shot, args):
    sc = bpy.context.scene
    r = sc.render
    r.engine = 'CYCLES'
    cy = sc.cycles
    cy.device = 'CPU'
    rs = shot.get('render', {})
    W, H = shot.get('width', 1080), shot.get('height', 1920)
    if args.get('res'):
        w, h = (int(v) for v in args['res'].lower().split('x'))
    else:
        s = float(args.get('scale', 1.0))
        w, h = int(round(W * s / 2)) * 2, int(round(H * s / 2)) * 2
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
    r.fps = shot.get('fps', 30)
    cy.samples = int(args.get('samples', rs.get('samples', 64)))
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = rs.get('noise', 0.02)
    cy.adaptive_min_samples = min(16, cy.samples)
    cy.use_denoising = True
    for den in ('OPENIMAGEDENOISE',):
        try:
            cy.denoiser = den
        except Exception as e:
            log('denoiser', e)
    try:
        cy.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
        cy.denoising_prefilter = rs.get('prefilter', 'ACCURATE')
    except Exception as e:
        log('denoise passes', e)
    cy.max_bounces = rs.get('bounces', 6)
    cy.diffuse_bounces = rs.get('diffuse_bounces', 3)
    cy.glossy_bounces = 3
    cy.transmission_bounces = 4
    cy.transparent_max_bounces = 4
    cy.volume_bounces = rs.get('volume_bounces', 0)
    cy.caustics_reflective = cy.caustics_refractive = False
    cy.sample_clamp_indirect = rs.get('clamp_indirect', 4.0)
    cy.blur_glossy = 1.0
    r.use_motion_blur = rs.get('motion_blur', True)
    r.motion_blur_shutter = rs.get('shutter', 0.5)
    r.use_persistent_data = True
    r.threads_mode = 'AUTO'
    if args.get('threads'):
        r.threads_mode = 'FIXED'
        r.threads = int(args['threads'])
    r.film_transparent = False
    im = r.image_settings
    try:
        im.media_type = 'IMAGE'
    except Exception:
        pass
    im.file_format = 'PNG'
    im.color_mode = 'RGB'
    im.color_depth = '16'
    im.compression = 15
    vs = sc.view_settings
    for vt in (rs.get('view', 'AgX'), 'AgX', 'Filmic', 'Standard'):
        try:
            vs.view_transform = vt
            break
        except Exception:
            continue
    for look in (rs.get('look', 'AgX - Medium High Contrast'), 'Medium High Contrast', 'None'):
        try:
            vs.look = look
            break
        except Exception:
            continue
    vs.exposure = rs.get('exposure', 0.0)
    vs.gamma = rs.get('gamma', 1.0)
    log('render %dx%d samples=%d view=%s look=%s denoiser=%s' % (w, h, cy.samples, vs.view_transform, vs.look, cy.denoiser))
    return w, h


def build(shot):
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    NAMED.update(shot.get('materials', {}))
    named = {}
    cam_spec = None
    for i, it in enumerate(shot['scene']):
        t = it['type']
        if t == 'prop':
            name = it.get('name', '%s%d' % (it['kind'], i))
            ob = PROPS[it['kind']](name, it)
            place(ob, it)
            named[name] = ob
        elif t == 'wall':
            b_wall(it)
        elif t == 'floor':
            b_floor(it)
        elif t == 'ceiling':
            b_ceiling(it)
        elif t == 'sun':
            b_sun(it)
        elif t == 'area':
            b_area(it)
        elif t == 'world':
            b_world(it)
        elif t == 'haze':
            b_haze(it)
        elif t == 'camera':
            cam_spec = it
        else:
            raise SystemExit('unknown scene item type: ' + t)
    bpy.context.view_layer.update()
    for o in bpy.data.objects:
        named.setdefault(o.name, o)
    b_camera(cam_spec, named)
    return named


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if not argv:
        raise SystemExit(__doc__)
    args = {'shot': argv[0]}
    i = 1
    while i < len(argv):
        k = argv[i].lstrip('-')
        if k in ('force',):
            args[k] = True
            i += 1
        else:
            args[k] = argv[i + 1]
            i += 2
    return args


def main():
    global SHOT_DIR
    args = parse_args()
    shot_path = os.path.abspath(args['shot'])
    SHOT_DIR = os.path.dirname(shot_path)
    with open(shot_path, encoding='utf-8') as fh:
        shot = json.load(fh)
    out = os.path.abspath(args.get('out', os.path.join(SHOT_DIR, 'frames')))
    os.makedirs(out, exist_ok=True)
    fps = shot.get('fps', 30)
    nframes = int(round(shot.get('duration', 6.0) * fps))
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, nframes - 1
    setup_render(shot, args)
    t0 = time.time()
    build(shot)
    for f in range(-1, nframes + 1):          # one frame either side for motion blur
        for fn in ANIM:
            fn(f / fps, f)
    log('built %d objects in %.1fs' % (len(bpy.data.objects), time.time() - t0))

    if 'still' in args:
        frames = [int(v) for v in str(args['still']).split(',')]
        still = True
    else:
        a, b = (str(args.get('frames', '0-%d' % (nframes - 1))).split('-') + [None])[:2]
        frames = list(range(int(a), int(b if b is not None else a) + 1))
        still = False
    done = 0
    for f in frames:
        final = os.path.join(out, ('still_%04d.png' if still else 'f_%05d.png') % f)
        if os.path.exists(final) and not still and not args.get('force'):
            continue
        t1 = time.time()
        for s in SCREENS:
            s.update(f / fps)
        sc.frame_set(f)
        sc.cycles.seed = f
        tmp = os.path.join(out, '_tmp_%05d.png' % f)
        sc.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        os.replace(tmp, final)
        done += 1
        log('frame %d done in %.1fs (%d/%d) -> %s' % (f, time.time() - t1, done, len(frames), final))
    log('finished %d frames in %.1fs' % (done, time.time() - t0))


if __name__ == '__main__':
    # Blender exits 0 even when a script throws, so turn any failure into a real exit code.
    try:
        main()
    except SystemExit as e:
        if e.code not in (None, 0):
            print('[mf] ERROR', e.code, flush=True)
            os._exit(e.code if isinstance(e.code, int) else 1)
    except BaseException:
        import traceback
        traceback.print_exc()
        print('[mf] ERROR render failed', flush=True)
        sys.stdout.flush()
        sys.stderr.flush()
        os._exit(1)
