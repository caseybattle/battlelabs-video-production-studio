# Shared helpers for the headless recipe runner: render setup, node building, easing, camera moves, lighting rigs.
# Blender 5.3 API (checked by introspection 2026-11-19): engines BLENDER_EEVEE / CYCLES, AgX view transform,
# Principled BSDF 'Coat Weight'/'Sheen Weight'/'Emission Color', material.surface_render_method DITHERED|BLENDED.
import bpy, math, random
from mathutils import Vector

TAU = math.tau


# ---------- colour ----------
def lin(h, a=1.0):
    """'#RRGGBB' (sRGB) -> linear RGBA tuple for shader sockets."""
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*c, a)


def mixc(a, b, t):
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(4))


def scalec(c, k):
    return (c[0] * k, c[1] * k, c[2] * k, c[3])


def lum(c):
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


# ---------- easing (t in 0..1) ----------
EASE = {
    'linear': lambda t: t,
    'sine': lambda t: 0.5 - 0.5 * math.cos(math.pi * t),
    'cubic': lambda t: 4 * t ** 3 if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2,
    'quart': lambda t: 8 * t ** 4 if t < 0.5 else 1 - (-2 * t + 2) ** 4 / 2,
}


# ---------- scene + render ----------
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'


def setup(P, engine, transparent=False, still=False):
    s = bpy.context.scene
    s.render.engine = engine
    s.render.resolution_x, s.render.resolution_y = P['res']
    s.render.resolution_percentage = 100
    s.render.fps = P['fps']
    s.frame_start, s.frame_end = 1, 1 if still else P['frames']
    s.frame_set(1)
    s.render.film_transparent = transparent
    s.render.filter_size = 1.2
    # neutral: AgX base for a filmic highlight roll-off, no look; the studio grades later
    s.view_settings.view_transform = P.get('view', 'AgX')
    s.view_settings.look = 'None'
    s.view_settings.exposure = P.get('exposure', 0.0)
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    s.render.image_settings.color_depth = '16' if still else '8'
    final = P['quality'] == 'final'
    if engine == 'BLENDER_EEVEE':
        e = s.eevee
        e.taa_render_samples = P.get('samples') or (128 if final else 16)
        e.use_raytracing = True
        e.ray_tracing_options.resolution_scale = '1' if final else '2'
        e.ray_tracing_options.use_denoise = True
        e.use_shadows = True
        e.shadow_ray_count = 2 if final else 1
        e.shadow_step_count = 8 if final else 4
        e.use_fast_gi = True
        e.fast_gi_method = 'GLOBAL_ILLUMINATION'
        e.volumetric_tile_size = '2' if final else '8'
        e.volumetric_samples = 128 if final else 48
        e.use_volumetric_shadows = True
        e.volumetric_shadow_samples = 32 if final else 12
        e.bokeh_max_size = 300 if final else 150
        e.use_bokeh_jittered = True
    else:
        c = s.cycles
        c.device = 'CPU'  # no CUDA/OptiX/HIP/oneAPI device on this machine (Iris Xe iGPU, oneAPI lists CPU only)
        c.samples = P.get('samples') or (512 if final else 64)
        c.use_adaptive_sampling = True
        c.adaptive_threshold = 0.01 if final else 0.04
        c.use_denoising = True
        c.max_bounces = 12 if final else 6
        c.glossy_bounces = 6 if final else 3
        c.transmission_bounces = 8 if final else 4
        c.sample_clamp_indirect = 10
        s.render.use_persistent_data = True
    return s


def world(color=(0, 0, 0, 1), strength=1.0, refl=None):
    """Background colour seen by camera; `refl` (env shader socket builder) feeds reflections/lighting instead."""
    w = bpy.data.worlds.new('W')
    bpy.context.scene.world = w
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = node(nt, 'ShaderNodeBackground', Color=color, Strength=strength)
    if refl is None:
        link(nt, bg, out.inputs['Surface'])
        return w
    env = refl(nt)
    lp = nt.nodes.new('ShaderNodeLightPath')
    mx = nt.nodes.new('ShaderNodeMixShader')
    link(nt, lp.outputs['Is Camera Ray'], mx.inputs[0])
    link(nt, env, mx.inputs[1])
    link(nt, bg, mx.inputs[2])
    link(nt, mx, out.inputs['Surface'])
    return w


