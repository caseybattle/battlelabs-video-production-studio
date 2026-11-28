"""Puff, Blender rebuild: glossy inflatable vinyl letters in candy colours floating in a bright high-key studio.
Each letter is a real pillow: two sheets welded along the outline (a pinched seam with a flat welded lip and a few
crinkles near the edge) blown up into a dome. Letters start flat and puff up with an overshoot, then bob. A valve
sits on the I, and a beach ball, swim ring and puffy star drift alongside, throwing soft shadows on the sky-blue
sweep. Same words, colours, timing and camera as ../puff.html."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import *
import bmesh
import numpy as np
from mathutils import noise as mnoise, Matrix, Vector

DUR = 4.6
CANDY = ['#ff4f9a', '#ffd23f', '#3ddc97', '#4d8dff', '#ff7a2f', '#a66bff', '#ff4f9a']
SZ = 2.0             # glyph size (Arial Black)
OFF = 0.012          # grow the outline a touch so the strokes are chunky
FLANGE = 0.016       # welded lip beyond the seam


def B(x, y, z):
    """three.js (Y up, +Z toward camera) to Blender (Z up, -Y toward camera)."""
    return (x, -z, y)


def rand(s):
    x = math.sin(s * 127.1 + 311.7) * 43758.5453
    return x - math.floor(x)


def back_out(x, c=2.2):
    if x <= 0: return 0.0
    if x >= 1: return 1.0
    return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2


# ---------------------------------------------------------------- inflatable geometry
def eval_mesh(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    return bpy.data.meshes.new_from_object(ob.evaluated_get(dg))


def outline_segments(me, ztop):
    """2D segments of the outline: top-face edges that border a side wall."""
    bm = bmesh.new(); bm.from_mesh(me); bm.normal_update(); segs = []
    for e in bm.edges:
        a, b = e.verts
        if a.co.z > ztop - 1e-4 and b.co.z > ztop - 1e-4 and any(abs(f.normal.z) < 0.5 for f in e.link_faces):
            segs.append((a.co.x, a.co.y, b.co.x, b.co.y))
    bm.free()
    return np.array(segs, dtype=np.float64)


def dist_to_segments(P, S):
    A, Bv = S[:, 0:2], S[:, 2:4]; AB = Bv - A; L2 = np.maximum((AB ** 2).sum(1), 1e-12)
    out = np.empty(len(P))
    for i0 in range(0, len(P), 2048):
        p = P[i0:i0 + 2048, None, :]
        t = np.clip(((p - A[None]) * AB[None]).sum(2) / L2[None], 0, 1)
        q = A[None] + t[..., None] * AB[None]
        out[i0:i0 + 2048] = np.sqrt(((p - q) ** 2).sum(2)).min(1)
    return out


def pillow(name, src, mat, H=0.15, R=0.12, vox=0.011, seed=0):
    """Inflate a flat outline (font or 2D curve object with fill) into a welded vinyl pillow.
    Front and back domes rise from the outline with a finite slope, so they meet in a pinched seam."""
    T = 0.03
    src.data.extrude = T
    slab = eval_mesh(src)
    S = outline_segments(slab, T)
    tmp = link(bpy.data.objects.new(name + '_tmp', slab))
    md = tmp.modifiers.new('rm', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = vox
    me = eval_mesh(tmp); bpy.data.objects.remove(tmp); bpy.data.meshes.remove(slab)
    n = len(me.vertices)
    co = np.empty(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    nr = np.empty(n * 3); me.vertices.foreach_get('normal', nr); nr = nr.reshape(-1, 3)
    d = dist_to_segments(co[:, :2], S)
    s = np.where(nr[:, 2] >= 0.35, 1.0, np.where(nr[:, 2] <= -0.35, -1.0, 0.0))
    # pressurised membrane: solve lap(u) = -p with u = 0 on the weld (Jacobi on the voxel mesh). Gives a round
    # pillow across every stroke with no ridge on the medial axis and a finite slope (the pinch) at the seam.
    E = np.empty(len(me.edges) * 2, dtype=np.int64); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2)
    deg = np.maximum(np.bincount(E.ravel(), minlength=n), 1).astype(np.float64)
    fixed = (s == 0) | (d < vox * 0.4)
    u = np.tanh(d / R)
    for _ in range(500):
        nb = np.bincount(E[:, 0], weights=u[E[:, 1]], minlength=n) + np.bincount(E[:, 1], weights=u[E[:, 0]], minlength=n)
        u = nb / deg + 0.002; u[fixed] = 0.0
    face = s != 0
    uref = np.percentile(u[face], 90) if face.any() else 1.0
    dome = H * np.minimum(1.25, np.maximum(u, 0) / uref) ** 0.7
    crinkle = np.array([mnoise.noise(Vector((p[0] * 24, p[1] * 24, sg * 7 + seed))) for p, sg in zip(co, s)])
    z = s * (dome + 0.010 * np.exp(-d / 0.03) * crinkle)
    co[:, 2] = z
    me.vertices.foreach_set('co', co.ravel()); me.update()
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=vox * 0.45)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bpy.data.meshes.remove(me)
    ob = mesh_from_bm(name, bm, mat)
    sub = ob.modifiers.new('sub', 'SUBSURF'); sub.levels = 0; sub.render_levels = 1
    return ob


def flange(name, src, mat, grow):
    """The flat welded lip that runs round the seam."""
    src.data.extrude = 0.0035
    src.data.offset = src.data.offset + grow
    me = eval_mesh(src)
    ob = link(bpy.data.objects.new(name, me)); ob.data.materials.clear(); ob.data.materials.append(mat)
    for f in ob.data.polygons: f.use_smooth = False
    return ob


def center_xy(obs):
    """Move mesh data so the first object's outline bbox is centred on the origin; returns (width, height)."""
    vs = np.empty(len(obs[0].data.vertices) * 3); obs[0].data.vertices.foreach_get('co', vs); vs = vs.reshape(-1, 3)
    mn, mx = vs.min(0), vs.max(0); cx, cy = (mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2
    for ob in obs:
        ob.data.transform(Matrix.Translation((-cx, -cy, 0)))
    return mx[0] - mn[0], mx[1] - mn[1]


# ---------------------------------------------------------------- materials
def vinyl(name, col):
    m = material(name, col, rough=0.25, coat=1.0, coat_rough=0.04)
    p = m.node_tree.nodes['Principled BSDF']
    if 'Sheen Tint' in p.inputs: p.inputs['Sheen Tint'].default_value = (1, 1, 1, 1)
    if 'Specular IOR Level' in p.inputs: p.inputs['Specular IOR Level'].default_value = 0.6
    return m


def angle_stripes(name, colors, axis_a, axis_b, seam_axis=None, seam_w=0.012, cap_axis=None, cap=None):
    """Glossy vinyl striped by angle around an axis (beach-ball gores, swim-ring panels) with welded seam grooves."""
    m = vinyl(name, '#ffffff'); nt = m.node_tree; p = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sp.inputs['Vector'])
    at = nt.nodes.new('ShaderNodeMath'); at.operation = 'ARCTAN2'
    nt.links.new(sp.outputs[axis_a], at.inputs[0]); nt.links.new(sp.outputs[axis_b], at.inputs[1])
    fr = nt.nodes.new('ShaderNodeMath'); fr.operation = 'MULTIPLY_ADD'
    fr.inputs[1].default_value = 1 / (2 * math.pi); fr.inputs[2].default_value = 0.5
    nt.links.new(at.outputs['Value'], fr.inputs[0])
    rp = nt.nodes.new('ShaderNodeValToRGB'); cr = rp.color_ramp; cr.interpolation = 'CONSTANT'
    N = len(colors)
    cr.elements[0].position, cr.elements[0].color = 0.0, srgb(colors[0])
    cr.elements[1].position, cr.elements[1].color = 1.0 / N, srgb(colors[1 % N])
    for i in range(2, N):
        e = cr.elements.new(i / N); e.color = srgb(colors[i])
    nt.links.new(fr.outputs['Value'], rp.inputs['Fac'])
    col_out = rp.outputs['Color']
    # seam grooves between panels: distance to the nearest panel boundary
    sc = nt.nodes.new('ShaderNodeMath'); sc.operation = 'MULTIPLY'; sc.inputs[1].default_value = N
    fx = nt.nodes.new('ShaderNodeMath'); fx.operation = 'PINGPONG'; fx.inputs[1].default_value = 0.5
    nt.links.new(fr.outputs['Value'], sc.inputs[0]); nt.links.new(sc.outputs['Value'], fx.inputs[0])
    g1 = nt.nodes.new('ShaderNodeMath'); g1.operation = 'MULTIPLY'; g1.inputs[1].default_value = 40.0; g1.use_clamp = True
    nt.links.new(fx.outputs['Value'], g1.inputs[0])
    height = g1.outputs['Value']
    if cap_axis is not None:
        ab = nt.nodes.new('ShaderNodeMath'); ab.operation = 'ABSOLUTE'; nt.links.new(sp.outputs[cap_axis], ab.inputs[0])
        gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = cap
        nt.links.new(ab.outputs['Value'], gt.inputs[0])
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['B'].default_value = srgb('#ffffff')
        nt.links.new(gt.outputs['Value'], mx.inputs['Factor']); nt.links.new(col_out, mx.inputs['A']); col_out = mx.outputs['Result']
        cd = nt.nodes.new('ShaderNodeMath'); cd.operation = 'SUBTRACT'; cd.inputs[1].default_value = cap
        nt.links.new(ab.outputs['Value'], cd.inputs[0])
        ca = nt.nodes.new('ShaderNodeMath'); ca.operation = 'ABSOLUTE'; nt.links.new(cd.outputs['Value'], ca.inputs[0])
        cg = nt.nodes.new('ShaderNodeMath'); cg.operation = 'MULTIPLY'; cg.inputs[1].default_value = 160.0; cg.use_clamp = True
        nt.links.new(ca.outputs['Value'], cg.inputs[0])
        mn = nt.nodes.new('ShaderNodeMath'); mn.operation = 'MINIMUM'
        nt.links.new(height, mn.inputs[0]); nt.links.new(cg.outputs['Value'], mn.inputs[1]); height = mn.outputs['Value']
    if seam_axis is not None:
        ab2 = nt.nodes.new('ShaderNodeMath'); ab2.operation = 'ABSOLUTE'; nt.links.new(sp.outputs[seam_axis], ab2.inputs[0])
        sg = nt.nodes.new('ShaderNodeMath'); sg.operation = 'MULTIPLY'; sg.inputs[1].default_value = 1.0 / seam_w; sg.use_clamp = True
        nt.links.new(ab2.outputs['Value'], sg.inputs[0])
        mn2 = nt.nodes.new('ShaderNodeMath'); mn2.operation = 'MINIMUM'
        nt.links.new(height, mn2.inputs[0]); nt.links.new(sg.outputs['Value'], mn2.inputs[1]); height = mn2.outputs['Value']
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.35; bp.inputs['Distance'].default_value = 0.01
    nt.links.new(height, bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], p.inputs['Normal'])
    if 'Coat Normal' in p.inputs: nt.links.new(bp.outputs['Normal'], p.inputs['Coat Normal'])
    nt.links.new(col_out, p.inputs['Base Color'])
    return m


