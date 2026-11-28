"""Glasswork, Blender rebuild: hand-blown glassware on a slab of dark polished stone in front of a soft amber glow.
A tumbler, a goblet and a carafe fill one after another from thin pours (ruby, amber, bottle-green). Real
transmission glass (IOR 1.5) with liquids of IOR 1.33 that take their colour from volume absorption, lit from
behind so the colour glows through. Light through each liquid throws a coloured caustic pool forward onto the
stone. Dark ground on purpose. Same scene, timing and camera move as ../glasswork.html (lens widened slightly and the
target drifts a little left so the tumbler is never cropped at the end)."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import *
import bmesh

DUR = 4.6
WALL = 0.028
SEGS = 96


def B(x, y, z):
    """three.js (Y up, +Z toward camera) to Blender (Z up, -Y toward camera)."""
    return (x, -z, y)


# radius profiles r(y) per vessel (local height from its own base), as in the three.js page
def r_tumbler(y): return 0.42 + 0.08 * (y / 1.25)
def r_goblet(y): return max(0.05, 0.5 * math.pow(math.sin(min(1.0, (y + 0.04) / 0.62) * math.pi / 2), 0.55) * (1 - 0.14 * max(0.0, (y - 0.62) / 0.38)))
def r_carafe(y):
    if y > 1.9: return 0.13 + (y - 1.9) * 0.4
    if y > 1.25: return 0.13
    return max(0.13, 0.62 * math.sqrt(max(0.0, 1 - ((y - 0.62) / 0.68) ** 2)))


PROFILES = {
    'tumbler': dict(top=1.25, floor=0.2, r=r_tumbler, n=30),
    'goblet': dict(top=1.0, floor=0.06, r=r_goblet, n=48),
    'carafe': dict(top=2.05, floor=0.08, r=r_carafe, n=90),
}


# ---------------------------------------------------------------- geometry
def ring_coords(prof, segs=SEGS):
    """Vertex coordinates of a revolved profile, in the same order revolve() creates them."""
    out = []
    for r, z in prof:
        if r < 1e-4:
            out.append((0.0, 0.0, z))
        else:
            for i in range(segs):
                a = 2 * math.pi * i / segs
                out.append((r * math.cos(a), r * math.sin(a), z))
    return out


def revolve(name, prof, mat=None, segs=SEGS):
    """Closed surface of revolution; profile points with r=0 become poles (no slivers, clean normals)."""
    bm = bmesh.new(); rows = []
    for r, z in prof:
        if r < 1e-4:
            rows.append([bm.verts.new((0.0, 0.0, z))])
        else:
            rows.append([bm.verts.new((r * math.cos(2 * math.pi * i / segs), r * math.sin(2 * math.pi * i / segs), z)) for i in range(segs)])
    for a, b in zip(rows, rows[1:]):
        if len(a) == 1 and len(b) == 1: continue
        for i in range(segs):
            j = (i + 1) % segs
            if len(a) == 1: bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1: bm.faces.new((a[i], a[j], b[0]))
            else: bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_from_bm(name, bm, mat)


def arc(cx, cy, R, a0, a1, n):
    return [(cx + R * math.cos(a0 + (a1 - a0) * i / n), cy + R * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def glass_profile(kind):
    """Outer wall up, rounded rim, inner wall down to the floor: one closed solid of glass."""
    P = PROFILES[kind]; r, top, floor, n = P['r'], P['top'], P['floor'], P['n']
    pts = [(0.0, 0.0)]
    if kind == 'goblet':
        # foot, stem and bowl blown as one piece; the bowl sits on the stem at height 0.82
        pts += [(0.37, 0.0), (0.395, 0.004), (0.41, 0.014), (0.40, 0.024), (0.30, 0.036), (0.16, 0.05), (0.085, 0.068),
                (0.052, 0.10), (0.042, 0.30), (0.036, 0.62), (0.040, 0.74), (0.058, 0.79), (0.10, 0.815)]
        base = 0.82
        ys = [0.012 + (top - WALL / 2 - 0.012) * i / n for i in range(n + 1)]
        pts += [(r(y), base + y) for y in ys]
    else:
        base = 0.0
        r0 = r(0.0)
        pts += [(r0 - 0.014, 0.0), (r0 - 0.004, 0.004), (r0, 0.014)]
        ys = [0.02 + (top - WALL / 2 - 0.02) * i / n for i in range(n + 1)]
        pts += [(r(y), y) for y in ys]
    # rounded rim
    rt = r(top - WALL / 2)
    pts += arc(rt - WALL / 2, base + top - WALL / 2, WALL / 2, 0.15, math.pi - 0.15, 8)[1:-1]
    # inner wall down
    fi = 0.035
    ys = [top - WALL / 2 - (top - WALL / 2 - floor - fi) * i / n for i in range(n + 1)]
    pts += [(r(y) - WALL, base + y) for y in ys]
    ri = r(floor) - WALL
    pts += arc(ri - fi, base + floor + fi, fi, 0.0, -math.pi / 2, 5)[1:]
    pts += [(0.0, base + floor)]
    return pts, base


def liquid_profile(kind, h):
    """Interior solid up to fill height h, pushed 3 mm into the glass so no air sleeve shows, with a meniscus."""
    P = PROFILES[kind]; r, floor = P['r'], P['floor']
    rin = lambda y: max(0.004, r(y) - WALL + 0.003)
    z0 = floor - 0.004; zt = floor + max(0.002, h); N = 26
    pts = [(0.0, z0), (max(0.003, rin(floor) - 0.03), z0)]
    pts += [(rin(z0 + (zt - z0) * i / N), z0 + (zt - z0) * i / N) for i in range(1, N)]
    men = min(0.012, 0.5 * (zt - z0))
    re = rin(zt)
    pts += [(re, zt + men), (max(0.003, re - 0.012), zt + 0.35 * men), (max(0.002, re - 0.04), zt + 0.05 * men), (0.0, zt)]
    return pts


def stream_mesh(name, mat):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=24, radius1=0.016, radius2=0.03, depth=1.0)  # narrows as it falls
    return mesh_from_bm(name, bm, mat)


# ---------------------------------------------------------------- materials
def shadow_clear(m, tint='#ffffff'):
    """Let shadow rays pass (tinted) so light through glass and liquid still reaches the stone."""
    nt = m.node_tree; out = nt.nodes['Material Output']; p = nt.nodes['Principled BSDF']
    lp = nt.nodes.new('ShaderNodeLightPath'); tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    tr.inputs['Color'].default_value = srgb(tint); mx = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(lp.outputs['Is Shadow Ray'], mx.inputs['Fac'])
    nt.links.new(p.outputs['BSDF'], mx.inputs[1]); nt.links.new(tr.outputs['BSDF'], mx.inputs[2])
    nt.links.new(mx.outputs['Shader'], out.inputs['Surface'])
    return m


def liquid_mat(name, absorb, density):
    """absorb: linear RGB that survives the trip through the liquid (saturated, so thin layers stay clear and coloured)."""
    m = material(name, '#ffffff', rough=0.0, trans=1.0, ior=1.333)
    nt = m.node_tree; out = nt.nodes['Material Output']
    va = nt.nodes.new('ShaderNodeVolumeAbsorption')
    va.inputs['Color'].default_value = tuple(absorb) + (1.0,); va.inputs['Density'].default_value = density
    nt.links.new(va.outputs['Volume'], out.inputs['Volume'])
    return shadow_clear(m)


def glow_mat():
    m = bpy.data.materials.new('glow'); m.use_nodes = True; nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != 'OUTPUT_MATERIAL': nt.nodes.remove(n)
    out = nt.nodes['Material Output']
    tc = nt.nodes.new('ShaderNodeTexCoord'); sub = nt.nodes.new('ShaderNodeVectorMath'); sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = (0.0, 0.0, -0.8)
    ln = nt.nodes.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'
    dv = nt.nodes.new('ShaderNodeMath'); dv.operation = 'DIVIDE'; dv.inputs[1].default_value = 8.0
    ramp = nt.nodes.new('ShaderNodeValToRGB'); cr = ramp.color_ramp
    stops = [(0.0, '#ffc070'), (0.1, '#e0702e'), (0.26, '#6a1f36'), (0.5, '#1c0a1a'), (1.0, '#060409')]
    cr.elements[0].position, cr.elements[0].color = stops[0][0], srgb(stops[0][1])
    cr.elements[1].position, cr.elements[1].color = stops[-1][0], srgb(stops[-1][1])
    for pos, c in stops[1:-1]:
        e = cr.elements.new(pos); e.color = srgb(c)
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = 1.25
    nt.links.new(tc.outputs['Object'], sub.inputs[0]); nt.links.new(sub.outputs['Vector'], ln.inputs[0])
    nt.links.new(ln.outputs['Value'], dv.inputs[0]); nt.links.new(dv.outputs['Value'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return m


def stone_mat():
    m = material('stone', '#1c1b21', rough=0.16, metal=0.0)
    nt = m.node_tree; p = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mot = nt.nodes.new('ShaderNodeTexNoise'); mot.inputs['Scale'].default_value = 9.0; mot.inputs['Detail'].default_value = 10
    mr = nt.nodes.new('ShaderNodeValToRGB'); mr.color_ramp.elements[0].color = srgb('#0f0e12'); mr.color_ramp.elements[1].color = srgb('#25232b')
    mr.color_ramp.elements[0].position = 0.35; mr.color_ramp.elements[1].position = 0.65
    vein = nt.nodes.new('ShaderNodeTexNoise'); vein.inputs['Scale'].default_value = 0.55; vein.inputs['Detail'].default_value = 12
    if 'Distortion' in vein.inputs: vein.inputs['Distortion'].default_value = 3.0
    vr = nt.nodes.new('ShaderNodeValToRGB'); e = vr.color_ramp.elements
    e[0].position, e[0].color = 0.485, (0, 0, 0, 1); e[1].position, e[1].color = 0.5, (1, 1, 1, 1)
    e2 = e.new(0.515); e2.color = (0, 0, 0, 1)
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    mix.inputs['B'].default_value = srgb('#6e6878')
    fac = nt.nodes.new('ShaderNodeMath'); fac.operation = 'MULTIPLY'; fac.inputs[1].default_value = 0.18
    nt.links.new(tc.outputs['Object'], mot.inputs['Vector']); nt.links.new(tc.outputs['Object'], vein.inputs['Vector'])
    nt.links.new(mot.outputs['Fac'], mr.inputs['Fac']); nt.links.new(vein.outputs['Fac'], vr.inputs['Fac'])
    nt.links.new(vr.outputs['Color'], fac.inputs[0]); nt.links.new(fac.outputs['Value'], mix.inputs['Factor'])
    nt.links.new(mr.outputs['Color'], mix.inputs['A']); nt.links.new(mix.outputs['Result'], p.inputs['Base Color'])
    rr = nt.nodes.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.05; rr.inputs['To Max'].default_value = 0.14
    nt.links.new(mot.outputs['Fac'], rr.inputs['Value']); nt.links.new(rr.outputs['Result'], p.inputs['Roughness'])
    bn = nt.nodes.new('ShaderNodeTexNoise'); bn.inputs['Scale'].default_value = 140.0
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.04
    nt.links.new(tc.outputs['Object'], bn.inputs['Vector']); nt.links.new(bn.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], p.inputs['Normal'])
    return m


def caustic_spot(name, loc, target, col):
    """A light through the liquid: coloured spot with a rippling caustic network, energy driven by the fill."""
    ob = spot(name, loc, target, col, power=0.0, angle=24, blend=0.8, radius=0.05)
    L = ob.data; w = None
    try:
        L.use_nodes = True; nt = L.node_tree; em = nt.nodes.get('Emission')
        tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ')
        dx = nt.nodes.new('ShaderNodeMath'); dx.operation = 'DIVIDE'
        dy = nt.nodes.new('ShaderNodeMath'); dy.operation = 'DIVIDE'
        cb = nt.nodes.new('ShaderNodeCombineXYZ')
        vo = nt.nodes.new('ShaderNodeTexVoronoi'); vo.voronoi_dimensions = '4D'; vo.feature = 'DISTANCE_TO_EDGE'
        vo.inputs['Scale'].default_value = 7.0
        rp = nt.nodes.new('ShaderNodeValToRGB'); e = rp.color_ramp.elements
        e[0].position, e[0].color = 0.0, (5.0, 5.0, 5.0, 1); e[1].position, e[1].color = 0.08, (0.4, 0.4, 0.4, 1)
        nt.links.new(tc.outputs['Normal'], sp.inputs['Vector'])
        nt.links.new(sp.outputs['X'], dx.inputs[0]); nt.links.new(sp.outputs['Z'], dx.inputs[1])
        nt.links.new(sp.outputs['Y'], dy.inputs[0]); nt.links.new(sp.outputs['Z'], dy.inputs[1])
        nt.links.new(dx.outputs['Value'], cb.inputs['X']); nt.links.new(dy.outputs['Value'], cb.inputs['Y'])
        nt.links.new(cb.outputs['Vector'], vo.inputs['Vector']); nt.links.new(vo.outputs['Distance'], rp.inputs['Fac'])
        nt.links.new(rp.outputs['Color'], em.inputs['Strength'])
        w = vo.inputs['W']
    except Exception as ex:
        log('caustic gobo unavailable:', ex)
    return ob, w


# ---------------------------------------------------------------- scene
def build(a):
    sc = setup_render(a, world='#08060b', world_strength=1.0, exposure=0.25, look='AgX - Punchy')
    log('look', sc.view_settings.look)
    sc.cycles.max_bounces = 16; sc.cycles.transmission_bounces = 16; sc.cycles.transparent_max_bounces = 16
    sc.cycles.volume_bounces = 0
    try: sc.cycles.blur_glossy = 1.0
    except Exception: pass

    # the soft glow behind: a big emissive card (three: 16x16 at (0, 1.9, -6))
    bm = bmesh.new(); vs = [bm.verts.new((x, 0.0, z)) for (x, z) in ((-8, -8), (8, -8), (8, 8), (-8, 8))]; bm.faces.new(vs)
    glow = mesh_from_bm('glow', bm, glow_mat(), smooth_shade=False); glow.location = B(0, 1.9, -6)
    glow.visible_shadow = False

    # dark polished stone slab (three: 12 x 0.5 x 16 at (0, -0.25, 3))
    box('slab', (12.0, 16.0, 0.5), B(0, -0.25, 3), stone_mat(), bevel=0.01, segs=2)

    glass = shadow_clear(material('glass', '#ffffff', rough=0.0, trans=1.0, ior=1.5))
    defs = [
        dict(kind='tumbler', x=-0.78, z=0.55, col='#b3122a', card=4.5, ab=(0.9, 0.1, 0.33), dens=7.0, t0=0.25, t1=1.75, fill=0.78),
        dict(kind='carafe', x=0.12, z=-0.75, col='#1f8a3a', card=2.6, ab=(0.1, 0.75, 0.2), dens=4.5, t0=2.55, t1=4.2, fill=0.62),
        dict(kind='goblet', x=0.86, z=0.35, col='#e08a12', card=1.5, ab=(0.99, 0.7, 0.04), dens=5.0, t0=1.4, t1=2.9, fill=0.72),
    ]
    vessels = []
    for i, d in enumerate(defs):
        loc = B(d['x'], 0, d['z'])
        prof, base = glass_profile(d['kind'])
        g = revolve('glass_' + d['kind'], prof, glass); g.location = loc
        lm = liquid_mat('liq_' + d['kind'], d['ab'], d['dens'])
        liq = revolve('liquid_' + d['kind'], liquid_profile(d['kind'], 0.002), lm); liq.location = (loc[0], loc[1], loc[2] + base)
        sm = shadow_clear(material('stream_' + d['kind'], d['col'], rough=0.02, trans=1.0, ior=1.333), d['col'])
        st = stream_mesh('stream_' + d['kind'], sm)
        # caustic pool: a steep coloured spot with a rippling gobo lands on the stone just in front of the vessel
        P = PROFILES[d['kind']]
        pool = (loc[0], loc[1] - 0.8, 0.0)
        cs, w = caustic_spot('caustic_' + d['kind'], (pool[0], pool[1] + 0.55, 3.6), pool, d['col'])
        cs.scale = (0.85, 1.6, 1.0)
        # backlight card: a hidden softbox behind the liquid, seen only through the refraction (drinks-photo trick)
        rmax = max(P['r'](P['floor'] + (P['top'] - P['floor']) * j / 20) for j in range(21))
        card = area('back_' + d['kind'], 2 * rmax * 0.9, (loc[0], loc[1] + 1.1, 1.0), (loc[0] * 0.3, -10.3, 1.0), '#fff8f0', power=0.0, size_y=0.5)
        card.visible_camera = False; card.visible_glossy = False
        vessels.append(dict(d=d, P=P, base=base, loc=loc, liq=liq, st=st, cs=cs, w=w, i=i, card=card))

    # lights: warm back light through the glass, cool side key, two tall strips for the glass highlights
    sun = bpy.data.lights.new('back', 'SUN'); sun.color = srgb('#ffc58a')[:3]; sun.energy = 2.2; sun.angle = math.radians(4)
    so = link(bpy.data.objects.new('back', sun)); so.location = B(0.5, 9, -3); aim(so, (0, 0, 0))
    spot('key', B(-4, 5, 3), B(0, 0.5, 0), '#dfe8ff', power=1400, angle=46, blend=0.7, radius=0.3)
    area('stripL', 1.2, B(-4, 2, 2), B(0, 1, 0), '#ffffff', power=320, size_y=6.0)
    area('stripR', 1.0, B(4, 2.5, -1), B(0, 1, 0), '#ffe2b8', power=260, size_y=6.0)

    cam = camera(lens=63, dof_target=True, fstop=5.6)
    return dict(vessels=vessels, cam=cam)


def pose(t, c):
    k = smooth(t / DUR)
    ang, R = -0.3 + 0.44 * k, 10.6 - 1.0 * k
    set_camera(c['cam'], B(math.sin(ang) * R, 0.95 + 0.15 * k, math.cos(ang) * R), B(-0.1 * k, 1.05, 0), focus=B(0, 0.8, 0))
    for v in c['vessels']:
        d, P, i = v['d'], v['P'], v['i']
        f = smooth(seg(t, d['t0'], d['t1'])) * d['fill']
        h = max(0.002, f * (P['top'] - P['floor']))
        me = v['liq'].data
        me.vertices.foreach_set('co', [x for p in ring_coords(liquid_profile(d['kind'], h)) for x in p]); me.update()
        v['liq'].hide_render = f <= 0.0
        # pour stream: falls from out of frame to the surface while pouring
        surf = v['base'] + P['floor'] + h
        topY = 6.0
        lead = ease_out(seg(t, d['t0'] - 0.15, d['t0'] + 0.1)); tail = seg(t, d['t1'] - 0.1, d['t1'] + 0.05) ** 3
        y0 = topY - (topY - surf) * lead; y1 = topY - (topY - surf) * tail
        pouring = d['t0'] - 0.15 < t < d['t1'] + 0.05 and y1 - y0 > 0.01
        st = v['st']; st.hide_render = not pouring
        st.scale = (1, 1, max(0.001, y1 - y0))
        st.location = (v['loc'][0] + 0.04 * math.sin(t * 7 + i), v['loc'][1], (y0 + y1) / 2)
        # caustic pool grows with the fill
        v['cs'].data.energy = 40000.0 * (f / d['fill'])
        cd = v['card']; cd.data.size_y = max(0.05, h * 1.1); cd.location.z = v['base'] + P['floor'] + h / 2
        cd.data.energy = 0.0 if f <= 0 else d['card'] * cd.data.size * cd.data.size_y
        if v['w'] is not None: v['w'].default_value = t * 0.35 + i * 3.1


run(build, pose, DUR)
