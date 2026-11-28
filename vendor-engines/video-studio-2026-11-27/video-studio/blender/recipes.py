# Headless recipe runner. Called by make.mjs:  blender -b --factory-startup --python recipes.py -- <job.json>
# job.json: recipe, look palette, res, fps, frames, quality, seed, out dir, options. Writes <out>/result.json.
import bpy, sys, os, json, math, random, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector
from lib import *  # noqa

EEVEE, CYCLES = 'BLENDER_EEVEE', 'CYCLES'
FONTS = {'word-pop-candy': 'ariblk.ttf', 'noir-gold': 'BOD_B.TTF', 'clean-explainer': 'seguibl.ttf'}  # system stand-ins for the looks' web fonts
LOOK_RIG = {'word-pop-candy': 'candy-high-key', 'noir-gold': 'noir-rim', 'clean-explainer': 'three-point'}
LOOK_MAT = {'word-pop-candy': 'candy', 'noir-gold': 'gold', 'clean-explainer': 'satin'}


def opt(P, k, d):
    v = P['opts'].get(k, d)
    if isinstance(d, bool): return str(v).lower() in ('1', 'true', 'yes') if not isinstance(v, bool) else v
    if isinstance(d, float): return float(v)
    if isinstance(d, int): return int(v)
    return v


def darkest(pal, keys=('bg', 'ink', 'surface')):
    return min((pal[k] for k in keys), key=lum)


# =====================================================================================================================
# Materials (shared by texture recipes and 3D recipes). coords='uv' tiles seamlessly; 'object' for curves/text.
# =====================================================================================================================
def coords(nt, P, ru, rv, mode):
    if mode == 'uv':
        return torus_coords(nt, ru, rv, P['seed'])
    tc = nt.nodes.new('ShaderNodeTexCoord')
    vm = node(nt, 'ShaderNodeVectorMath', operation='MULTIPLY')
    link(nt, tc.outputs['Object'], vm.inputs[0]); vm.inputs[1].default_value = (ru, rv, rv)
    w = node(nt, 'ShaderNodeValue'); w.outputs[0].default_value = P['seed'] * 7.31
    return vm.outputs[0], w.outputs[0]