def sweep_mat():
    m = material('sweep', '#b9e0ff', rough=0.85); nt = m.node_tree; p = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sp.inputs['Vector'])
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -6.0; mr.inputs['From Max'].default_value = 7.0
    nt.links.new(sp.outputs['Z'], mr.inputs['Value'])
    rp = nt.nodes.new('ShaderNodeValToRGB'); e = rp.color_ramp.elements
    e[0].position, e[0].color = 0.0, srgb('#e8f5ff'); e[1].position, e[1].color = 1.0, srgb('#7cc4ff')
    e2 = e.new(0.45); e2.color = srgb('#b9e0ff')
    nt.links.new(mr.outputs['Result'], rp.inputs['Fac']); nt.links.new(rp.outputs['Color'], p.inputs['Base Color'])
    nt.links.new(rp.outputs['Color'], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = 0.35
    return m


# ---------------------------------------------------------------- props
def beach_ball(root, mat_valve):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=40, radius=0.55)
    for v in bm.verts: v.co = Vector((v.co.x, v.co.z, -v.co.y))   # poles along local Y (three's up)
    m = angle_stripes('ball', ['#ff4f9a', '#ffffff', '#ffd23f', '#ffffff', '#3ddc97', '#ffffff', '#4d8dff', '#ffffff'],
                      'Z', 'X', cap_axis='Y', cap=0.53)
    ob = mesh_from_bm('ball', bm, m); ob.parent = root; ob.rotation_mode = 'ZYX'
    v = cylinder('ball_valve', 0.035, 0.05, (0, 0, 0), mat_valve, segs=24, bevel=0.008)
    v.parent = ob; v.location = (0.0, 0.3, 0.55 * math.cos(math.asin(0.3 / 0.55)) + 0.005)
    v.rotation_euler = (-math.asin(0.3 / 0.55), 0, 0)
    return ob


