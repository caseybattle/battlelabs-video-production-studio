"""Hero Device, Blender rebuild: a generic slab phone (no brand, no logo) turning slowly from a three-quarter back
view to almost frontal in front of a hot tangerine-to-crimson gradient. Bead-blasted aluminium frame, satin back
glass and a glossy front glass pick up a studio of light strips, and a tall rim strip orbiting behind sweeps a bright
streak along the edges. The screen plays our own small UI built from emissive shapes and text inside Blender: a ring
fills while the number counts up, cards slide in, and SHIP IT lights up and pulses. Same scene as ../hero-device.html.
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import *
import bmesh
from mathutils import Vector

DUR = 4.6
PW, PH, PD = 1.52, 3.12, 0.17
SW, SH = 540, 1140          # screen canvas in px, like the original's 540 x 1140 canvas
S = 0.00253                 # phone units per screen px (screen is about PW - 0.15 by PH - 0.23)
EM = 1.0                    # UI emission strength


def B(x, y, z):  # three.js (y up, z to camera) -> Blender (z up, -y to camera)
    return (x, -z, y)


def P(px, py):  # canvas px (origin top-left, y down) -> screen-local px (origin centre, y up)
    return (px - SW / 2, SH / 2 - py)


# ---------------------------------------------------------------- geometry helpers
def rr_loop(cx, cy, hw, hh, r, n=12):
    """Rounded rectangle outline, counter-clockwise, centre (cx, cy), half sizes (hw, hh)."""
    r = min(r, hw, hh) * 0.9999; pts = []
    for (sx, sy, a0) in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        ox, oy = cx + sx * (hw - r), cy + sy * (hh - r)
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((ox + r * math.cos(a), oy + r * math.sin(a)))
    return pts


def canvas_rr(x, y, w, h, r, n=10):
    cx, cy = P(x + w / 2, y + h / 2)
    return rr_loop(cx, cy, w / 2, h / 2, r, n)


def bm_poly(pts, z=0.0, bm=None):
    bm = bm or bmesh.new()
    bm.faces.new([bm.verts.new((x, y, z)) for (x, y) in pts])
    return bm


def bm_strip(outer, inner, z=0.0, closed=True, bm=None):
    bm = bm or bmesh.new()
    vo = [bm.verts.new((x, y, z)) for (x, y) in outer]; vi = [bm.verts.new((x, y, z)) for (x, y) in inner]
    n = len(outer); rng = range(n) if closed else range(n - 1)
    for i in rng:
        j = (i + 1) % n
        bm.faces.new((vo[i], vo[j], vi[j], vi[i]))
    return bm


def arc_pts(cx, cy, r, a0, a1, n):
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / (n - 1)), cy + r * math.sin(a0 + (a1 - a0) * i / (n - 1))) for i in range(n)]


def put(ob, bm):
    """Replace an object's mesh with a fresh bmesh (used to rebuild animated UI shapes in pose)."""
    bm.to_mesh(ob.data); bm.free(); ob.data.update()


def mesh_obj(name, bm, mat, parent, z=0.0, smooth_shade=False):
    ob = mesh_from_bm(name, bm, mat, smooth_shade=smooth_shade)
    ob.parent = parent; ob.location = (0, 0, z)
    return ob


