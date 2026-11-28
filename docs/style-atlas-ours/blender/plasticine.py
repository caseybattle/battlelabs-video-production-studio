"""Plasticine, Blender rebuild: a stop-motion diorama in real modelling clay. A lumpy red house sits pressed into a
green clay hill, a rolled clay sun with snake rays and a squashed cloud are pressed onto a sky-blue clay wall,
chunky clay letters spell BUILD and pop in one by one, and a stack of clay coins grows one coin at a time beside the
house. Everything is soft matte clay with subsurface glow, lumps, dents and fingerprint whorls. The pose only
changes on twos (every 2 frames at 30 fps) with a tiny deterministic jitter, like real stop motion.
Same scene as ../plasticine.html, with the falling coins kept clear of the sun."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import *
import bmesh
from mathutils import Vector

DUR = 4.8


def rnd(s):  # same hash as _lib/clip.js rand()
    x = math.sin(s * 127.1 + 311.7) * 43758.5453
    return x - math.floor(x)


def B(x, y, z):  # three.js (y up, z to camera) -> Blender (z up, -y to camera)
    return (x, -z, y)


# ---------------------------------------------------------------- clay material: matte, soft subsurface, prints
def clay(name, col, seed=0.0, print_amt=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links.new
    p = N['Principled BSDF']
    def setin(k, v):
        if k in p.inputs: p.inputs[k].default_value = v
    setin('Base Color', srgb(col)); setin('Roughness', 0.68)
    setin('Subsurface Weight', 0.3); setin('Subsurface Radius', (1.0, 0.85, 0.7)); setin('Subsurface Scale', 0.02)
    setin('Specular IOR Level', 0.32); setin('Sheen Weight', 0.05); setin('Sheen Roughness', 0.6)

    tc = N.new('ShaderNodeTexCoord')
    mp = N.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (seed * 1.7, seed * 0.9, seed * 2.3)
    L(tc.outputs['Object'], mp.inputs['Vector'])
    # wobble the coordinates so the whorls are irregular, like real prints
    wob = N.new('ShaderNodeTexNoise'); wob.inputs['Scale'].default_value = 5.0
    L(mp.outputs['Vector'], wob.inputs['Vector'])
    dist = N.new('ShaderNodeVectorMath'); dist.operation = 'MULTIPLY_ADD'
    L(wob.outputs['Color'], dist.inputs[0]); dist.inputs[1].default_value = (0.11, 0.11, 0.11)
    L(mp.outputs['Vector'], dist.inputs[2])
    # fingerprint whorls: concentric ridges around voronoi feature points, only on some cells
    vor = N.new('ShaderNodeTexVoronoi'); vor.inputs['Scale'].default_value = 2.6
    L(dist.outputs['Vector'], vor.inputs['Vector'])
    k = N.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = 100.0  # voronoi distance is in cell units
    L(vor.outputs['Distance'], k.inputs[0])
    ring = N.new('ShaderNodeMath'); ring.operation = 'SINE'; L(k.outputs[0], ring.inputs[0])
    fall = N.new('ShaderNodeMapRange'); fall.interpolation_type = 'SMOOTHSTEP'
    fall.inputs['From Min'].default_value = 0.22; fall.inputs['From Max'].default_value = 0.42
    fall.inputs['To Min'].default_value = 1.0; fall.inputs['To Max'].default_value = 0.0
    L(vor.outputs['Distance'], fall.inputs['Value'])
    sep = N.new('ShaderNodeSeparateColor'); L(vor.outputs['Color'], sep.inputs['Color'])
    on = N.new('ShaderNodeMath'); on.operation = 'GREATER_THAN'; on.inputs[1].default_value = 0.55
    L(sep.outputs[0], on.inputs[0])
    pr = N.new('ShaderNodeMath'); pr.operation = 'MULTIPLY'; L(ring.outputs[0], pr.inputs[0]); L(fall.outputs[0], pr.inputs[1])
    brk = N.new('ShaderNodeTexNoise'); brk.inputs['Scale'].default_value = 9.0; L(mp.outputs['Vector'], brk.inputs['Vector'])
    brm = N.new('ShaderNodeMapRange'); brm.inputs['From Min'].default_value = 0.42; brm.inputs['From Max'].default_value = 0.6
    L(brk.outputs['Fac'], brm.inputs['Value'])
    on2 = N.new('ShaderNodeMath'); on2.operation = 'MULTIPLY'; L(on.outputs[0], on2.inputs[0]); L(brm.outputs[0], on2.inputs[1])
    pr2 = N.new('ShaderNodeMath'); pr2.operation = 'MULTIPLY'; L(pr.outputs[0], pr2.inputs[0]); L(on2.outputs[0], pr2.inputs[1])
    pr3 = N.new('ShaderNodeMath'); pr3.operation = 'MULTIPLY'; pr3.inputs[1].default_value = 0.32 * print_amt
    L(pr2.outputs[0], pr3.inputs[0])
    # dents and pits: thumb presses and tool dabs
    dent = N.new('ShaderNodeTexNoise'); dent.inputs['Scale'].default_value = 7.0
    if 'Detail' in dent.inputs: dent.inputs['Detail'].default_value = 3.0
    L(mp.outputs['Vector'], dent.inputs['Vector'])
    pit = N.new('ShaderNodeTexNoise'); pit.inputs['Scale'].default_value = 38.0
    if 'Detail' in pit.inputs: pit.inputs['Detail'].default_value = 2.0
    L(mp.outputs['Vector'], pit.inputs['Vector'])
    h1 = N.new('ShaderNodeMath'); h1.operation = 'MULTIPLY_ADD'
    L(dent.outputs['Fac'], h1.inputs[0]); h1.inputs[1].default_value = 0.6; L(pr3.outputs[0], h1.inputs[2])
    h2 = N.new('ShaderNodeMath'); h2.operation = 'MULTIPLY_ADD'
    L(pit.outputs['Fac'], h2.inputs[0]); h2.inputs[1].default_value = 0.25; L(h1.outputs[0], h2.inputs[2])
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.55
    if 'Distance' in bump.inputs: bump.inputs['Distance'].default_value = 0.012
    L(h2.outputs[0], bump.inputs['Height']); L(bump.outputs['Normal'], p.inputs['Normal'])
    # a touch of colour variation, darker in the dents, like handled clay
    var = N.new('ShaderNodeMix'); var.data_type = 'RGBA'
    a_in = [s for s in var.inputs if s.type == 'RGBA']
    var.inputs[0].default_value = 0.0
    fac = N.new('ShaderNodeMath'); fac.operation = 'MULTIPLY'; fac.inputs[1].default_value = 0.22
    L(dent.outputs['Fac'], fac.inputs[0]); L(fac.outputs[0], var.inputs[0])
    a_in[0].default_value = srgb(col)
    dk = srgb(col); a_in[1].default_value = (dk[0] * 0.55, dk[1] * 0.55, dk[2] * 0.55, 1.0)
    L([s for s in var.outputs if s.type == 'RGBA'][0], p.inputs['Base Color'])
    return m


# ---------------------------------------------------------------- clay geometry
_tex = []


def lump_tex(size, seed):
    tx = bpy.data.textures.new('lump%d' % len(_tex), 'CLOUDS')
    tx.noise_scale = size * (0.8 + 0.4 * rnd(seed * 3.1)); tx.noise_depth = 2
    tx.noise_basis = ('BLENDER_ORIGINAL', 'ORIGINAL_PERLIN', 'IMPROVED_PERLIN')[int(seed) % 3]
    _tex.append(tx); return tx


def clayify(ob, amp, size=0.35, voxel=None, soften=0, seed=0, subsurf=0):
    if voxel:
        md = ob.modifiers.new('remesh', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = voxel
        if hasattr(md, 'use_smooth_shade'): md.use_smooth_shade = True
    if subsurf:
        md = ob.modifiers.new('sub', 'SUBSURF'); md.levels = md.render_levels = subsurf
    if soften:
        md = ob.modifiers.new('soften', 'SMOOTH'); md.factor = 0.6; md.iterations = soften
    if amp:
        md = ob.modifiers.new('lumps', 'DISPLACE'); md.texture = lump_tex(size, seed)
        md.strength = amp * 4.0; md.mid_level = 0.5; md.texture_coords = 'LOCAL'
    if ob.type == 'MESH':
        for f in ob.data.polygons: f.use_smooth = True
    return ob


def bm_box(sx, sy, sz):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
    return bm


def bm_sphere(r, u=48, v=24):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
    return bm


def bm_capsule(r, length, u=16, v=12):
    bm = bm_sphere(r, u, v)
    for vt in bm.verts:
        vt.co.z += length / 2 if vt.co.z >= 0 else -length / 2
    return bm


def bm_cylinder(r, h, segs=48):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r, depth=h)
    return bm


def bm_prism(w, h, d):
    """Triangular prism: triangle (base w, height h) in XZ, extruded d along Y. Base at z=0."""
    bm = bmesh.new(); vs = []
    for y in (-d / 2, d / 2):
        vs.append([bm.verts.new((-w / 2, y, 0)), bm.verts.new((w / 2, y, 0)), bm.verts.new((0, y, h))])
    a, b = vs
    bm.faces.new((a[0], a[2], a[1])); bm.faces.new((b[0], b[1], b[2]))
    for i in range(3):
        j = (i + 1) % 3
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def bake_text(name, ch, size, fnt, extrude, bevel):
    cu = bpy.data.curves.new(name, 'FONT'); cu.body = ch; cu.size = size
    cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = extrude; cu.bevel_depth = bevel
    cu.bevel_resolution = 3; cu.resolution_u = 6
    if fnt: cu.font = fnt
    tmp = link(bpy.data.objects.new(name + '_tmp', cu))
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp); bpy.data.curves.remove(cu)
    # centre the glyph on its own bounds so it pops from its middle
    if len(me.vertices):
        xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]
        cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
        for v in me.vertices: v.co.x -= cx; v.co.y -= cy
        w = max(xs) - min(xs)
    else:
        w = size * 0.6
    ob = link(bpy.data.objects.new(name, me))
    return ob, w


# ---------------------------------------------------------------- scene
HILL_C = -3.577  # hill centre height, chosen so the house and the coin stack rest pressed into its surface


def hill_top(x, z3):
    """Surface height of the big hill ellipsoid at three.js (x, z)."""
    u = ((x + 0.3) / 4.48) ** 2 + ((z3 + 0.4) / 1.96) ** 2
    return HILL_C + 2.8 * math.sqrt(max(0.0, 1 - u))


def build(a):
    setup_render(a, world='#cfe4ff', world_strength=0.22)
    sc = bpy.context.scene
    # Khronos PBR Neutral keeps the toy colours saturated (AgX washes them towards pastel); AgX Punchy as fallback
    try:
        sc.view_settings.view_transform = 'Khronos PBR Neutral'
    except Exception:
        try: sc.view_settings.look = 'AgX - Punchy'
        except Exception: pass
    sc.view_settings.exposure = -0.9
    props = []  # [obj, base_loc, base_rot] for stop-motion jitter

    def prop(ob):
        props.append([ob, Vector(ob.location), Vector(ob.rotation_euler)]); return ob

    # sky wall: a slab of blue clay, smeared flat by hand
    bm = bmesh.new(); nx, nz = 140, 180; X0, X1, Z0, Z1, Y = -3.5, 3.5, -4.1, 4.9, 1.45
    grid = [[bm.verts.new((X0 + (X1 - X0) * i / nx, Y, Z0 + (Z1 - Z0) * j / nz)) for i in range(nx + 1)] for j in range(nz + 1)]
    for j in range(nz):
        for i in range(nx):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    wall = mesh_from_bm('wall', bm, clay('c_wall', '#4fa3e3', 2.0))
    clayify(wall, 0.05, size=0.9, seed=2)

    # green clay hills
    hill = mesh_from_bm('hill', bm_sphere(2.8, 96, 48), clay('c_hill', '#58b947', 7.0))
    hill.location = (-0.3, 0.4, HILL_C); hill.scale = (1.6, 0.7, 1.0)
    clayify(hill, 0.06, size=0.8, seed=7, subsurf=1)
    hill2 = mesh_from_bm('hill2', bm_sphere(1.6, 72, 36), clay('c_hill2', '#3f9a3a', 9.0))
    hill2.location = (1.9, 0.9, -3.15); hill2.scale = (1.3, 0.6, 1.0)
    clayify(hill2, 0.05, size=0.6, seed=9, subsurf=1)

    # the house, pressed into the hill
    house = bpy.data.objects.new('house', None); link(house)
    house.location = B(-0.55, -1.0, 0.25); house.rotation_euler = (0, 0, 0.35)

    def part(name, bm, col, loc, seed, amp=0.016, voxel=0.012, soften=8, size=0.3, parent=house):
        ob = mesh_from_bm(name, bm, clay('c_' + name, col, seed))
        ob.location = loc; ob.parent = parent
        clayify(ob, amp, size=size, voxel=voxel, soften=soften, seed=seed)
        return prop(ob)

    part('walls', bm_box(1.0, 0.85, 0.8), '#ef4a3c', (0, 0, 0.4), 11, amp=0.018, voxel=0.014, soften=10)
    part('roof', bm_prism(1.42, 0.66, 1.05), '#ffc93c', (0, 0, 0.78), 12, amp=0.02, voxel=0.014, soften=8)
    part('door', bm_box(0.26, 0.09, 0.42), '#3e64d8', (-0.18, -0.43, 0.22), 13, amp=0.008, voxel=0.01, soften=6)
    part('window', bm_box(0.26, 0.08, 0.24), '#bfe8ff', (0.24, -0.43, 0.5), 14, amp=0.006, voxel=0.01, soften=6)
    part('knob', bm_sphere(0.036, 16, 10), '#ffd23f', (-0.1, -0.485, 0.2), 15, amp=0.0, voxel=None, soften=0)
    part('chimney', bm_box(0.16, 0.16, 0.36), '#a0522d', (0.28, 0.15, 1.2), 16, amp=0.01, voxel=0.01, soften=6)

    # coins: a stack that grows one coin at a time, resting on the hill to the right of the house
    coins = []
    for i in range(9):
        x3 = 0.95 + (rnd(i) - 0.5) * 0.05; z3 = 0.45 + (rnd(i + 9) - 0.5) * 0.05
        col = '#ffb21e' if i % 3 == 2 else '#ff9f1a'
        ob = mesh_from_bm('coin%d' % i, bm_cylinder(0.3, 0.1, 48), clay('c_coin%d' % i, col, 20 + i, 0.8))
        clayify(ob, 0.01, size=0.25, voxel=0.01, soften=8, seed=20 + i)
        prop(ob)
        rest = hill_top(0.95, 0.45) - 0.04 + 0.05 + 0.1 * i
        coins.append({'ob': ob, 't0': 0.5 + i * 0.42, 'x': x3, 'y': -z3, 'rest': rest, 'rz': rnd(i * 3) * 3})

    # sun: rolled disc and snake rays, no face. Raised and pulled in from the original so the coins never cross it.
    sun = bpy.data.objects.new('sun', None); link(sun)
    sun.location = B(0.85, 1.25, -1.3); sun.scale = (0.75, 0.75, 0.75)
    disc = mesh_from_bm('sun_disc', bm_sphere(0.45, 48, 24), clay('c_sun', '#ffd23f', 31))
    disc.scale = (1.0, 0.55, 1.0); disc.parent = sun
    clayify(disc, 0.022, size=0.25, voxel=0.012, soften=6, seed=31); prop(disc)
    rmat = clay('c_ray', '#ffb21e', 33)
    for i in range(10):
        ang = i / 10 * math.pi * 2
        r = mesh_from_bm('ray%d' % i, bm_capsule(0.06, 0.24), rmat)
        r.parent = sun; r.location = B(math.cos(ang) * 0.68, math.sin(ang) * 0.68, -0.02)
        r.rotation_euler = (0, -(ang - math.pi / 2), 0)
        clayify(r, 0.01, size=0.12, voxel=0.01, soften=5, seed=40 + i); prop(r)

    # cloud: five balls of white clay squashed together onto the wall
    cloud = bpy.data.objects.new('cloud', None); link(cloud)
    cloud.location = B(-0.95, 0.95, -1.25)
    bm = bmesh.new()
    for (x, y, rr) in ((0, 0, 0.32), (0.33, 0.05, 0.26), (-0.33, -0.02, 0.24), (0.12, 0.22, 0.24), (-0.15, 0.18, 0.2)):
        tmp = bm_sphere(rr, 32, 16)
        for v in tmp.verts:
            v.co = Vector((v.co.x + x, v.co.y * 0.5, v.co.z * 0.85 + y))
        me = bpy.data.meshes.new('tmp'); tmp.to_mesh(me); tmp.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)
    cl = mesh_from_bm('cloud_mesh', bm, clay('c_cloud', '#f7f7f2', 50))
    cl.parent = cloud
    clayify(cl, 0.018, size=0.2, voxel=0.012, soften=10, seed=50); prop(cl)

    # chunky clay letters
    fnt = font('arialbd.ttf') or font('ariblk.ttf')
    word, cols = 'BUILD', ['#8e44ef', '#ff5ca8', '#2ec4b6', '#ff7b25', '#3e64d8']
    glyphs = []
    for i, ch in enumerate(word):
        ob, w = bake_text('L_' + ch, ch, 0.84, fnt, 0.07, 0.016)
        ob.data.materials.append(clay('c_L%d' % i, cols[i], 60 + i))
        ob.rotation_euler = (math.pi / 2, 0, 0)
        clayify(ob, 0.006, size=0.12, voxel=0.0055, soften=3, seed=60 + i)
        glyphs.append((ob, w))
    gap = 0.07
    total = sum(w for _, w in glyphs) + gap * (len(glyphs) - 1)
    x = -0.18 - total / 2
    letters = []
    for i, (ob, w) in enumerate(glyphs):
        ob.location = B(x + w / 2, 2.42 + (i % 2) * 0.06, -1.3)
        ob.rotation_euler = (math.pi / 2, -(rnd(i * 7) - 0.5) * 0.18, 0)
        prop(ob); letters.append({'ob': ob, 't0': 0.2 + i * 0.25}); x += w + gap

    # soft warm key from upper left, cool sky fill from the world, pink rim from the right
    area('key', 1.6, B(-3.5, 4.5, 5.0), (0, 0, 0.2), '#fff6ea', power=2800)
    area('rim', 2.0, B(4.0, 2.0, 2.0), (0, 0, 0.3), '#fff0f4', power=420)
    area('fill', 4.0, B(0.5, -0.5, 7.0), (0, 0, 0.0), '#e4f0ff', power=110)

    cam = camera(lens=58.0, dof_target=True, fstop=0.9)
    return {'props': props, 'coins': coins, 'letters': letters, 'sun': sun, 'cloud': cloud, 'cam': cam}


def pose(t0, c):
    # on twos: one pose per two frames at 30 fps, with a tiny deterministic jitter per pose
    step = int(math.floor(t0 * 15 + 1e-6)); t = step / 15.0
    j = lambda i, s: rnd(step * 13.1 + i * 7.7 + s) - 0.5
    for i, (ob, base, rot) in enumerate(c['props']):
        ob.location = (base.x + j(i, 1) * 0.008, base.y, base.z + j(i, 2) * 0.008)
        ob.rotation_euler = (rot.x, rot.y + j(i, 3) * 0.012, rot.z)
    k = smooth(t / DUR)
    cam_pos = B(-0.15 + 0.27 * k + j(99, 1) * 0.01, 0.1 + 0.15 * k, 9.6 - 0.9 * k)
    set_camera(c['cam'], cam_pos, B(0.05, 0.25, 0.0), focus=B(0.1, 0.0, -0.35))
    c['sun'].rotation_euler = (0, t * 0.45, 0)
    c['cloud'].location = B(-1.0 + t * 0.12, 0.95, -1.25)
    for L in c['letters']:
        ob = L['ob']; u = seg(t, L['t0'], L['t0'] + 0.4)
        ob.hide_render = u <= 0
        s = 1 + math.sin(u * math.pi) * 0.25
        ob.scale = (s, s * (1 - 0.15 * math.sin(u * math.pi)), s)  # local y of the glyph is world up
    for i, C in enumerate(c['coins']):
        ob = C['ob']; u = (t - C['t0']) / 0.3
        ob.hide_render = u <= 0
        fall = clamp01(u)
        land = t - C['t0'] - 0.3
        sq = math.sin(land / 0.25 * math.pi) * 0.35 if 0 < land < 0.25 else 0.0
        drop = 0.65 * (1 - fall * fall)
        ob.location = (C['x'] + j(i + 50, 1) * 0.008, C['y'], C['rest'] + drop - sq * 0.05)
        ob.rotation_euler = (0, j(i + 50, 3) * 0.012, C['rz'])
        ob.scale = (1 + sq * 0.5, 1 + sq * 0.5, 1 - sq)


run(build, pose, DUR)