def swim_ring(root, mat_valve):
    R0, r0, U, V = 0.42, 0.17, 96, 40
    bm = bmesh.new(); rows = []
    for i in range(U):
        a = 2 * math.pi * i / U; row = []
        for j in range(V):
            b = 2 * math.pi * j / V
            rr = R0 + r0 * math.cos(b)
            row.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), r0 * math.sin(b))))
        rows.append(row)
    for i in range(U):
        for j in range(V):
            bm.faces.new((rows[i][j], rows[(i + 1) % U][j], rows[(i + 1) % U][(j + 1) % V], rows[i][(j + 1) % V]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = angle_stripes('ring', ['#ff7a2f', '#ffffff'] * 4, 'Y', 'X', seam_axis='Z', seam_w=0.01)
    ob = mesh_from_bm('ring', bm, m); ob.parent = root; ob.rotation_mode = 'ZYX'
    v = cylinder('ring_valve', 0.03, 0.05, (0, 0, 0), mat_valve, segs=24, bevel=0.008)
    v.parent = ob; v.location = (R0 * math.cos(0.35), R0 * math.sin(0.35), r0 + 0.012)
    return ob


def puffy_star(root):
    cu = bpy.data.curves.new('star_c', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    sp = cu.splines.new('POLY'); sp.points.add(9); sp.use_cyclic_u = True
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5; r = 0.27 if i % 2 else 0.6
        sp.points[i].co = (math.cos(a) * r, math.sin(a) * r, 0, 1)
    src = link(bpy.data.objects.new('star_src', cu))
    m = vinyl('star', '#a66bff')
    ob = pillow('star', src, m, H=0.17, R=0.11, vox=0.01, seed=11)
    fl = flange('star_lip', src, m, FLANGE); fl.parent = ob
    bpy.data.objects.remove(src)
    ob.parent = root; ob.rotation_mode = 'ZYX'
    return ob


# ---------------------------------------------------------------- scene
def build(a):
    sc = setup_render(a, world='#bfe3ff', world_strength=0.35)
    sc.cycles.glossy_bounces = 4
    # Standard view keeps the candy colours and the sky-blue sweep saturated (AgX greys out bright pastels)
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = -0.3
    root = bpy.data.objects.new('root', None); link(root); root.rotation_euler = (math.pi / 2, 0, 0)  # three.js frame

    # high-key sweep: sky-blue paper behind (three: 30x30 plane at z=-3.2)
    bm = bmesh.new(); vs = [bm.verts.new((x, 0.0, z)) for (x, z) in ((-15, -15), (15, -15), (15, 15), (-15, 15))]; bm.faces.new(vs)
    sweep = mesh_from_bm('sweep', bm, sweep_mat(), smooth_shade=False); sweep.location = B(0, 0, -3.2)

    fnt = font('ariblk.ttf') or font('arialbd.ttf')
    valve_mat = material('valve', '#f4f4f8', rough=0.3, coat=1.0, coat_rough=0.08)
    letters = []; ci = 0
    for word, ly in (('BIG', 0.92), ('IDEA', -0.7)):
        made = []
        for ch in word:
            src = text('src_' + ch, ch, SZ, None, fnt, extrude=0.03)
            src.data.offset = OFF; src.data.resolution_u = 10
            mat = vinyl('vinyl_%d' % ci, CANDY[ci % len(CANDY)])
            ob = pillow('letter_%d' % ci, src, mat, H=0.27, R=0.17, vox=0.012, seed=ci * 3)
            lip = flange('lip_%d' % ci, src, mat, FLANGE)
            bpy.data.objects.remove(src)
            wdt, hgt = center_xy([ob, lip])
            lip.parent = ob
            made.append((ob, wdt)); ci += 1
        gap = 0.07
        x = -(sum(w for _, w in made) + gap * (len(made) - 1)) / 2
        for ob, w in made:
            grp = bpy.data.objects.new('grp_%d' % len(letters), None); link(grp)
            grp.parent = root; grp.rotation_mode = 'ZYX'
            ob.parent = grp; ob.rotation_mode = 'ZYX'
            letters.append(dict(grp=grp, m=ob, t0=0.15 + len(letters) * 0.27, seed=len(letters), x=x + w / 2, y=ly))
            x += w + gap

    # a valve on the I of IDEA (letter 3), sitting on the front dome
    iL = letters[3]['m']; vs = np.empty(len(iL.data.vertices) * 3); iL.data.vertices.foreach_get('co', vs); vs = vs.reshape(-1, 3)
    near = vs[(np.abs(vs[:, 0]) < 0.03) & (np.abs(vs[:, 1] - 0.24) < 0.03)]
    vz = float(near[:, 2].max()) if len(near) else 0.16
    v1 = cylinder('valve_base', 0.062, 0.03, (0, 0.24, vz + 0.006), valve_mat, segs=32, bevel=0.01); v1.parent = iL
    v2 = cylinder('valve_plug', 0.034, 0.06, (0, 0.24, vz + 0.04), valve_mat, segs=24, bevel=0.01); v2.parent = iL
    v3 = cylinder('valve_cap', 0.042, 0.016, (0, 0.24, vz + 0.074), valve_mat, segs=24, bevel=0.006); v3.parent = iL

    props = [dict(o=beach_ball(root, valve_mat), base=(0.95, 2.35, -0.6), spin=0.9),
             dict(o=swim_ring(root, valve_mat), base=(-1.0, -2.15, -0.4), spin=0.6),
             dict(o=puffy_star(root), base=(1.05, -2.05, 0.2), spin=0.8)]

    # studio light: big soft key up-left-front, pink-white rim from the right, bounce cards for long glossy highlights
    area('key', 5.0, B(-3, 4, 6), (0, 0, 0), '#ffffff', power=1100)
    area('rim', 3.0, B(5, 1, -2), (0, 0, 0), '#ffe8f4', power=450)
    area('cardL', 1.2, B(-4.5, 0, 3.5), (0, 0, 0), '#ffffff', power=150, size_y=6.0)
    area('top', 4.0, B(0, 6, 2), (0, 0, 0), '#ffffff', power=200)

    cam = camera(lens=18 / math.tan(math.radians(17)), dof_target=True, fstop=11)
    return dict(letters=letters, props=props, cam=cam)


def pose(t, c):
    k = smooth(t / DUR)
    ang = -0.22 + 0.36 * k
    set_camera(c['cam'], B(math.sin(ang) * 13.4, 0.4 - 0.5 * k, math.cos(ang) * 13.4 - 0.9 * k), B(0, 0.05, 0), focus=B(0, 0.1, 0))
    for L in c['letters']:
        u = seg(t, L['t0'], L['t0'] + 0.55); inf = back_out(u); s = L['seed']
        m = L['m']
        m.scale = (0.9 + 0.1 * inf, 0.9 + 0.1 * inf, max(0.06, inf))
        m.rotation_euler = (0, 0, (1 - ease_out(u)) * (rand(s) - 0.5) * 0.5)
        live = max(0.0, t - L['t0'] - 0.4); amp = min(1.0, live)
        L['grp'].location = (L['x'], L['y'] + math.sin(live * 2.0 + s * 0.9) * 0.05, math.sin(live * 2.4 + s) * 0.08)
        L['grp'].rotation_euler = (math.sin(t * 1.1 + s) * 0.06 * amp, math.sin(t * 1.3 + s * 1.7) * 0.12 * amp, 0)
    for i, p in enumerate(c['props']):
        bx, by, bz = p['base']
        p['o'].location = (bx + math.sin(t * 0.9 + i) * 0.08, by + math.sin(t * 1.6 + i * 2) * 0.12, bz)
        p['o'].rotation_euler = (0.4 + math.sin(t * 0.7 + i) * 0.2, t * p['spin'] + i, math.sin(t + i) * 0.2)


run(build, pose, DUR)