def slab(hw, hh, r, z0, z1, bevel, segs=6, n=16, cx=0.0, cy=0.0):
    """Rounded-rect slab with rounded (bevelled) front and back edges."""
    bm = bmesh.new(); pts = rr_loop(cx, cy, hw, hh, r, n)
    bot = [bm.verts.new((x, y, z0)) for x, y in pts]; top = [bm.verts.new((x, y, z1)) for x, y in pts]
    bm.faces.new(top); bm.faces.new(bot[::-1]); m = len(pts)
    for i in range(m):
        j = (i + 1) % m
        bm.faces.new((bot[i], bot[j], top[j], top[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-7]
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, offset_type='OFFSET', segments=segs, profile=0.5,
                        affect='EDGES', clamp_overlap=True)
    return bm


def smooth_obj(ob):
    md = ob.modifiers.new('wn', 'WEIGHTED_NORMAL'); md.keep_sharp = True
    return ob


# ---------------------------------------------------------------- materials
def _sock(node, name, typ):
    for s in node.inputs:
        if s.name == name and s.type == typ: return s


def mix_rgba(nt, fac, a, b):
    m = nt.nodes.new('ShaderNodeMix'); m.data_type = 'RGBA'
    if isinstance(fac, float): m.inputs[0].default_value = fac
    else: nt.links.new(fac, m.inputs[0])
    for nm, v in (('A', a), ('B', b)):
        s = _sock(m, nm, 'RGBA')
        if isinstance(v, tuple): s.default_value = v
        else: nt.links.new(v, s)
    return [o for o in m.outputs if o.type == 'RGBA'][0]


def math_node(nt, op, a, b=None):
    n = nt.nodes.new('ShaderNodeMath'); n.operation = op
    for i, v in enumerate((a, b)):
        if v is None: continue
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: nt.links.new(v, n.inputs[i])
    return n.outputs[0]


def ramp(nt, fac, stops):
    r = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(fac, r.inputs['Fac'])
    els = r.color_ramp.elements
    while len(els) < len(stops): els.new(0.5)
    for el, (pos, col) in zip(els, stops):
        el.position = pos; el.color = srgb(col)
    return r.outputs['Color']


SCREEN = None  # the screen-space empty; UI materials read their coordinates from it


def ui_mat(name, color='#ffffff', alpha=1.0, strength=EM, grad=None):
    """Emissive UI paint with alpha, clipped to the screen rectangle (cards slide in from outside it)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links.new
    N.remove(N['Principled BSDF']); out = N['Material Output']
    tc = N.new('ShaderNodeTexCoord'); tc.object = SCREEN
    sep = N.new('ShaderNodeSeparateXYZ'); L(tc.outputs['Object'], sep.inputs['Vector'])
    X, Y = sep.outputs['X'], sep.outputs['Y']
    em = N.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = strength
    if grad: L(grad(nt, X, Y), em.inputs['Color'])
    else: em.inputs['Color'].default_value = srgb(color)
    av = N.new('ShaderNodeValue'); av.name = 'alpha'; av.outputs[0].default_value = alpha
    inx = math_node(nt, 'LESS_THAN', math_node(nt, 'ABSOLUTE', X), SW / 2)
    iny = math_node(nt, 'LESS_THAN', math_node(nt, 'ABSOLUTE', Y), SH / 2)
    fac = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', inx, iny), av.outputs[0])
    tr = N.new('ShaderNodeBsdfTransparent'); mx = N.new('ShaderNodeMixShader')
    L(fac, mx.inputs[0]); L(tr.outputs[0], mx.inputs[1]); L(em.outputs[0], mx.inputs[2])
    L(mx.outputs[0], out.inputs['Surface'])
    return m


def set_alpha(m, a): m.node_tree.nodes['alpha'].outputs[0].default_value = a
def set_color(m, c): m.node_tree.nodes['Emission'].inputs['Color'].default_value = srgb(c)


def grad_screen(nt, X, Y):
    v = math_node(nt, 'DIVIDE', math_node(nt, 'ADD', Y, SH / 2), SH)
    base = ramp(nt, v, [(0.0, '#07060d'), (1.0, '#1a0f2e')])
    gx, gy = P(SW * 0.5, SH * 0.28)
    dx = math_node(nt, 'SUBTRACT', X, gx); dy = math_node(nt, 'SUBTRACT', Y, gy)
    d = math_node(nt, 'SQRT', math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', dx, dx), math_node(nt, 'MULTIPLY', dy, dy)))
    g = math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'DIVIDE', math_node(nt, 'SUBTRACT', d, 10.0), SW * 0.75 - 10)), 0.35)
    g = math_node(nt, 'MAXIMUM', g, 0.0)
    return mix_rgba(nt, g, base, srgb('#ff783c'))


def grad_ring(nt, X, Y):
    cy = P(0, 360)[1]; R = 140
    u = math_node(nt, 'DIVIDE', math_node(nt, 'ADD', math_node(nt, 'SUBTRACT', X, math_node(nt, 'SUBTRACT', Y, cy)), 2 * R), 4 * R)
    return ramp(nt, u, [(0.0, '#ffd23f'), (0.5, '#ff7a3d'), (1.0, '#ff2d6f')])


def grad_button(nt, X, Y):
    u = math_node(nt, 'DIVIDE', math_node(nt, 'SUBTRACT', X, P(40, 0)[0]), SW - 80)
    return ramp(nt, u, [(0.0, '#ffd23f'), (1.0, '#ff2d6f')])


def glass_cover():
    """Thin cover glass: a Fresnel-weighted mirror over a clear pass-through, so the UI glows under a real sheen."""
    m = bpy.data.materials.new('cover'); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links.new
    N.remove(N['Principled BSDF']); out = N['Material Output']
    fr = N.new('ShaderNodeFresnel'); fr.inputs['IOR'].default_value = 1.52
    gl = N.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = 0.025
    tr = N.new('ShaderNodeBsdfTransparent'); mx = N.new('ShaderNodeMixShader')
    L(fr.outputs[0], mx.inputs[0]); L(tr.outputs[0], mx.inputs[1]); L(gl.outputs[0], mx.inputs[2])
    L(mx.outputs[0], out.inputs['Surface'])
    return m


def shadow_mat():
    """Soft crimson contact shadow: a transparent filter that darkens the backdrop behind it."""
    m = bpy.data.materials.new('shadow'); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links.new
    N.remove(N['Principled BSDF']); out = N['Material Output']
    tc = N.new('ShaderNodeTexCoord')
    vm = N.new('ShaderNodeVectorMath'); vm.operation = 'MULTIPLY_ADD'
    L(tc.outputs['Generated'], vm.inputs[0]); vm.inputs[1].default_value = (2, 2, 0); vm.inputs[2].default_value = (-1, -1, 0)
    ln = N.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'; L(vm.outputs[0], ln.inputs[0])
    mr = N.new('ShaderNodeMapRange'); mr.interpolation_type = 'SMOOTHSTEP'
    mr.inputs['From Min'].default_value = 0.05; mr.inputs['From Max'].default_value = 1.0
    mr.inputs['To Min'].default_value = 1.0; mr.inputs['To Max'].default_value = 0.0
    L(ln.outputs['Value'], mr.inputs['Value'])
    av = N.new('ShaderNodeValue'); av.name = 'alpha'; av.outputs[0].default_value = 0.9
    f = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', mr.outputs[0], av.outputs[0]), 0.62)
    col = mix_rgba(nt, f, (1.0, 1.0, 1.0, 1.0), (0.16, 0.0, 0.04, 1.0))
    tr = N.new('ShaderNodeBsdfTransparent'); L(col, tr.inputs['Color'])
    L(tr.outputs[0], out.inputs['Surface'])
    return m


def backdrop(sc):
    """World: the camera sees the hot gradient (painted in screen space); reflections see a dark studio."""
    w = sc.world; nt = w.node_tree; N = nt.nodes; L = nt.links.new
    studio = N['Background']; studio.inputs['Color'].default_value = srgb('#140709'); studio.inputs['Strength'].default_value = 1.0
    tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); L(tc.outputs['Window'], sep.inputs['Vector'])
    base = ramp(nt, sep.outputs['Y'], [(0.0, '#8e0b4a'), (0.45, '#ff4b3a'), (1.0, '#ff9a2e')])
    dx = math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', sep.outputs['X'], 0.5), 360.0)
    dy = math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', sep.outputs['Y'], 1 - 300 / 640), 640.0)
    d = math_node(nt, 'SQRT', math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', dx, dx), math_node(nt, 'MULTIPLY', dy, dy)))
    g = math_node(nt, 'MAXIMUM', math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'DIVIDE', math_node(nt, 'SUBTRACT', d, 20.0), 310.0)), 0.75), 0.0)
    col = mix_rgba(nt, g, base, srgb('#ffecaa'))
    cam_bg = N.new('ShaderNodeBackground'); L(col, cam_bg.inputs['Color']); cam_bg.inputs['Strength'].default_value = 1.0
    lp = N.new('ShaderNodeLightPath'); mx = N.new('ShaderNodeMixShader')
    L(lp.outputs['Is Camera Ray'], mx.inputs[0]); L(studio.outputs[0], mx.inputs[1]); L(cam_bg.outputs[0], mx.inputs[2])
    L(mx.outputs[0], N['World Output'].inputs['Surface'])


def strip_light(name, w, h, loc, rot=None, target=None, color='#ffffff', power=200):
    li = bpy.data.lights.new(name, 'AREA'); li.shape = 'RECTANGLE'; li.size = w; li.size_y = h
    li.color = srgb(color)[:3]; li.energy = power
    ob = link(bpy.data.objects.new(name, li)); ob.location = loc
    if rot is not None: ob.rotation_euler = rot
    else: aim(ob, target)
    ob.visible_camera = False
    return ob


# ---------------------------------------------------------------- scene
def build(a):
    global SCREEN
    sc = setup_render(a, world='#140709', world_strength=1.0)
    try: sc.view_settings.view_transform = 'Khronos PBR Neutral'  # keeps the hot gradient and the UI colours true
    except Exception: pass
    sc.view_settings.exposure = 0.0
    sc.cycles.transparent_max_bounces = 32
    backdrop(sc)

    root = bpy.data.objects.new('root', None); link(root); root.rotation_euler = (math.pi / 2, 0, 0)  # three.js space
    phone = bpy.data.objects.new('phone', None); link(phone); phone.parent = root; phone.rotation_mode = 'ZYX'

    alu = material('alu', '#d4d6dc', rough=0.17, metal=1.0)
    back_glass = material('back', '#1d1e24', rough=0.55, coat=1.0, coat_rough=0.05)
    back_glass.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.18  # frosted under a clear skin
    black = material('black', '#030304', rough=0.45)
    lens_glass = material('lens', '#05060a', rough=0.04, metal=0.3, coat=1.0)
    lens_core = material('lens_core', '#1b2a4a', rough=0.08, metal=0.8, coat=1.0)

    body = mesh_obj('body', slab(PW / 2, PH / 2, 0.22, -PD / 2, PD / 2, 0.06, segs=8, n=20), alu, phone, smooth_shade=True)
    smooth_obj(body)
    gz0, gz1 = PD / 2 - 0.012, PD / 2 + 0.004
    front = mesh_obj('front', slab(PW / 2 - 0.028, PH / 2 - 0.028, 0.195, gz0, gz1, 0.004, segs=3, n=20), black, phone, smooth_shade=True)
    smooth_obj(front)
    back = mesh_obj('backglass', slab(PW / 2 - 0.028, PH / 2 - 0.028, 0.195, -gz1, -gz0, 0.004, segs=3, n=20), back_glass, phone, smooth_shade=True)
    smooth_obj(back)
    cover = mesh_obj('cover', bm_poly(rr_loop(0, 0, PW / 2 - 0.03, PH / 2 - 0.03, 0.19, 20), gz1 + 0.006), glass_cover(), phone)
    for att in ('visible_shadow',):
        setattr(cover, att, False)

    # sensor island and lenses on the back, side buttons
    isl = mesh_obj('island', slab(0.31, 0.31, 0.12, -gz1 - 0.04, -gz1 + 0.002, 0.014, segs=5, n=12, cx=-0.36, cy=1.08), alu, phone, smooth_shade=True)
    smooth_obj(isl)
    for i, (x, y) in enumerate(((-0.5, 1.22), (-0.22, 0.94))):
        ring = cylinder('lens_ring%d' % i, 0.118, 0.03, (x, y, -gz1 - 0.05), alu, segs=64, bevel=0.006); ring.parent = phone
        g = cylinder('lens%d' % i, 0.098, 0.03, (x, y, -gz1 - 0.056), lens_glass, segs=64, bevel=0.004); g.parent = phone
        c = cylinder('lens_core%d' % i, 0.045, 0.01, (x, y, -gz1 - 0.071), lens_core, segs=48); c.parent = phone
    for i, (y, ln) in enumerate(((0.62, 0.35), (0.95, 0.55))):
        b = box('btn%d' % i, (0.04, ln * 0.5, 0.06), (PW / 2 + 0.01 if i else -PW / 2 - 0.01, y, 0), alu, bevel=0.016, segs=4)
        b.parent = phone

    # ---- the screen: UI built from emissive shapes in a px-scaled space on the glass
    SCREEN = bpy.data.objects.new('screen', None); link(SCREEN); SCREEN.parent = phone
    SCREEN.location = (0, 0, gz1 + 0.0012); SCREEN.scale = (S, S, 1.0)
    ui = {}
    Z = lambda k: 0.0005 * k
    f_black = font('ariblk.ttf'); f_bold = font('arialbd.ttf'); f_reg = font('arial.ttf')

    def label(name, body, size, fnt, mat, px, py, k, align='LEFT', parent=None):
        cu = bpy.data.curves.new(name, 'FONT'); cu.body = body; cu.size = size; cu.align_x = align
        cu.align_y = 'BOTTOM_BASELINE'
        if fnt: cu.font = fnt
        ob = link(bpy.data.objects.new(name, cu)); ob.data.materials.append(mat)
        ob.parent = parent or SCREEN; x, y = P(px, py); ob.location = (x, y, Z(k))
        return ob

    mesh_obj('scr_bg', bm_poly(rr_loop(0, 0, SW / 2, SH / 2, 46, 12)), ui_mat('m_bg', grad=grad_screen), SCREEN, Z(0))
    # status bar
    m_stat = ui_mat('m_stat', '#ffffff', 0.75)
    label('clock', '10:24', 22, f_bold, m_stat, 40, 52, 2)
    mesh_obj('batt', bm_poly(canvas_rr(SW - 92, 36, 44, 20, 3, 3)), m_stat, SCREEN, Z(1))
    mesh_obj('batt_fill', bm_poly(canvas_rr(SW - 90, 38, 28, 16, 2, 3)), ui_mat('m_battf', '#ff7a3d'), SCREEN, Z(2))
    # title
    label('title', 'BUILD', 46, f_black, ui_mat('m_title', '#ffffff'), 40, 130, 2)
    label('subtitle', 'release 14 · today', 22, f_reg, ui_mat('m_sub', '#ffffff', 0.5), 42, 164, 2)
    # progress ring: track, arc (rebuilt each pose), round caps, number, caption
    cx, cy = P(SW / 2, 360); R, LW = 140, 26
    mesh_obj('ring_track', bm_strip(arc_pts(cx, cy, R + LW / 2, 0, 2 * math.pi, 129)[:-1], arc_pts(cx, cy, R - LW / 2, 0, 2 * math.pi, 129)[:-1]),
             ui_mat('m_track', '#ffffff', 0.09), SCREEN, Z(1))
    m_arc = ui_mat('m_arc', grad=grad_ring)
    ui['arc'] = mesh_obj('ring_arc', bmesh.new(), m_arc, SCREEN, Z(2))
    ui['caps'] = [mesh_obj('cap%d' % i, bm_poly(arc_pts(0, 0, LW / 2, 0, 2 * math.pi, 33)[:-1]), m_arc, SCREEN, Z(3)) for i in range(2)]
    ui['pct'] = label('pct', '0%', 92, f_black, ui_mat('m_pct', '#ffffff'), SW / 2, 392, 3, 'CENTER')
    ui['cap_txt'] = label('cap_txt', 'building looks', 22, f_bold, ui_mat('m_captxt', '#ffffff', 0.55), SW / 2, 434, 3, 'CENTER')
    ui['ring'] = (cx, cy, R, LW)
    # cards that slide in from the right, one after another
    ui['cards'] = []
    for i, (name, col) in enumerate((('Script', '#ffd23f'), ('Visuals', '#ff7a3d'), ('Sound', '#ff2d6f'))):
        grp = bpy.data.objects.new('card%d' % i, None); link(grp); grp.parent = SCREEN
        y = 560 + i * 104
        mats = {'bg': ui_mat('m_cbg%d' % i, '#ffffff', 0.0), 'sw': ui_mat('m_csw%d' % i, col, 0.0),
                'lab': ui_mat('m_clab%d' % i, '#ffffff', 0.0), 'st': ui_mat('m_cst%d' % i, '#ffffff', 0.0)}
        mesh_obj('card_bg%d' % i, bm_poly(canvas_rr(40, y, SW - 80, 86, 22)), mats['bg'], grp, Z(1))
        mesh_obj('card_sw%d' % i, bm_poly(canvas_rr(58, y + 18, 50, 50, 14)), mats['sw'], grp, Z(2))
        label('card_lab%d' % i, name, 30, f_bold, mats['lab'], 130, y + 54, 3, parent=grp)
        st = label('card_st%d' % i, '...', 26, f_bold, mats['st'], SW - 70, y + 53, 3, 'RIGHT', parent=grp)
        ui['cards'].append({'grp': grp, 'mats': mats, 'st': st, 'i': i})
    # the button
    ui['btn_off'] = ui_mat('m_btn_off', '#ffffff', 0.035)
    ui['btn_on'] = ui_mat('m_btn_on', grad=grad_button, alpha=0.0)
    mesh_obj('btn_off', bm_poly(canvas_rr(40, 900, SW - 80, 96, 48, 16)), ui['btn_off'], SCREEN, Z(1))
    mesh_obj('btn_on', bm_poly(canvas_rr(40, 900, SW - 80, 96, 48, 16)), ui['btn_on'], SCREEN, Z(2))
    ui['pulse_m'] = ui_mat('m_pulse', '#ffd23f', 0.0)
    ui['pulse'] = mesh_obj('pulse', bmesh.new(), ui['pulse_m'], SCREEN, Z(3))
    ui['ship_m'] = ui_mat('m_ship', '#ffffff', 0.5)
    label('ship', 'SHIP IT', 40, f_black, ui['ship_m'], SW / 2, 963, 4, 'CENTER')

    # soft crimson contact shadow floating below the phone
    sh = bpy.data.meshes.new('shadow'); bm = bm_poly([(-1.3, -0.35), (1.3, -0.35), (1.3, 0.35), (-1.3, 0.35)]); bm.to_mesh(sh); bm.free()
    shadow = link(bpy.data.objects.new('shadow', sh)); sh.materials.append(shadow_mat())
    shadow.location = B(0, -2.15, 0); shadow.rotation_euler = (0.25, 0, 0)
    for att in ('visible_shadow', 'visible_glossy', 'visible_diffuse', 'visible_transmission', 'visible_volume_scatter'):
        if hasattr(shadow, att): setattr(shadow, att, False)

    # studio of light strips (these are what the glass and aluminium reflect), a key, and two sweeping rims
    strip_light('stripL', 1.2, 9.0, B(-5, 0, 1), target=B(0, 0, 1), color='#ffffff', power=260)
    strip_light('stripR', 0.5, 9.0, B(5, 0, -1), target=B(0, 0, -1), color='#ffe2c4', power=110)
    strip_light('stripTop', 8.0, 1.2, B(0, 5, 0), rot=(0, 0, 0), color='#ffffff', power=220)
    strip_light('warmFront', 10.0, 3.0, B(0, -4, 6), target=B(0, -4, 0), color='#d06020', power=90)
    strip_light('warmBack', 10.0, 3.0, B(0, -4, -6), target=B(0, -4, 0), color='#c8401e', power=220)
    strip_light('key', 1.5, 1.5, B(5.0, 2.5, 1.0), target=(0, 0, 0), color='#fff1e0', power=60)
    rimL = strip_light('rimL', 0.35, 6.0, B(-4, 2, -2), target=(0, 0, 0), color='#ffffff', power=600)
    rimR = strip_light('rimR', 0.35, 6.0, B(4, -1, -3), target=(0, 0, 0), color='#ffd0a0', power=380)

    cam = camera(lens=67.2)  # 30 degree vertical field of view, as in the original
    return {'phone': phone, 'shadow': shadow, 'rimL': rimL, 'rimR': rimR, 'cam': cam, 'ui': ui}


def ease_in_out(x): return smooth(x)


def draw_ui(t, ui):
    # progress ring
    p = ease_in_out(seg(t, 1.0, 3.0)); pp = max(0.001, p)
    cx, cy, R, LW = ui['ring']
    a0 = math.pi / 2; a1 = a0 - 2 * math.pi * pp
    n = max(2, int(160 * pp) + 2)
    put(ui['arc'], bm_strip(arc_pts(cx, cy, R + LW / 2, a0, a1, n), arc_pts(cx, cy, R - LW / 2, a0, a1, n), closed=False))
    for cap, a in zip(ui['caps'], (a0, a1)):
        cap.location = (cx + R * math.cos(a), cy + R * math.sin(a), cap.location.z)
    ui['pct'].data.body = '%d%%' % int(math.floor(p * 100 + 0.5))
    ui['cap_txt'].data.body = 'building looks' if p < 1 else 'ready'
    # cards
    for c in ui['cards']:
        i = c['i']; k = ease_out(seg(t, 1.3 + i * 0.35, 1.9 + i * 0.35))
        c['grp'].location = ((1 - k) * (SW + 40), 0, 0)
        set_alpha(c['mats']['bg'], 0.08 * k); set_alpha(c['mats']['sw'], k); set_alpha(c['mats']['lab'], k)
        done = t > 2.1 + i * 0.35
        c['st'].data.body = 'done' if done else '...'
        set_color(c['mats']['st'], '#7dffb2' if done else '#ffffff'); set_alpha(c['mats']['st'], (1.0 if done else 0.35) * k)
    # button lights up when the ring completes, then pulses
    b = ease_out(seg(t, 3.0, 3.35)); pulse = 0.5 + 0.5 * math.sin((t - 3.35) * 7) if t > 3.35 else 0.0
    set_alpha(ui['btn_off'], 0.0 if b > 0 else 0.035)
    set_alpha(ui['btn_on'], 0.35 + 0.65 * b if b > 0 else 0.0)
    if pulse > 0:
        x, y, w, h, r = 40 - pulse * 14, 900 - pulse * 14, SW - 80 + pulse * 28, 96 + pulse * 28, 60
        ccx, ccy = P(x + w / 2, y + h / 2)
        put(ui['pulse'], bm_strip(rr_loop(ccx, ccy, w / 2 + 3, h / 2 + 3, r + 3, 16), rr_loop(ccx, ccy, w / 2 - 3, h / 2 - 3, r - 3, 16)))
        set_alpha(ui['pulse_m'], 0.6 * (1 - pulse))
    else:
        put(ui['pulse'], bmesh.new()); set_alpha(ui['pulse_m'], 0.0)
    if b > 0.5: set_color(ui['ship_m'], '#1a0f2e'); set_alpha(ui['ship_m'], 1.0)
    else: set_color(ui['ship_m'], '#ffffff'); set_alpha(ui['ship_m'], 0.5)


def pose(t, c):
    k = t / DUR
    # slow turn from a three-quarter back view to almost frontal, with a gentle float (three.js XYZ order)
    ry = -2.1 + 2.32 * ease_in_out(seg(t, 0, 2.7)) + 0.05 * math.sin(t * 1.3)
    rx = 0.1 - 0.08 * k; rz = 0.12 - 0.14 * ease_in_out(k)
    c['phone'].rotation_euler = (rx, ry, rz)
    c['phone'].location = (0, 0.12 + 0.06 * math.sin(t * 1.9), 0)
    c['shadow'].active_material.node_tree.nodes['alpha'].outputs[0].default_value = 0.9 - 0.15 * math.sin(t * 1.9)
    set_camera(c['cam'], B(0.3 - 0.5 * k, 0.5 - 0.3 * k, 8.4 - 0.9 * ease_in_out(k)), (0, 0, 0))
    a = t * 1.4; ramp_in = ease_in_out(seg(t, 0, 0.7))
    c['rimL'].location = B(-4 * math.cos(a), 2, -4 * math.sin(a) - 2); aim(c['rimL'], (0, 0, 0))
    # fade the orbiting strip while it swings in front of the glass, so it never streaks across the UI words
    zl = -4 * math.sin(a) - 2
    c['rimL'].data.energy = 600 * ramp_in * (1 - smooth(seg(zl, -1.3, -0.4)))
    c['rimR'].location = B(4, -1 + 2 * k, -3); aim(c['rimR'], (0, 0, 0))
    c['rimR'].data.energy = 380 * ramp_in
    draw_ui(t, c['ui'])


run(build, pose, DUR)