def studio_env(base, top, strips=0.0, strength=1.0):
    """Procedural studio: dark floor, `base` horizon, bright `top` softbox at zenith, optional vertical strip lights.
    Returns a builder for world(refl=...)."""
    def build(nt):
        tc = nt.nodes.new('ShaderNodeTexCoord')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        link(nt, tc.outputs['Generated'], sep)
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        r = ramp.color_ramp
        r.elements[0].position, r.elements[0].color = 0.40, scalec(base, 0.15)
        r.elements[1].position, r.elements[1].color = 0.55, base
        e = r.elements.new(0.82); e.color = mixc(base, top, 0.35)
        e = r.elements.new(0.95); e.color = top
        mr = node(nt, 'ShaderNodeMapRange', **{'From Min': -1, 'From Max': 1})
        link(nt, sep.outputs['Z'], mr.inputs['Value'])
        link(nt, mr, ramp.inputs['Fac'])
        col = ramp.outputs['Color']
        if strips:
            at = math_(nt, 'ARCTAN2', sep.outputs['Y'], sep.outputs['X'])
            sn = math_(nt, 'SINE', math_(nt, 'MULTIPLY', at, 3))
            st = node(nt, 'ShaderNodeMapRange', **{'From Min': 0.93, 'From Max': 0.99, 'To Min': 0, 'To Max': strips})
            link(nt, sn, st.inputs['Value'])
            band = node(nt, 'ShaderNodeMapRange', **{'From Min': -0.05, 'From Max': 0.15})
            link(nt, sep.outputs['Z'], band.inputs['Value'])
            m = node(nt, 'ShaderNodeMath', operation='MULTIPLY'); link(nt, st, m.inputs[0]); link(nt, band, m.inputs[1])
            add = node(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='ADD', Factor=1.0)
            link(nt, col, add.inputs[6]); link(nt, m, add.inputs[7])
            col = add.outputs[2]
        bg = node(nt, 'ShaderNodeBackground', Strength=strength)
        link(nt, col, bg.inputs['Color'])
        return bg
    return build


# ---------- nodes ----------
def node(nt, kind, **kw):
    """New node; keyword args set node properties if they exist, else input socket defaults (by name)."""
    n = nt.nodes.new(kind)
    for k, v in kw.items():
        if hasattr(n, k) and k not in n.inputs:
            setattr(n, k, v)
        else:
            n.inputs[k].default_value = v
    return n


def out_of(x, i=0):
    return x.outputs[i] if isinstance(x, bpy.types.Node) else x


def link(nt, a, b):
    """a: node (first output) or socket; b: node (first input) or socket."""
    if isinstance(b, bpy.types.Node):
        b = b.inputs[0]
    nt.links.new(out_of(a), b)


def material(name, render_method=None):
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    if render_method:
        m.surface_render_method = render_method
    return m, nt, o


def bsdf(nt, **inputs):
    return node(nt, 'ShaderNodeBsdfPrincipled', **inputs)


def math_(nt, op, a, b=None, **kw):
    n = node(nt, 'ShaderNodeMath', operation=op, **kw)
    if isinstance(a, (int, float)): n.inputs[0].default_value = a
    else: link(nt, a, n.inputs[0])
    if b is not None:
        if isinstance(b, (int, float)): n.inputs[1].default_value = b
        else: link(nt, b, n.inputs[1])
    return n


def ramp(nt, fac, stops):
    """stops: [(pos, rgba), ...]"""
    r = nt.nodes.new('ShaderNodeValToRGB')
    el = r.color_ramp.elements
    el[0].position, el[0].color = stops[0]
    el[1].position, el[1].color = stops[-1]
    for p, c in stops[1:-1]:
        el.new(p).color = c
    link(nt, fac, r.inputs['Fac'])
    return r