def mat_paper(P, mode='uv'):
    pal = P['pal']
    base = pal[opt(P, 'tone', 'surface')]
    m, nt, o = material('Paper')
    v, w = coords(nt, P, 1.0, 1.0, mode)
    tooth = noise4(nt, v, w, scale=90, detail=10, rough=0.6)
    mott = noise4(nt, v, w, scale=3, detail=4, rough=0.6)
    fib_u = noise4(nt, *coords(nt, P, 4, 60, mode), scale=2, detail=6, rough=0.7, distortion=0.4)
    fib_v = noise4(nt, *coords(nt, P, 60, 4, mode), scale=2, detail=6, rough=0.7, distortion=0.4)
    ridge = lambda n: math_(nt, 'POWER', math_(nt, 'SUBTRACT', 1, math_(nt, 'ABSOLUTE', math_(nt, 'SUBTRACT', n, 0.5)), ), 14)
    fibres = math_(nt, 'MAXIMUM', ridge(fib_u), ridge(fib_v))
    vor = voronoi4(nt, v, w, scale=26)
    speck = math_(nt, 'MULTIPLY', math_(nt, 'LESS_THAN', vor.outputs['Distance'], 0.05),
                  math_(nt, 'GREATER_THAN', node_sep(nt, vor.outputs['Color']), 0.86))
    # colour: base, +-5% mottling, fibres slightly lighter, sparse dark flecks
    k = math_(nt, 'ADD', math_(nt, 'MULTIPLY', mott, 0.12), 0.94)
    k = math_(nt, 'ADD', k, math_(nt, 'MULTIPLY', fibres, 0.09))
    k = math_(nt, 'SUBTRACT', k, math_(nt, 'MULTIPLY', speck, 0.35))
    col = node(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY', Factor=1.0)
    col.inputs[6].default_value = base
    cmb = nt.nodes.new('ShaderNodeCombineColor')
    for i in range(3): link(nt, k, cmb.inputs[i])
    link(nt, cmb, col.inputs[7])
    h = math_(nt, 'ADD', math_(nt, 'MULTIPLY', tooth, 0.8), math_(nt, 'MULTIPLY', fibres, 0.5))
    b = bsdf(nt, Roughness=0.88, **{'Sheen Weight': 0.35, 'Sheen Roughness': 0.6, 'Specular IOR Level': 0.3})
    link(nt, col.outputs[2], b.inputs['Base Color'])
    link(nt, bump(nt, h, 0.7, 0.006), b.inputs['Normal'])
    link(nt, b, o.inputs['Surface'])
    return m


def node_sep(nt, colsock, ch=0):
    s = nt.nodes.new('ShaderNodeSeparateColor'); link(nt, colsock, s)
    return s.outputs[ch]


def mat_gold(P, mode='uv'):
    pal = P['pal']
    gold = mixc((1.0, 0.766, 0.336, 1), pal['accent'], 0.3)  # gold F0 (linear), nudged toward the look's accent
    m, nt, o = material('BrushedGold')
    v, w = coords(nt, P, 1.5, 90, mode)
    streak = noise4(nt, v, w, scale=1.5, detail=12, rough=0.65)
    fine = noise4(nt, *coords(nt, P, 6, 300, mode), scale=1, detail=4)
    blot = noise4(nt, *coords(nt, P, 1, 1, mode), scale=2.5, detail=3)
    rough = node(nt, 'ShaderNodeMapRange', **{'From Min': 0.3, 'From Max': 0.7, 'To Min': 0.16, 'To Max': 0.34})
    link(nt, streak, rough.inputs['Value'])
    colk = ramp(nt, blot, [(0.3, scalec(gold, 0.82)), (0.7, gold)])
    tg = node(nt, 'ShaderNodeTangent', direction_type='UV_MAP' if mode == 'uv' else 'RADIAL', axis='Z')
    b = bsdf(nt, Metallic=1.0, Anisotropic=0.85, **{'Specular Tint': (1, 1, 1, 1)})
    link(nt, colk, b.inputs['Base Color']); link(nt, rough, b.inputs['Roughness'])
    link(nt, tg, b.inputs['Tangent'])
    h = math_(nt, 'ADD', streak, math_(nt, 'MULTIPLY', fine, 0.6))
    link(nt, bump(nt, h, 0.12, 0.002), b.inputs['Normal'])
    link(nt, b, o.inputs['Surface'])
    return m


def mat_marble(P, mode='uv'):
    """Nero-Marquina style: near-black body, a few long crinkled veins (ridges of low-frequency noise), soft halo
    around them, a finer hairline network, polished coat."""
    pal = P['pal']
    base = scalec(darkest(pal), 0.75)
    vein = mixc(lin('#D8D2C6'), pal['accent'], 0.25)
    m, nt, o = material('Marble')
    v, w = coords(nt, P, 0.7, 1.3, mode)
    ridge = lambda n, p: math_(nt, 'POWER', math_(nt, 'SUBTRACT', 1, math_(nt, 'MULTIPLY', math_(nt, 'ABSOLUTE', math_(nt, 'SUBTRACT', n, 0.5)), 2)), p)
    wv = noise4(nt, v, math_(nt, 'ADD', w, 19.0).outputs[0], scale=1.2, detail=2)
    width = node(nt, 'ShaderNodeMapRange', **{'From Min': 0.3, 'From Max': 0.7, 'To Min': 260, 'To Max': 25}); link(nt, wv, width.inputs['Value'])
    n1 = noise4(nt, v, w, scale=0.8, detail=2.5, rough=0.55, distortion=0.5)
    n2 = noise4(nt, v, math_(nt, 'ADD', w, 3.3).outputs[0], scale=1.8, detail=3, rough=0.55, distortion=0.6)
    n3 = noise4(nt, v, math_(nt, 'ADD', w, 7.7).outputs[0], scale=4.0, detail=3.5, rough=0.55, distortion=0.4)
    cloud = noise4(nt, v, math_(nt, 'ADD', w, 11.1).outputs[0], scale=1.6, detail=4)
    veins = math_(nt, 'ADD', math_(nt, 'MULTIPLY', ridge(n1, width), 0.8), math_(nt, 'MULTIPLY', ridge(n2, 260), 0.35), use_clamp=True)
    veins = math_(nt, 'ADD', veins, math_(nt, 'MULTIPLY', ridge(n3, 500), 0.15), use_clamp=True)
    halo = math_(nt, 'MULTIPLY', ridge(n1, 6), 0.2)
    body = ramp(nt, cloud, [(0.3, scalec(base, 0.8)), (0.7, scalec(base, 1.25))])
    hal = node(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MIX')
    link(nt, halo, hal.inputs['Factor']); link(nt, body, hal.inputs[6]); hal.inputs[7].default_value = mixc(base, vein, 0.6)
    col = node(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MIX')
    link(nt, veins, col.inputs['Factor']); link(nt, hal.outputs[2], col.inputs[6]); col.inputs[7].default_value = vein
    b = bsdf(nt, Roughness=0.35, **{'Coat Weight': 1.0, 'Coat Roughness': 0.04})
    link(nt, col.outputs[2], b.inputs['Base Color'])
    link(nt, bump(nt, veins, 0.02, 0.001), b.inputs['Normal'])
    link(nt, b, o.inputs['Surface'])
    return m


def mat_fabric(P, mode='uv'):
    """Plain weave: integer thread count (seamless), threads wobble on tileable noise, fibre striations run along
    each thread, slub colour drift per thread, sheen."""
    pal = P['pal']
    base = pal[opt(P, 'tone', 'mid')]
    N = opt(P, 'threads', 120)
    m, nt, o = material('Fabric')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ'); link(nt, tc.outputs['UV' if mode == 'uv' else 'Object'], sep)
    wob = noise4(nt, *coords(nt, P, 3, 3, mode), scale=1.5, detail=2)
    off = math_(nt, 'MULTIPLY', math_(nt, 'SUBTRACT', wob, 0.5), 0.5 / N)
    u = math_(nt, 'ADD', sep.outputs['X'], off).outputs[0]
    vv = math_(nt, 'SUBTRACT', sep.outputs['Y'], off).outputs[0]
    prof = lambda s: math_(nt, 'POWER', math_(nt, 'ABSOLUTE', math_(nt, 'SINE', math_(nt, 'MULTIPLY', s, math.pi * N))), 0.6)
    swell = lambda s: math_(nt, 'POWER', math_(nt, 'ABSOLUTE', math_(nt, 'SINE', math_(nt, 'MULTIPLY', s, math.pi * N / 2))), 0.5)
    over = math_(nt, 'LESS_THAN', math_(nt, 'MODULO', math_(nt, 'ADD', math_(nt, 'FLOOR', math_(nt, 'MULTIPLY', u, N)), math_(nt, 'FLOOR', math_(nt, 'MULTIPLY', vv, N))), 4), 2)

    def pick(a, b2):
        mx = node(nt, 'ShaderNodeMix', data_type='FLOAT')
        link(nt, over, mx.inputs['Factor']); link(nt, a, mx.inputs[2]); link(nt, b2, mx.inputs[3])
        return mx.outputs[0]
    hgt = pick(math_(nt, 'MULTIPLY', prof(vv), swell(u)), math_(nt, 'MULTIPLY', prof(u), swell(vv)))
    stri = pick(noise4(nt, *coords(nt, P, 4, 500, mode), scale=1, detail=3), noise4(nt, *coords(nt, P, 500, 4, mode), scale=1, detail=3))
    slub = pick(noise4(nt, *coords(nt, P, 2, 60, mode), scale=1, detail=2), noise4(nt, *coords(nt, P, 60, 2, mode), scale=1, detail=2))
    fuzz = noise4(nt, *coords(nt, P, 2, 2, mode), scale=120, detail=4, rough=0.7)
    h = math_(nt, 'ADD', math_(nt, 'ADD', hgt, math_(nt, 'MULTIPLY', stri, 0.35)), math_(nt, 'MULTIPLY', fuzz, 0.15))
    k = math_(nt, 'ADD', math_(nt, 'MULTIPLY', hgt, 0.35), math_(nt, 'ADD', 0.5, math_(nt, 'MULTIPLY', over, 0.25)))  # warp lighter than weft (two-tone twill)
    k = math_(nt, 'ADD', k, math_(nt, 'MULTIPLY', math_(nt, 'SUBTRACT', stri, 0.5), 0.35))
    k = math_(nt, 'ADD', k, math_(nt, 'MULTIPLY', math_(nt, 'SUBTRACT', slub, 0.5), 0.3))
    cmb = nt.nodes.new('ShaderNodeCombineColor')
    for i in range(3): link(nt, k, cmb.inputs[i])
    col = node(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY', Factor=1.0)
    col.inputs[6].default_value = base; link(nt, cmb, col.inputs[7])
    b = bsdf(nt, Roughness=0.9, **{'Sheen Weight': 1.0, 'Sheen Roughness': 0.3, 'Specular IOR Level': 0.25})
    link(nt, col.outputs[2], b.inputs['Base Color'])
    link(nt, col.outputs[2], b.inputs['Sheen Tint'])
    link(nt, bump(nt, h, 0.6, 0.003), b.inputs['Normal'])
    link(nt, b, o.inputs['Surface'])
    return m


def mat_candy(P, mode='uv', swirl=False, color=None, domes=False):
    pal = P['pal']
    c1 = color or pal[opt(P, 'tone', 'mid')]
    m, nt, o = material('Candy')
    b = bsdf(nt, Roughness=0.16, **{'Coat Weight': 1.0, 'Coat Roughness': 0.02, 'Subsurface Weight': 0.1,
                                    'Subsurface Radius': (0.6, 0.3, 0.3), 'Subsurface Scale': 0.05})
    if swirl:
        v, w = coords(nt, P, 1.0, 1.0, mode)
        f = noise4(nt, v, w, scale=0.7, detail=2, rough=0.5, distortion=0.8)
        bands = math_(nt, 'ADD', 0.5, math_(nt, 'MULTIPLY', math_(nt, 'SINE', math_(nt, 'MULTIPLY', f, 30)), 0.5))
        c2 = mixc(pal['surface'], (1, 1, 1, 1), 0.5)
        link(nt, ramp(nt, bands, [(0.0, c1), (0.4, c1), (0.6, c2), (1.0, c2)]), b.inputs['Base Color'])
    elif domes:
        # moulded candy buttons: regular voronoi grid (randomness 0, integer scale = seamless), hemispherical domes
        tc = nt.nodes.new('ShaderNodeTexCoord')
        vor = node(nt, 'ShaderNodeTexVoronoi', voronoi_dimensions='2D', Scale=opt(P, 'domes', 9), Randomness=0.0)
        link(nt, tc.outputs['UV'], vor.inputs['Vector'])
        r = math_(nt, 'DIVIDE', vor.outputs['Distance'], 0.43)
        hgt = math_(nt, 'SQRT', math_(nt, 'SUBTRACT', 1, math_(nt, 'POWER', r, 2), use_clamp=True))
        link(nt, bump(nt, hgt, 1.0, 0.03), b.inputs['Normal'])
        link(nt, ramp(nt, hgt, [(0.0, scalec(c1, 0.55)), (0.25, c1), (1.0, c1)]), b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = c1
    if mode == 'uv':
        v, w = coords(nt, P, 1.0, 1.0, mode)
        link(nt, bump(nt, noise4(nt, v, w, scale=70, detail=3), 0.03, 0.001), b.inputs['Coat Normal'])  # orange peel
    link(nt, b, o.inputs['Surface'])
    return m


def mat_satin(P, color=None):
    m, nt, o = material('Satin')
    b = bsdf(nt, Roughness=0.38, **{'Base Color': color or mixc(P['pal']['surface'], (1, 1, 1, 1), 0.3),
                                    'Coat Weight': 0.4, 'Coat Roughness': 0.15, 'Subsurface Weight': 0.1})
    link(nt, b, o.inputs['Surface'])
    return m


MATS = {'paper': mat_paper, 'gold': mat_gold, 'marble': mat_marble, 'fabric': mat_fabric,
        'candy': lambda P: mat_candy(P, swirl=opt(P, 'pattern', 'domes') == 'swirl', domes=opt(P, 'pattern', 'domes') == 'domes')}


# =====================================================================================================================
# 1. Material textures: ortho top-down render of a UV plane, Cycles. Lighting is directional + world only, so the
#    shading is position-invariant and the seamless shader stays seamless.
# =====================================================================================================================
def soft_env(base, top, d0=(0.35, 0.0, 0.94), inner=0.995, outer=0.9):
    def build(nt):
        tc = nt.nodes.new('ShaderNodeTexCoord')
        dot = node(nt, 'ShaderNodeVectorMath', operation='DOT_PRODUCT')
        link(nt, tc.outputs['Generated'], dot.inputs[0]); dot.inputs[1].default_value = Vector(d0).normalized()
        mr = node(nt, 'ShaderNodeMapRange', **{'From Min': outer, 'From Max': inner})
        link(nt, dot.outputs['Value'], mr.inputs['Value'])
        mx = node(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MIX')
        link(nt, mr, mx.inputs['Factor']); mx.inputs[6].default_value = base; mx.inputs[7].default_value = top
        bg = nt.nodes.new('ShaderNodeBackground'); link(nt, mx.outputs[2], bg.inputs['Color'])
        return bg
    return build


def texture(P, mat_fn):
    P.setdefault('samples', None)
    P['samples'] = P['samples'] or (256 if P['quality'] == 'final' else 24)
    s = setup(P, CYCLES, still=True)
    pl = obj('Plane', mesh_prim('plane', size=2.2))
    uv = pl.data.uv_layers.active.data
    for poly in pl.data.polygons:
        for li in poly.loop_indices:
            co = pl.data.vertices[pl.data.loops[li].vertex_index].co
            uv[li].uv = ((co.x + 1) / 2, (co.y + 1) / 2)
    assign(pl, mat_fn(P))
    cam = camera((0, 0, 5), (0, 0, 0))
    cam.rotation_euler = (0, 0, 0)
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.0
    el = opt(P, 'light_el', 20.0)
    # flat albedo-faithful exposure: irradiance on the flat plane = 2.6 whatever the raking angle; Standard view
    s.view_settings.view_transform = 'Standard'
    sun = light('SUN', 'Sun', (0, 0, 5), opt(P, 'light', 2.6) / math.sin(math.radians(el)), (1, 0.97, 0.93, 1), size=math.radians(3))
    sun.rotation_euler = (math.radians(90 - el), 0, math.radians(135))
    world((0.5, 0.5, 0.5, 1), 1, refl=soft_env(lin('#2E2E32'), lin('#D6D2CA'), d0=(0.15, 0, 1.0), inner=0.975, outer=0.86))
    return {'kind': 'texture'}


def r_tex(name):
    return lambda P: texture(P, MATS[name])


# =====================================================================================================================
# 2. Background plates (EEVEE, seamless loops: every motion is periodic over the clip length)
# =====================================================================================================================
def cyclorama(width=30, depth=14, height=14, R=3.5, seg=48):
    import bmesh
    prof = [(y, 0.0) for y in (-depth, -depth / 2, -2)]
    for i in range(seg + 1):
        a = (math.pi / 2) * i / seg
        prof.append((R * math.sin(a), R - R * math.cos(a)))
    prof += [(R, z) for z in (R + 1, height)]
    bm = bmesh.new()
    cols = 12
    rows = [[bm.verts.new((-width / 2 + width * c / cols, y, z)) for c in range(cols + 1)] for y, z in prof]
    for r in range(len(rows) - 1):
        for c in range(cols):
            bm.faces.new((rows[r][c], rows[r][c + 1], rows[r + 1][c + 1], rows[r + 1][c]))
    me = bpy.data.meshes.new('Cyc'); bm.to_mesh(me); bm.free()
    o = obj('Cyc', me); smooth(o)
    return o


def plate_still(P):
    return P['frames'] <= 1


def r_studio_sweep(P):
    pal = P['pal']
    s = setup(P, EEVEE, still=plate_still(P))
    tone = pal[opt(P, 'tone', 'bg' if lum(pal['bg']) > 0.02 else 'surface')]
    cyc = cyclorama()
    m, nt, o = material('Sweep')
    b = bsdf(nt, **{'Base Color': tone, 'Roughness': 0.75, 'Specular IOR Level': 0.25})
    v, w = coords(nt, P, 1, 1, 'object')
    link(nt, bump(nt, noise4(nt, v, w, scale=40, detail=6), 0.03, 0.002), b.inputs['Normal'])  # paper tooth, barely
    link(nt, b, o.inputs['Surface']); assign(cyc, m)
    warm = (1, 0.95, 0.88, 1)
    # overhead softbox makes the floor pool, a feathered spot paints a pool on the wall that falls off to the top
    # and edges; a weak fill from camera side keeps the cove from going black
    # (an area light emits only in front of its plane: keep it high so that cut-off line stays out of frame)
    k = min(1.0, max(0.15, (0.05 / max(lum(tone), 1e-3)) ** 0.6))  # bright paper needs far less light than dark
    light('AREA', 'Softbox', (-1.0, 1.5, 10), 5200 * k, warm, size=5, size_y=4, target=(0, 2.0, 0))
    light('AREA', 'Fill', (3, -9, 2.0), 150 * k, (0.9, 0.94, 1, 1), size=6, target=(0, 1, 1))
    light('SPOT', 'WallPool', (1.5, -3.0, 2.0), 3600 * k, mixc(warm, pal['accent'], 0.15), size=0.4, target=(0.2, 3.5, 2.4),
          spot_size=math.radians(62), spot_blend=1.0)
    world(scalec(tone, 0.05), 1)
    portrait = P['res'][0] < P['res'][1]
    look_at = Vector((0, 2.0, 0.9 if portrait else 0.8))
    cam = camera((0, -7, 1.1), look_at, lens=50 if portrait else 35)
    base = cam.location.copy()

    def at(t, f):
        cam.location = base + Vector((0.35 * math.sin(TAU * t), 0.25 * math.sin(TAU * t) ** 2, 0.06 * math.sin(2 * TAU * t)))
        aim(cam, look_at + Vector((0.1 * math.sin(TAU * t), 0, 0)))
        cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_euler', frame=f)
    keyframes(s, at)
    return {'kind': 'plate', 'depth_range': (3, 30)}


def mover(name='Drift'):
    e = obj(name, None)
    return e


def r_light_shafts(P):
    pal = P['pal']
    s = setup(P, EEVEE, still=plate_still(P))
    s.eevee.volumetric_tile_size = '2' if P['quality'] == 'final' else '4'
    s.eevee.volumetric_end = 40
    wall = mixc(darkest(pal), lin('#2A2622'), 0.5)
    m, nt, o = material('Room'); b = bsdf(nt, **{'Base Color': scalec(wall, 1.4), 'Roughness': 0.85})
    link(nt, b, o.inputs['Surface'])
    floor = obj('Floor', mesh_prim('plane', size=60)); assign(floor, m)
    # window wall at x = -4, opening 3 x 4 m with mullions; sun comes in from behind it
    cube = lambda n, loc, dim: (lambda ob: (assign(ob, m), ob)[1])(obj(n, mesh_prim('cube', size=1), loc, scale=dim))
    cube('WallL', (-4, -8.5, 6), (0.3, 11, 12)); cube('WallR', (-4, 9.5, 6), (0.3, 11, 12))
    cube('Sill', (-4, 1, 0.75), (0.3, 8, 1.5)); cube('Head', (-4, 1, 9.5), (0.3, 8, 5))
    for y in (-1.6, 0.0, 1.6, 3.2):
        cube(f'Mull{y}', (-4, y, 4.5), (0.32, 0.12, 6))
    for z in (3.0, 5.0):
        cube(f'Tran{z}', (-4, 1, z), (0.32, 8, 0.1))
    cube('Back', (8, 1, 6), (0.3, 30, 12)); cube('Ceil', (2, 1, 12.2), (14, 30, 0.4)); cube('SideA', (2, -14, 6), (14, 0.3, 12)); cube('SideB', (2, 15, 6), (14, 0.3, 12))
    sunc = mixc(lin('#FFF1DC'), pal['accent'], 0.25)
    sun = light('SUN', 'Sun', (-10, 0, 10), opt(P, 'light', 12.0), sunc, size=math.radians(0.6))
    d = Vector((1.0, 0.15, -0.55)).normalized()
    sun.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    # haze volume, density drifting on a closed path (seamless loop)
    hz = obj('Haze', mesh_prim('cube', size=1), (2, 1, 5), scale=(14, 26, 10)); hz['no_depth'] = True
    drift = mover()
    hm, nt, o = material('Haze')
    tc = node(nt, 'ShaderNodeTexCoord', object=drift)
    n = node(nt, 'ShaderNodeTexNoise', Scale=0.35, Detail=4, Roughness=0.55)
    link(nt, tc.outputs['Object'], n.inputs['Vector'])
    dens = node(nt, 'ShaderNodeMapRange', **{'From Min': 0.3, 'From Max': 0.75, 'To Min': 0.004, 'To Max': opt(P, 'haze', 0.09)})
    link(nt, n, dens.inputs['Value'])
    vol = node(nt, 'ShaderNodeVolumePrincipled', Anisotropy=0.55, Color=(1, 1, 1, 1))
    link(nt, dens, vol.inputs['Density']); link(nt, vol, o.inputs['Volume']); assign(hz, hm)
    world(scalec(wall, 0.15), 1)
    aim_at = (-3.5, 1.2, 3.6)
    cam = camera((4.5, -4.5, 1.5), aim_at, lens=20 if P['res'][0] < P['res'][1] else 24)
    base = cam.location.copy()

    def at(t, f):
        drift.location = (1.6 * math.cos(TAU * t), 1.6 * math.sin(TAU * t), 0.6 * math.sin(TAU * t))
        drift.keyframe_insert('location', frame=f)
        cam.location = base + Vector((0.15 * math.sin(TAU * t), 0.1 * math.cos(TAU * t), 0.05 * math.sin(2 * TAU * t)))
        aim(cam, aim_at); cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_euler', frame=f)
    keyframes(s, at)
    return {'kind': 'plate', 'depth_range': (3, 25)}


def rounded_cube(size=1.0, bevel=0.15, seg=6):
    o = obj('RC', mesh_prim('cube', size=size))
    md = o.modifiers.new('Bevel', 'BEVEL'); md.width = bevel; md.segments = seg; md.limit_method = 'NONE'
    smooth(o)
    return o


def r_depth_field(P):
    pal = P['pal']
    s = setup(P, EEVEE, still=plate_still(P))
    rnd = random.Random(P['seed'])
    look = P['look_id']
    env = rig(opt(P, 'rig', LOOK_RIG[look]), (0, 6, 0), 3.0, pal, cam_az=0)
    bgc = mixc(pal['bg'], darkest(pal), 0.5 if look != 'noir-gold' else 0.9)
    world(bgc, 1, refl=env)
    cols = [pal['accent'], pal['mid'], pal['surface'], pal['ink']]
    mats = []
    for i, c in enumerate(cols):
        mats.append(mat_candy(P, swirl=False, color=c) if look == 'word-pop-candy' else (mat_satin(P, c) if i % 2 else mat_gold(P, 'object')))
    em, nt, o = material('Glint'); e = node(nt, 'ShaderNodeEmission', Color=mixc(pal['accent'], (1, 1, 1, 1), 0.5), Strength=30)
    link(nt, e, o.inputs['Surface'])
    meshes = [mesh_prim('uv_sphere', segments=48, ring_count=24, radius=0.5), mesh_prim('torus', major_radius=0.45, minor_radius=0.14, major_segments=64, minor_segments=24)]
    objs = []
    lens = opt(P, 'lens', 70)
    hw = 18 / lens  # frustum half-width per metre (sensor fit horizontal)
    hh = hw * P['res'][1] / P['res'][0]
    n = opt(P, 'count', 38)
    for i in range(n):
        # mostly mid/far shapes of similar apparent size, plus a few big foreground ones for layering
        fg = i < 3
        dist = rnd.uniform(2.2, 3.5) if fg else rnd.uniform(5, 34)
        loc = Vector(((rnd.random() - 0.5) * 2.1 * hw * dist, dist - 1, (rnd.random() - 0.5) * 2.1 * hh * dist))
        if rnd.random() < 0.3:
            ob = rounded_cube(0.8, 0.18)
        else:
            ob = obj('S', meshes[rnd.random() < 0.3]); smooth(ob)
        ob.location = loc
        ob.scale = (dist * hw * (0.5 if fg else 0.22) * rnd.uniform(0.5, 1.4),) * 3
        ob.rotation_euler = (rnd.random() * 6, rnd.random() * 6, rnd.random() * 6)
        if rnd.random() < 0.18:  # small hot glints; big flat emitters read as paper discs
            assign(ob, em); ob.scale = ob.scale * 0.25
        else:
            assign(ob, rnd.choice(mats))
        ob['ph'] = (rnd.random(), rnd.random(), rnd.random(), rnd.choice((1, -1)))
        objs.append((ob, loc.copy(), ob.rotation_euler.copy()))
    focus = opt(P, 'focus', 11.0)
    cam = camera((0, -1, 0), (0, 10, 0), lens=lens, fstop=opt(P, 'fstop', 1.0), focus=focus)

    def at(t, f):
        for ob, p0, r0 in objs:
            a, b2, c, sg = ob['ph']
            ob.location = p0 + Vector((0.25 * math.sin(TAU * (t + a)), 0.2 * math.sin(TAU * (t + b2)), 0.3 * math.sin(TAU * (t + c))))
            ob.rotation_euler = (r0.x + sg * TAU * t, r0.y, r0.z + TAU * t)
            ob.keyframe_insert('location', frame=f); ob.keyframe_insert('rotation_euler', frame=f)
        cam.data.dof.focus_distance = focus + 1.0 * math.sin(TAU * t)  # focus breathes through the field
        cam.data.dof.keyframe_insert('focus_distance', frame=f)
    keyframes(s, at)
    return {'kind': 'plate', 'depth_range': (2, 30)}


# =====================================================================================================================
# 3. Overlays: emissive / lit elements on pure black, delivered for a screen blend
# =====================================================================================================================
def overlay_base(P, transparent=False):
    s = setup(P, EEVEE)
    world((0, 0, 0, 1), 0)
    cam = camera((0, 0, 0), (0, 10, 0), lens=35)
    return s, cam


def frustum(cam, depth, P):
    """Half extents (x, z) of the view at `depth` metres (sensor fit horizontal)."""
    hw = depth * (cam.data.sensor_width / 2) / cam.data.lens
    return hw, hw * P['res'][1] / P['res'][0]


def r_dust(P):
    pal = P['pal']
    s, cam = overlay_base(P)
    rnd = random.Random(P['seed'])
    cam.data.dof.use_dof = True; cam.data.dof.aperture_fstop = opt(P, 'fstop', 1.4); cam.data.dof.focus_distance = 1.8
    m, nt, o = material('Mote')
    # brightness = how deep the mote sits in a diagonal light beam (world-space line), so motes flare as they drift through
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    b0, dvec = Vector((-1.5, 2.5, 1.8)), Vector((0.75, 0.2, -0.6)).normalized()
    rel = node(nt, 'ShaderNodeVectorMath', operation='SUBTRACT'); link(nt, geo.outputs['Position'], rel.inputs[0]); rel.inputs[1].default_value = b0
    proj = node(nt, 'ShaderNodeVectorMath', operation='DOT_PRODUCT'); link(nt, rel, proj.inputs[0]); proj.inputs[1].default_value = dvec
    along = node(nt, 'ShaderNodeVectorMath', operation='SCALE'); along.inputs[0].default_value = dvec; link(nt, proj.outputs['Value'], along.inputs['Scale'])
    perp = node(nt, 'ShaderNodeVectorMath', operation='SUBTRACT'); link(nt, rel, perp.inputs[0]); link(nt, along, perp.inputs[1])
    dist = node(nt, 'ShaderNodeVectorMath', operation='LENGTH'); link(nt, perp, dist.inputs[0])
    beam = math_(nt, 'EXPONENT', math_(nt, 'MULTIPLY', math_(nt, 'POWER', math_(nt, 'DIVIDE', dist.outputs['Value'], opt(P, 'beam', 0.7)), 2), -1))
    oi = nt.nodes.new('ShaderNodeObjectInfo')
    stren = math_(nt, 'MULTIPLY', math_(nt, 'ADD', math_(nt, 'MULTIPLY', beam, 45), 0.12), math_(nt, 'POWER', oi.outputs['Random'], 2))
    em = node(nt, 'ShaderNodeEmission', Color=mixc(lin('#FFF4E2'), pal['accent'], 0.2))
    link(nt, stren, em.inputs['Strength']); link(nt, em, o.inputs['Surface'])
    me = mesh_prim('ico_sphere', subdivisions=1, radius=1)
    mid = b0 + dvec * 2.5
    shaft_m, _ = glow_mat('Shaft', mixc(lin('#FFF4E2'), pal['accent'], 0.25), opt(P, 'shaft', 0.07), falloff=2.0)
    ang = math.atan2(dvec.z, dvec.x)
    obj('Shaft', mesh_prim('plane', size=2), (mid.x, mid.y + 1.5, mid.z), (math.radians(90), -ang, 0), (4.5, 1.0, 1))['no_depth'] = True
    assign(bpy.data.objects['Shaft'], shaft_m)
    motes = []
    for i in range(opt(P, 'count', 360)):
        if rnd.random() < 0.55:
            p0 = b0 + dvec * rnd.uniform(0, 6) + Vector([rnd.gauss(0, 0.45) for _ in range(3)])
            p0.y = max(0.4, p0.y)
        else:
            depth = 0.5 + rnd.random() ** 1.3 * 7
            hx, hz = frustum(cam, depth, P)
            p0 = Vector(((rnd.random() - 0.5) * 2.4 * hx, depth, (rnd.random() - 0.5) * 2.4 * hz))
        ob = obj('M', me, p0, scale=0.003 + rnd.random() ** 4 * 0.02)
        assign(ob, m)
        amp = Vector((rnd.uniform(0.05, 0.22), rnd.uniform(0.03, 0.1), rnd.uniform(0.05, 0.25)))
        motes.append((ob, p0, amp, [rnd.random() for _ in range(3)], rnd.choice((1, 2))))

    def at(t, f):
        for ob, p0, amp, ph, k in motes:
            ob.location = p0 + Vector((amp.x * math.sin(TAU * (t + ph[0])), amp.y * math.sin(TAU * (t + ph[1])),
                                       amp.z * math.sin(TAU * (k * t + ph[2]))))
            ob.keyframe_insert('location', frame=f)
    keyframes(s, at)
    return {'kind': 'overlay'}


def r_bokeh(P):
    """Out-of-focus highlights as lens-shaped discs: flat fill, slightly hot rim, soft edge. Cards rather than EEVEE
    DOF: EEVEE's gather caps blur size and stipples at draft samples; cards give a clean, controllable disc."""
    pal = P['pal']
    s, cam = overlay_base(P)
    rnd = random.Random(P['seed'])
    cols = [pal['accent'], pal['mid'], lin('#FFF3E0'), mixc(pal['accent'], pal['mid'], 0.5)]
    card = mesh_prim('plane', size=2)
    gain = opt(P, 'intensity', 1.0)
    items = []
    for i in range(opt(P, 'count', 46)):
        depth = rnd.uniform(3, 12)
        hx, hz = frustum(cam, depth, P)
        p0 = Vector(((rnd.random() - 0.5) * 2.3 * hx, depth, (rnd.random() - 0.5) * 2.3 * hz))
        m, nt, o = material(f'B{i}', 'BLENDED')
        tc = nt.nodes.new('ShaderNodeTexCoord')
        ln = node(nt, 'ShaderNodeVectorMath', operation='LENGTH'); link(nt, tc.outputs['Object'], ln.inputs[0])
        edge = node(nt, 'ShaderNodeMapRange', **{'From Min': 1.0, 'From Max': 0.88 - 0.25 * rnd.random()}); link(nt, ln.outputs['Value'], edge.inputs['Value'])
        rim = node(nt, 'ShaderNodeMapRange', **{'From Min': 0.55, 'From Max': 0.95, 'To Min': 0.75, 'To Max': 1.0}); link(nt, ln.outputs['Value'], rim.inputs['Value'])
        st = math_(nt, 'MULTIPLY', math_(nt, 'MULTIPLY', edge, rim), gain * rnd.uniform(0.12, 0.9))
        e = node(nt, 'ShaderNodeEmission', Color=rnd.choice(cols)); link(nt, st, e.inputs['Strength'])
        add = nt.nodes.new('ShaderNodeAddShader'); link(nt, e, add.inputs[0]); link(nt, nt.nodes.new('ShaderNodeBsdfTransparent'), add.inputs[1])
        link(nt, add, o.inputs['Surface'])
        ob = obj('K', card, p0, (math.radians(90), 0, 0), (0.03 + 0.2 * rnd.random() ** 2.5) * hx); assign(ob, m)
        items.append((ob, p0, ob.scale.copy(), rnd.random(), rnd.uniform(0.04, 0.15) * hx, e))

    def at(t, f):
        for ob, p0, sc, ph, amp, e in items:
            ob.location = p0 + Vector((amp * math.sin(TAU * (t + ph)), 0, 0.6 * amp * math.cos(TAU * (t + ph))))
            ob.scale = sc * (0.85 + 0.15 * math.sin(TAU * (t + ph * 3)))
            ob.keyframe_insert('location', frame=f); ob.keyframe_insert('scale', frame=f)
    keyframes(s, at)
    return {'kind': 'overlay'}


def glow_mat(name, col, strength, falloff=4.0, ring=0.0):
    """Emission-only card: gaussian falloff from the card centre (object space), added over what is behind.
    ring > 0 adds a brighter rim (lens-ghost look)."""
    m, nt, o = material(name, 'BLENDED')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    ln = node(nt, 'ShaderNodeVectorMath', operation='LENGTH'); link(nt, tc.outputs['Object'], ln.inputs[0])
    r2 = math_(nt, 'POWER', ln.outputs['Value'], 2)
    g = math_(nt, 'MULTIPLY', math_(nt, 'EXPONENT', math_(nt, 'MULTIPLY', r2, -falloff)), math_(nt, 'SUBTRACT', 1, r2, use_clamp=True))
    if ring:
        rim = math_(nt, 'EXPONENT', math_(nt, 'MULTIPLY', math_(nt, 'POWER', math_(nt, 'SUBTRACT', ln.outputs['Value'], 0.8), 2), -60))
        disc = math_(nt, 'SUBTRACT', 1, math_(nt, 'GREATER_THAN', ln.outputs['Value'], 0.85))
        g = math_(nt, 'ADD', math_(nt, 'MULTIPLY', disc, 0.35), math_(nt, 'MULTIPLY', rim, ring))
    st = math_(nt, 'MULTIPLY', g, strength)
    e = node(nt, 'ShaderNodeEmission', Color=col); link(nt, st, e.inputs['Strength'])
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    add = nt.nodes.new('ShaderNodeAddShader'); link(nt, e, add.inputs[0]); link(nt, tr, add.inputs[1])
    link(nt, add, o.inputs['Surface'])
    return m, e


def r_light_leak(P):
    """A warm flare sweeping once across the frame: hot core, broad coloured leak blobs, an anamorphic streak and
    lens ghosts on the line through the frame centre. Built from soft emissive cards (no DOF needed)."""
    pal = P['pal']
    s, cam = overlay_base(P)
    rnd = random.Random(P['seed'])
    depth = 6.0
    hx, hz = frustum(cam, depth, P)
    card = mesh_prim('plane', size=2)
    def mk(name, col, strength, sx, sz, falloff=4.0, ring=0.0, y=depth):
        m, e = glow_mat(name, col, strength, falloff, ring)
        ob = obj(name, card, (0, y, 0), (math.radians(90), 0, 0), (sx, sz, 1)); assign(ob, m)
        return ob, e
    gain = opt(P, 'intensity', 1.0)
    core, ec = mk('Core', lin('#FFF6EA'), 14 * gain, 0.35 * hx, 0.35 * hx, falloff=5)
    warm = mixc(pal['accent'], lin('#FF7A2E'), 0.5)
    tint = mixc(pal['mid'], lin('#FF3D6E'), 0.4)
    blobs = [mk('W1', warm, 1.4 * gain, 1.3 * hx, 1.8 * hx, falloff=3.5, y=depth + 0.1) + ((-0.1, 0.05),),
             mk('W2', tint, 1.0 * gain, 1.0 * hx, 1.2 * hx, falloff=3.5, y=depth + 0.2) + ((-0.55, -0.3),),
             mk('W3', warm, 1.2 * gain, 0.7 * hx, 0.7 * hx, falloff=3.5, y=depth + 0.15) + ((0.35, 0.25),)]
    streak, es = mk('Streak', mixc(lin('#FFE7C4'), pal['accent'], 0.3), 3 * gain, 2.6 * hx, 0.05 * hx, falloff=2.5, y=depth - 0.1)
    ghosts = []
    for i, k in enumerate((0.45, -0.25, -0.6, -1.0)):
        col = mixc(pal['accent'], (0.55, 0.75, 1, 1), rnd.random())
        g, eg = mk(f'Ghost{i}', col, 0.5 * gain, 0.06 * hx * (1 + 1.5 * abs(k)), 0.06 * hx * (1 + 1.5 * abs(k)), falloff=0.0, ring=1.4, y=depth - 0.2 - i * 0.01)
        ghosts.append((g, k, eg))
    base = {id(e): e.inputs['Strength'].default_value for e in [ec, es] + [b[1] for b in blobs] + [g[2] for g in ghosts]}

    def at(t, f):
        k = EASE['sine'](t)
        x, z = -1.5 * hx + 3.0 * hx * k, 0.4 * hz - 0.55 * hz * k
        env = math.sin(math.pi * t) ** 0.8
        for e in [ec, es] + [b[1] for b in blobs] + [g[2] for g in ghosts]:
            e.inputs['Strength'].default_value = base[id(e)] * env
            e.inputs['Strength'].keyframe_insert('default_value', frame=f)
        core.location = (x, depth, z); core.keyframe_insert('location', frame=f)
        streak.location = (x, depth - 0.1, z); streak.keyframe_insert('location', frame=f)
        for ob, _, (dx, dz) in blobs:
            ob.location = (x + dx * hx * (1 + 0.3 * math.sin(math.pi * t)), ob.location.y, z + dz * hz); ob.keyframe_insert('location', frame=f)
        for g, kk, _ in ghosts:  # ghosts sit on the line from the source through the frame centre
            g.location = (x * kk, g.location.y, z * kk); g.keyframe_insert('location', frame=f)
    keyframes(s, at)
    return {'kind': 'overlay'}


def r_steam(P):
    pal = P['pal']
    s, cam = overlay_base(P)
    s.eevee.volumetric_tile_size = '2' if P['quality'] == 'final' else '4'
    s.eevee.volumetric_samples = 96 if P['quality'] == 'final' else 64
    smoke = opt(P, 'kind', 'steam') == 'smoke'
    cam.location = (0, -4.6, 1.9); aim(cam, (0, 0, 1.9)); cam.data.lens = 40
    box = obj('Vol', mesh_prim('cube', size=1), (0, 0, 2), scale=(3, 3, 4.4)); box['no_depth'] = True
    rise = mover('Rise')
    m, nt, o = material('Steam')
    tc = node(nt, 'ShaderNodeTexCoord', object=rise)
    n = node(nt, 'ShaderNodeTexNoise', noise_dimensions='4D', noise_type='FBM', Scale=2.0 if not smoke else 1.0, Detail=10, Roughness=0.7, Distortion=1.6 if not smoke else 1.8)
    vm = node(nt, 'ShaderNodeVectorMath', operation='MULTIPLY'); link(nt, tc.outputs['Object'], vm.inputs[0]); vm.inputs[1].default_value = (1.0, 1.0, 0.25)
    link(nt, vm, n.inputs['Vector'])
    n.inputs['W'].default_value = P['seed'] * 3.1
    geo = nt.nodes.new('ShaderNodeNewGeometry'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); link(nt, geo.outputs['Position'], sep)
    z = sep.outputs['Z']
    r2 = math_(nt, 'ADD', math_(nt, 'POWER', sep.outputs['X'], 2), math_(nt, 'POWER', sep.outputs['Y'], 2))
    width = math_(nt, 'ADD', 0.12, math_(nt, 'MULTIPLY', z, 0.2))  # plume widens as it rises
    col_mask = math_(nt, 'EXPONENT', math_(nt, 'MULTIPLY', math_(nt, 'DIVIDE', r2, math_(nt, 'POWER', width, 2)), -1))
    fade = node(nt, 'ShaderNodeMapRange', **{'From Min': 4.0, 'From Max': 0.6}); link(nt, z, fade.inputs['Value'])
    base = node(nt, 'ShaderNodeMapRange', **{'From Min': 0.0, 'From Max': 0.35}); link(nt, z, base.inputs['Value'])
    shaped = node(nt, 'ShaderNodeMapRange', **{'From Min': 0.55, 'From Max': 0.78, 'To Max': opt(P, 'density', 5.0)}); link(nt, n.outputs['Fac'], shaped.inputs['Value'])
    dens = math_(nt, 'MULTIPLY', math_(nt, 'MULTIPLY', math_(nt, 'MULTIPLY', shaped, col_mask), fade), base)
    vol = node(nt, 'ShaderNodeVolumePrincipled', Anisotropy=0.35, Color=(0.55, 0.55, 0.57, 1) if smoke else (1, 1, 1, 1))
    link(nt, dens, vol.inputs['Density']); link(nt, vol, o.inputs['Volume']); assign(box, m)
    warm = mixc(lin('#FFF0DE'), pal['accent'], 0.2)
    light('SPOT', 'Back', (1.5, 4, 3.5), 9000, warm, size=0.3, target=(0, 0, 1.8), spot_size=math.radians(50), spot_blend=0.8)
    light('AREA', 'Side', (-4, -1, 2.5), 900, (0.85, 0.9, 1, 1), size=2, target=(0, 0, 1.8))
    speed = opt(P, 'speed', 0.55)

    def at(t, f):
        sec = (f - 1) / P['fps']
        rise.location = (0.05 * math.sin(sec), 0, -speed * sec); rise.keyframe_insert('location', frame=f)
        n.inputs['W'].default_value = P['seed'] * 3.1 + 0.12 * sec; n.inputs['W'].keyframe_insert('default_value', frame=f)
    keyframes(s, at)
    return {'kind': 'overlay'}


# =====================================================================================================================
# 4. Hero 3D: transparent film + a shadow-only ground. EEVEE has no shadow-catcher flag (is_shadow_catcher is
#    Cycles-only, checked), so: rig lights are linked to the hero only; a soft sun is linked to the ground only and the
#    hero blocks it; the ground shader turns "lit / unshadowed level" into alpha over black.
# =====================================================================================================================
def hero_finish(P, hero_objs, target, size, cam_az=-18, el=10, lens=50):
    pal, look = P['pal'], P['look_id']
    s = bpy.context.scene
    lights_before = set(o.name for o in s.objects if o.type == 'LIGHT')
    env = rig(opt(P, 'rig', LOOK_RIG[look]), target, max(size), pal, cam_az=cam_az)
    world((0, 0, 0, 1), 1, refl=env)
    rig_lights = [o for o in s.objects if o.type == 'LIGHT' and o.name not in lights_before]
    hero_c = bpy.data.collections.new('HeroLink')
    for o in hero_objs: hero_c.objects.link(o)
    for L in rig_lights: L.light_linking.receiver_collection = hero_c
    g, ref = shadow_catcher(size=60 * max(size))
    gc = bpy.data.collections.new('GroundLink'); gc.objects.link(g)
    sun = light('SUN', 'ShadowSun', (0, 0, 10), 3.0, size=math.radians(opt(P, 'shadow_soft', 9.0)))
    sun.rotation_euler = (sph((0, 0, 0), 1, cam_az - 35, 62) * -1).to_track_quat('-Z', 'Y').to_euler()
    sun.light_linking.receiver_collection = gc
    ref.outputs[0].default_value = calibrate_ground(P, g, hero_objs)
    # camera
    asp = P['res'][0] / P['res'][1]
    hf = 2 * math.atan(18 / lens)
    vf = 2 * math.atan(math.tan(hf / 2) / asp)
    w, h = size
    dist = max((w / 2) / math.tan(hf / 2), (h / 2) / math.tan(vf / 2)) * opt(P, 'margin', 1.35)
    move = P.get('move', 'static')
    fstop = opt(P, 'fstop', 1.4 if move == 'rack-focus' else 2.8)
    cam = camera(sph(target, dist, cam_az, el), target, lens=lens, fstop=fstop)
    near = None
    if move == 'rack-focus':  # foreground props for the focus pull: three glossy spheres between camera and hero
        rnd = random.Random(P['seed'])
        fm = mat_candy(P, swirl=False, color=pal['accent']) if look == 'word-pop-candy' else mat_gold(P, 'object')
        for i in range(3):
            p = Vector(target).lerp(cam.location, 0.62 + 0.06 * i) + Vector(((i - 1) * 0.35 * w, 0, -0.25 * h + rnd.uniform(-0.1, 0.1) * h))
            sp = obj('FG', mesh_prim('uv_sphere', segments=48, ring_count=24, radius=0.07 * w), p); smooth(sp); assign(sp, fm)
            hero_c.objects.link(sp)
        near = (cam.location - Vector(target)).length * 0.36
    camera_move(P, cam, target, dist, az=cam_az, el=el, near_focus=near)
    return {'kind': 'hero', 'depth_range': (dist * 0.5, dist * 2.5)}


def calibrate_ground(P, ground, hero_objs):
    """Unshadowed brightness of the ground (Shader to RGB of a white diffuse): one tiny Raw render with the hero hidden."""
    s = bpy.context.scene
    keep = (s.render.resolution_x, s.render.resolution_y, s.render.filepath, s.view_settings.view_transform,
            s.render.film_transparent, s.camera, s.render.image_settings.color_depth, s.eevee.taa_render_samples)
    for o in hero_objs: o.hide_render = True
    nt = ground.active_material.node_tree
    em = nt.nodes.new('ShaderNodeEmission'); out = nt.nodes['Material Output']
    prev = out.inputs['Surface'].links[0].from_socket
    s2r = nt.nodes['Shader to RGB']
    sc = math_(nt, 'MULTIPLY', nt.nodes['RGB to BW'], 0.1)
    link(nt, sc, em.inputs['Color']); link(nt, em, out.inputs['Surface'])
    c = obj('CalCam', bpy.data.cameras.new('cal'), (0.5, 0.5, 8)); s.camera = c
    c.data.type = 'ORTHO'; c.data.ortho_scale = 0.5
    s.render.resolution_x = s.render.resolution_y = 8
    s.view_settings.view_transform = 'Raw'; s.render.film_transparent = False
    s.render.image_settings.color_depth = '16'; s.eevee.taa_render_samples = 4
    f = os.path.join(P['out'], 'cal.png'); s.render.filepath = f
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f); im.colorspace_settings.name = 'Non-Color'
    px = list(im.pixels); v = sum(px[0::4]) / (len(px) / 4) * 10
    link(nt, prev, out.inputs['Surface'])
    for o in hero_objs: o.hide_render = False
    bpy.data.objects.remove(c)
    (s.render.resolution_x, s.render.resolution_y, s.render.filepath, s.view_settings.view_transform,
     s.render.film_transparent, s.camera, s.render.image_settings.color_depth, s.eevee.taa_render_samples) = keep
    print(f'[recipes] ground unshadowed level {v:.4f}')
    return max(v, 1e-4)


def hero_material(P, kind=None):
    kind = kind or opt(P, 'material', LOOK_MAT[P['look_id']])
    if kind == 'candy': return mat_candy(P, 'object', swirl=False)
    if kind == 'gold': return mat_gold(P, 'object')
    if kind == 'marble': return mat_marble(P, 'object')
    if kind == 'chrome':
        m, nt, o = material('Chrome'); link(nt, bsdf(nt, Metallic=1, Roughness=0.08, **{'Base Color': (0.9, 0.9, 0.92, 1)}), o.inputs['Surface']); return m
    return mat_satin(P, P['pal']['accent'] if P['look_id'] == 'clean-explainer' else None)


def font_curve(P, text, size=1.0, extrude=0.1, bevel=0.02, align_y='BOTTOM_BASELINE'):
    cu = bpy.data.curves.new('Txt', 'FONT')
    cu.body = text
    path = opt(P, 'font', os.path.join(os.environ.get('WINDIR', r'C:\Windows'), 'Fonts', FONTS[P['look_id']]))
    cu.font = bpy.data.fonts.load(path)
    cu.size, cu.extrude, cu.bevel_depth, cu.bevel_resolution = size, extrude, bevel, 5
    cu.align_x, cu.align_y = 'CENTER', align_y
    cu.space_character = 1.04
    return cu


def eval_dims(o):
    bpy.context.view_layer.update()
    return o.dimensions.copy()


def r_text3d(P):
    s = setup(P, EEVEE, transparent=True)
    cu = font_curve(P, opt(P, 'text', 'POP'), extrude=0.14, bevel=0.028)
    t = obj('Text', cu, rot=(math.radians(90), 0, 0))
    assign(t, hero_material(P))
    d = eval_dims(t)
    return hero_finish(P, [t], (0, 0, d.y * 0.5), (d.x, d.y))


def r_letter_tile(P):
    s = setup(P, EEVEE, transparent=True)
    look = P['look_id']
    tile = rounded_cube(1.0, 0.16, 8); tile.name = 'Tile'
    tile.scale = (1, 0.32, 1); tile.location = (0, 0, 0.5)
    bv = tile.modifiers['Bevel']; bv.width = 0.14
    tile_m = {'word-pop-candy': lambda: mat_candy(P, 'object', swirl=False, color=mixc(P['pal']['surface'], P['pal']['bg'], 0.25)),
              'noir-gold': lambda: mat_marble(P, 'object'),
              'clean-explainer': lambda: mat_satin(P)}[look]()
    assign(tile, tile_m)
    cu = font_curve(P, opt(P, 'letter', 'W')[:1], size=0.66, extrude=0.03, bevel=0.012, align_y='CENTER')
    let = obj('Letter', cu, (0, -0.16 - 0.025, 0.5), (math.radians(90), 0, 0))
    lm = {'word-pop-candy': lambda: mat_candy(P, 'object', swirl=False, color=P['pal']['mid']),
          'noir-gold': lambda: mat_gold(P, 'object'),
          'clean-explainer': lambda: mat_satin(P, P['pal']['accent'])}[look]()
    assign(let, lm)
    tile.rotation_euler.z = let.rotation_euler.z = 0
    return hero_finish(P, [tile, let], (0, 0, 0.5), (1.1, 1.1), cam_az=-24, el=14)


def r_product(P):
    s = setup(P, EEVEE, transparent=True)
    look = P['look_id']
    ped = obj('Pedestal', mesh_prim('cylinder', vertices=96, radius=0.75, depth=0.36), (0, 0, 0.18))
    bv = ped.modifiers.new('B', 'BEVEL'); bv.width = 0.02; bv.segments = 4; bv.limit_method = 'ANGLE'
    smooth(ped); assign(ped, mat_marble(P, 'object') if look != 'word-pop-candy' else mat_candy(P, 'object', swirl=False, color=P['pal']['surface']))
    body = obj('Jar', mesh_prim('cylinder', vertices=96, radius=0.3, depth=0.44), (0, 0, 0.36 + 0.22))
    bv = body.modifiers.new('B', 'BEVEL'); bv.width = 0.07; bv.segments = 8; bv.limit_method = 'ANGLE'
    smooth(body); assign(body, mat_candy(P, 'object', swirl=False, color=P['pal']['mid'] if look == 'word-pop-candy' else darkest(P['pal'], ('ink', 'mid'))))
    cap = obj('Cap', mesh_prim('cylinder', vertices=96, radius=0.305, depth=0.15), (0, 0, 0.36 + 0.44 + 0.075))
    bv = cap.modifiers.new('B', 'BEVEL'); bv.width = 0.03; bv.segments = 6; bv.limit_method = 'ANGLE'
    smooth(cap); assign(cap, mat_gold(P, 'object'))
    return hero_finish(P, [ped, body, cap], (0, 0, 0.5), (1.6, 1.05), cam_az=-20, el=9)


# =====================================================================================================================
# 5. Utility: depth pass (any still/plate/hero recipe with --depth). Disparity-style 16-bit map, near = white.
# =====================================================================================================================
def depth_material(near, far):
    m, nt, o = material('Depth')
    cd = nt.nodes.new('ShaderNodeCameraData')
    inv = math_(nt, 'DIVIDE', 1.0, cd.outputs['View Z Depth'])
    d = node(nt, 'ShaderNodeMapRange', **{'From Min': 1 / far, 'From Max': 1 / near}); link(nt, inv, d.inputs['Value'])
    e = node(nt, 'ShaderNodeEmission'); cmb = nt.nodes.new('ShaderNodeCombineColor')
    for i in range(3): link(nt, d, cmb.inputs[i])
    link(nt, cmb, e.inputs['Color']); link(nt, e, o.inputs['Surface'])
    return m


def render_depth(P, near, far, outdir, still):
    s = bpy.context.scene
    for o in s.objects:
        if o.get('no_depth') or o.name == 'Ground': o.hide_render = True
    vl = bpy.context.view_layer
    vl.material_override = depth_material(near, far)
    w = bpy.data.worlds.new('Black'); w.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)
    vl.world_override = w
    s.render.engine = EEVEE
    s.eevee.taa_render_samples = 8
    s.eevee.use_raytracing = False
    s.view_settings.view_transform = 'Raw'
    s.render.film_transparent = False
    if s.camera.data.dof.use_dof: s.camera.data.dof.use_dof = False
    s.render.image_settings.color_mode = 'BW'; s.render.image_settings.color_depth = '16'
    if still:
        s.render.filepath = os.path.join(outdir, 'depth.png'); bpy.ops.render.render(write_still=True)
    else:
        os.makedirs(os.path.join(outdir, 'depth'), exist_ok=True)
        s.render.filepath = os.path.join(outdir, 'depth', 'd_####'); bpy.ops.render.render(animation=True)


# =====================================================================================================================
RECIPES = {
    # name: (family, fn, options help)
    'paper': ('texture', r_tex('paper'), 'tone=surface|bg|mid|accent|ink, light_el'),
    'brushed-gold': ('texture', r_tex('gold'), 'light_el'),
    'dark-marble': ('texture', r_tex('marble'), 'light_el'),
    'fabric': ('texture', r_tex('fabric'), 'tone=mid|..., threads=120 (2/2 twill)'),
    'candy-plastic': ('texture', r_tex('candy'), 'tone=mid|accent|..., pattern=domes|swirl|plain, domes=9'),
    'studio-sweep': ('plate', r_studio_sweep, 'tone=bg|surface|mid'),
    'light-shafts': ('plate', r_light_shafts, 'haze=0.05, light=9'),
    'depth-field': ('plate', r_depth_field, 'rig, count=38, focus=11, fstop=1.0, lens=70'),
    'dust-motes': ('overlay', r_dust, 'count=360, fstop=1.4, beam=0.7, shaft=0.07'),
    'bokeh': ('overlay', r_bokeh, 'count=46, intensity=1'),
    'light-leak': ('overlay', r_light_leak, 'intensity=1 (sweeps once over the clip)'),
    'steam': ('overlay', r_steam, 'kind=steam|smoke, density=5, speed=0.55'),
    'text-3d': ('hero', r_text3d, 'text=POP, font=<ttf>, material=candy|gold|satin|chrome|marble, rig, fstop'),
    'letter-tile': ('hero', r_letter_tile, 'letter=W, rig'),
    'product-pedestal': ('hero', r_product, 'rig'),
}


def main():
    argv = sys.argv[sys.argv.index('--') + 1:]
    if argv[0] == '--list':
        print(json.dumps({k: {'family': v[0], 'options': v[2]} for k, v in RECIPES.items()}))
        return
    P = json.load(open(argv[0], encoding='utf8'))
    if P['recipe'] not in RECIPES:
        raise SystemExit(f"unknown recipe {P['recipe']}; one of {list(RECIPES)}")
    P['pal'] = {k: lin(v) for k, v in P['palette'].items()}
    random.seed(P['seed'])
    t0 = time.time()
    reset()
    fam, fn, _ = RECIPES[P['recipe']]
    if fam == 'texture':
        P['res'] = P['tex_res']
    res = fn(P)
    s = bpy.context.scene
    still = s.frame_end == s.frame_start
    out = P['out']
    if still:
        s.render.filepath = os.path.join(out, 'still.png'); bpy.ops.render.render(write_still=True)
    else:
        os.makedirs(os.path.join(out, 'frames'), exist_ok=True)
        s.render.filepath = os.path.join(out, 'frames', 'f_####'); bpy.ops.render.render(animation=True)
    t1 = time.time()
    if P.get('depth') and 'depth_range' in res:
        near, far = res['depth_range']
        render_depth(P, near, far, out, still)
    res.update({'still': still, 'family': fam, 'engine': s.render.engine if not P.get('depth') else res.get('engine'),
                'render_s': round(t1 - t0, 1), 'total_s': round(time.time() - t0, 1)})
    res['engine'] = CYCLES if fam == 'texture' else EEVEE
    json.dump(res, open(os.path.join(out, 'result.json'), 'w'))
    print(f"[recipes] done {P['recipe']} in {res['total_s']} s")


main()