def torus_coords(nt, ru=1.0, rv=1.0, seed=0.0):
    """Seamless-tile coordinates: UV on a 4D torus. Returns (vector socket, w socket) for 4D noise/voronoi.
    ru/rv set feature density along u/v (unequal values stretch features: brushed metal, fibres)."""
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    link(nt, tc.outputs['UV'], sep)
    def circ(src, r):
        a = math_(nt, 'MULTIPLY', src, TAU)
        c = math_(nt, 'MULTIPLY', math_(nt, 'COSINE', a), r)
        s = math_(nt, 'MULTIPLY', math_(nt, 'SINE', a), r)
        return c, s
    cu, su = circ(sep.outputs['X'], ru)
    cv, sv = circ(sep.outputs['Y'], rv)
    comb = nt.nodes.new('ShaderNodeCombineXYZ')
    link(nt, cu, comb.inputs[0]); link(nt, su, comb.inputs[1]); link(nt, cv, comb.inputs[2])
    w = math_(nt, 'ADD', sv, seed * 7.31)
    return comb.outputs[0], w.outputs[0]


def noise4(nt, vec, w, scale=1.0, detail=4.0, rough=0.5, distortion=0.0, ntype='FBM'):
    n = node(nt, 'ShaderNodeTexNoise', noise_dimensions='4D', noise_type=ntype, Scale=scale, Detail=detail,
             Roughness=rough, Distortion=distortion)
    link(nt, vec, n.inputs['Vector']); link(nt, w, n.inputs['W'])
    return n


def voronoi4(nt, vec, w, scale=1.0, feature='F1', rand=1.0):
    n = node(nt, 'ShaderNodeTexVoronoi', voronoi_dimensions='4D', feature=feature, Scale=scale, Randomness=rand)
    link(nt, vec, n.inputs['Vector']); link(nt, w, n.inputs['W'])
    return n


def bump(nt, height, strength=0.3, distance=0.02):
    b = node(nt, 'ShaderNodeBump', Strength=strength, Distance=distance)
    link(nt, height, b.inputs['Height'])
    return b


# ---------- objects ----------
def obj(name, data, loc=(0, 0, 0), rot=(0, 0, 0), scale=None):
    o = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = rot
    if scale is not None:
        o.scale = scale if isinstance(scale, (tuple, list)) else (scale,) * 3
    return o


def assign(o, m):
    """Per-object material (slot linked to the object), so objects sharing one mesh can differ."""
    if not o.data.materials:
        o.data.materials.append(m)
    o.material_slots[0].link = 'OBJECT'
    o.material_slots[0].material = m


def smooth(o):
    for p in o.data.polygons:
        p.use_smooth = True


def mesh_prim(kind, **kw):
    """Build a primitive mesh via bpy.ops (works headless) and unlink it from scene; returns mesh data."""
    getattr(bpy.ops.mesh, f'primitive_{kind}_add')(**kw)
    o = bpy.context.active_object
    me = o.data
    bpy.data.objects.remove(o)
    return me


def light(kind, name, loc, energy, color=(1, 1, 1, 1), size=1.0, size_y=None, target=None, **kw):
    L = bpy.data.lights.new(name, kind)
    L.energy = energy
    L.color = color[:3]
    if kind == 'AREA':
        L.shape = 'RECTANGLE' if size_y else 'DISK'
        L.size = size
        if size_y: L.size_y = size_y
    elif kind in ('POINT', 'SPOT'):
        L.shadow_soft_size = size
    elif kind == 'SUN':
        L.angle = size
    for k, v in kw.items():
        setattr(L, k, v)
    o = obj(name, L, loc)
    if target is not None:
        aim(o, target)
    return o


def aim(o, target):
    d = Vector(target) - o.location
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def keyframes(s, fn):
    """Call fn(t, f) for every frame (t = 0..1 over the clip, loop-aware: t=(f-1)/N) after setting the frame;
    fn sets properties and inserts its own keys."""
    N = s.frame_end - s.frame_start + 1
    for f in range(s.frame_start, s.frame_end + 1):
        fn((f - s.frame_start) / max(N, 1), f)


# ---------- camera ----------
def camera(loc, target, lens=50, fstop=None, focus=None, sensor=36):
    c = bpy.data.cameras.new('Cam')
    c.lens = lens
    c.sensor_width = sensor
    c.sensor_fit = 'HORIZONTAL'
    c.clip_start, c.clip_end = 0.01, 500
    o = obj('Cam', c, loc)
    aim(o, target)
    bpy.context.scene.camera = o
    if fstop:
        c.dof.use_dof = True
        c.dof.aperture_fstop = fstop
        c.dof.aperture_blades = 0
        c.dof.focus_distance = focus if focus else (Vector(target) - Vector(loc)).length
    return o


def sph(target, dist, az_deg, el_deg):
    """Point at `dist` from target, azimuth from -Y (camera front) and elevation in degrees."""
    a, e = math.radians(az_deg), math.radians(el_deg)
    t = Vector(target)
    return t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist


MOVES = ('static', 'dolly-in-slow', 'push-in-emotional', 'crane-reveal', 'rack-focus', 'orbit')


def camera_move(P, cam, target, dist, az=0.0, el=12.0, near_focus=None):
    """Animate `cam` around `target` with the studio's move names. Every frame is keyed; aim recomputed per frame.
    dolly-in-slow: 0.82x distance + slight rise, sine. push-in-emotional: 0.68x, cubic, a touch of drift, no rise.
    crane-reveal: from low (el-14 deg, looking up) to composed (el), quart ease, slight pull-back.
    rack-focus: locked-off, focus pulls from `near_focus` to the target between 25% and 70% of the shot.
    orbit: P['orbit_deg'] around the target (360 = seamless loop), linear."""
    s = bpy.context.scene
    move = P.get('move', 'static')
    tgt = Vector(target)
    deg = P.get('orbit_deg', 60)

    def at(t, f):
        d, a, e, lk = dist, az, el, (0, 0, 0)
        if move == 'dolly-in-slow':
            k = EASE['sine'](t); d = dist * (1 - 0.18 * k); e = el + 3 * k
        elif move == 'push-in-emotional':
            k = EASE['cubic'](t); d = dist * (1 - 0.32 * k); a = az + 2.5 * math.sin(math.pi * t)
        elif move == 'crane-reveal':
            k = EASE['quart'](t); e = el - 14 * (1 - k); d = dist * (1.08 - 0.08 * k); lk = (0, 0, -0.12 * dist * (1 - k) * 0.3)
        elif move == 'orbit':
            a = az + deg * (t if deg % 360 == 0 else EASE['sine'](t))
        cam.location = sph(tgt, d, a, e)
        aim(cam, tgt + Vector(lk))
        cam.keyframe_insert('location', frame=f)
        cam.keyframe_insert('rotation_euler', frame=f)
        if cam.data.dof.use_dof:
            if move == 'rack-focus' and near_focus:
                k = EASE['cubic'](min(1, max(0, (t - 0.25) / 0.45)))
                cam.data.dof.focus_distance = near_focus + ((cam.location - tgt).length - near_focus) * k
            else:
                cam.data.dof.focus_distance = (cam.location - tgt).length
            cam.data.dof.keyframe_insert('focus_distance', frame=f)
    keyframes(s, at)


# ---------- lighting rigs ----------
RIGS = ('three-point', 'noir-rim', 'candy-high-key')


def rig(name, target, scale, pal, cam_az=0.0):
    """Lights placed relative to the camera azimuth around `target`; `scale` ~ subject size (m).
    Energies scale with distance^2 so a rig looks the same at any subject size."""
    t = Vector(target)
    d = 4.0 * scale
    k = (d / 4.0) ** 2
    warm, cool = (1.0, 0.93, 0.85, 1), (0.85, 0.92, 1.0, 1)
    acc = pal['accent']
    if name == 'three-point':
        light('AREA', 'Key', sph(t, d, cam_az - 45, 35), 650 * k, warm, size=2.2 * scale, target=t)
        light('AREA', 'Fill', sph(t, d * 1.2, cam_az + 60, 12), 160 * k, cool, size=3.0 * scale, target=t)
        light('AREA', 'Rim', sph(t, d, cam_az + 165, 40), 900 * k, (1, 1, 1, 1), size=0.6 * scale, size_y=3 * scale, target=t)
        env = studio_env(lin('#2A2A2E'), lin('#BFC3C9'), strips=1.5, strength=0.45)
    elif name == 'noir-rim':
        # 6:1 low key: a small hard top key, two strong rims from behind, an accent-tinted kicker
        light('SPOT', 'Key', sph(t, d * 1.1, cam_az - 70, 55), 900 * k, warm, size=0.15 * scale, target=t,
              spot_size=math.radians(35), spot_blend=0.6)
        light('AREA', 'RimL', sph(t, d, cam_az + 140, 20), 1300 * k, warm, size=0.4 * scale, size_y=4 * scale, target=t)
        light('AREA', 'RimR', sph(t, d, cam_az - 150, 25), 900 * k, mixc(acc, (1, 1, 1, 1), 0.4), size=0.4 * scale, size_y=4 * scale, target=t)
        light('AREA', 'Fill', sph(t, d * 1.5, cam_az + 30, 5), 25 * k, cool, size=4 * scale, target=t)
        env = studio_env(lin('#050506'), lin('#3A3530'), strips=0.8, strength=0.25)
    elif name == 'candy-high-key':
        # 2:1 high key: big overhead softbox, wrap-around front fill, soft back light
        light('AREA', 'Top', t + Vector((0, -0.4 * d, d * 0.9)), 330 * k, (1, 0.98, 0.97, 1), size=3.5 * scale, size_y=3.5 * scale, target=t)
        light('AREA', 'Front', sph(t, d * 1.1, cam_az + 15, 15), 150 * k, (1, 0.97, 0.98, 1), size=4.0 * scale, target=t)
        light('AREA', 'Back', sph(t, d, cam_az + 180, 30), 220 * k, mixc(pal['mid'], (1, 1, 1, 1), 0.5), size=3 * scale, target=t)
        env = studio_env(pal['bg'], (1, 1, 1, 1), strips=2.0, strength=0.9)
    else:
        raise SystemExit(f'unknown rig {name}; one of {RIGS}')
    return env


# ---------- shadow catcher (EEVEE) ----------
def shadow_catcher(size=40, z=0.0, density=0.85):
    """Ground that renders only shadow into alpha. EEVEE has no shadow-catcher flag, so: Shader to RGB of a white
    diffuse, compared with its unshadowed level, drives the alpha of a black holdout-like surface."""
    m, nt, o = material('ShadowCatcher', 'BLENDED')  # DITHERED renders opaque here (checked); BLENDED gives true alpha
    dif = node(nt, 'ShaderNodeBsdfDiffuse', Color=(1, 1, 1, 1))
    s2r = nt.nodes.new('ShaderNodeShaderToRGB'); link(nt, dif, s2r)
    bw = nt.nodes.new('ShaderNodeRGBToBW'); link(nt, s2r.outputs['Color'], bw)
    # alpha = density * (1 - lit/ref), ref = the plane's brightest unshadowed level (set by recipe via ref value node)
    ref = node(nt, 'ShaderNodeValue'); ref.name = 'ref'; ref.outputs[0].default_value = 1.0
    ratio = math_(nt, 'DIVIDE', bw, ref)
    inv = math_(nt, 'SUBTRACT', 1.0, ratio, use_clamp=True)
    a = math_(nt, 'MULTIPLY', inv, density, use_clamp=True)
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = node(nt, 'ShaderNodeEmission', Color=(0, 0, 0, 1))
    mx = nt.nodes.new('ShaderNodeMixShader')
    link(nt, a, mx.inputs[0]); link(nt, tr, mx.inputs[1]); link(nt, em, mx.inputs[2])
    link(nt, mx, o.inputs['Surface'])
    me = mesh_prim('plane', size=size)
    g = obj('Ground', me, (0, 0, z))
    assign(g, m)
    g.visible_glossy = False
    return g, ref
