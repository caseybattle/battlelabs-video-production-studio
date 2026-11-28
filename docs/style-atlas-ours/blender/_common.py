"""Shared helpers for the kit's Blender rebuilds (photoreal Cycles versions of the material styles).

Each style script defines build() and pose(t) and calls run(build, pose, duration). Like the three.js pages,
every frame is a pure function of t, so frames can be rendered in any order and resumed.

  blender -b --factory-startup -P <style>.py -- --out <dir> [--w 720 --h 1280 --fps 30 --samples 48]
                                                 [--frames a-b] [--still 2.5]
Normally called through ../render_blender.py, which also encodes the MP4.
"""
import bpy, bmesh, sys, os, math, argparse
from mathutils import Vector

FONT_DIR = os.environ.get('MF_FONT_DIR', 'C:/Windows/Fonts')


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--w', type=int, default=720); ap.add_argument('--h', type=int, default=1280)
    ap.add_argument('--fps', type=int, default=30); ap.add_argument('--samples', type=int, default=48)
    ap.add_argument('--frames', default=None); ap.add_argument('--still', type=float, default=None)
    return ap.parse_args(argv)


def log(*a):
    print('[bl]', *a, flush=True)


def srgb(c):
    c = c.lstrip('#'); v = [int(c[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    f = lambda u: u / 12.92 if u <= 0.04045 else ((u + 0.055) / 1.055) ** 2.4
    return (f(v[0]), f(v[1]), f(v[2]), 1.0)


# easing, matching _lib/clip.js
def clamp01(x): return max(0.0, min(1.0, x))
def seg(t, a, b): return clamp01((t - a) / (b - a))
def smooth(x): x = clamp01(x); return x * x * (3 - 2 * x)
def ease_out(x): x = clamp01(x); return 1 - (1 - x) ** 3
def back(x, c=1.7): x = clamp01(x); return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_render(a, world=None, world_strength=1.0, exposure=0.0, look=None):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = a.samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.use_denoising = True
    try: sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception: pass
    sc.cycles.max_bounces = 10; sc.cycles.transmission_bounces = 10; sc.cycles.glossy_bounces = 6
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = a.w, a.h, 100
    sc.render.fps = a.fps
    sc.render.use_persistent_data = True
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_depth = '8'
    sc.view_settings.view_transform = 'AgX'
    if look:
        try: sc.view_settings.look = look
        except Exception: pass
    sc.view_settings.exposure = exposure
    w = bpy.data.worlds.new('world'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = srgb(world or '#000000'); bg.inputs['Strength'].default_value = world_strength
    return sc


def material(name, color='#ffffff', rough=0.5, metal=0.0, coat=0.0, coat_rough=0.03, trans=0.0, ior=1.45,
             emit=None, strength=0.0, sss=0.0, sheen=0.0, alpha=1.0, bump=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    def setin(k, v):
        if k in p.inputs: p.inputs[k].default_value = v
    setin('Base Color', srgb(color)); setin('Roughness', rough); setin('Metallic', metal)
    setin('Coat Weight', coat); setin('Coat Roughness', coat_rough)
    setin('Transmission Weight', trans); setin('IOR', ior)
    setin('Subsurface Weight', sss); setin('Sheen Weight', sheen); setin('Alpha', alpha)
    if sss: setin('Subsurface Radius', (0.4, 0.25, 0.15))
    if emit:
        setin('Emission Color', srgb(emit)); setin('Emission Strength', strength)
    if bump:  # bump = (scale, strength): procedural noise bump, for clay fingerprints and paper
        nt = m.node_tree; n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = bump[0]
        if 'Detail' in n.inputs: n.inputs['Detail'].default_value = 8
        b = nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump[1]
        nt.links.new(n.outputs['Fac'], b.inputs['Height']); nt.links.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def link(ob):
    bpy.context.scene.collection.objects.link(ob); return ob


def mesh_from_bm(name, bm, mat=None, smooth_shade=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if smooth_shade:
        for f in me.polygons: f.use_smooth = True
    ob = link(bpy.data.objects.new(name, me))
    if mat: ob.data.materials.append(mat)
    return ob


def lathe(name, profile, mat=None, segs=96, subsurf=1):
    """profile: [(radius, z), ...] from bottom to top; revolved around Z."""
    bm = bmesh.new(); rings = []
    for (r, z) in profile:
        ring = [bm.verts.new((r * math.cos(2 * math.pi * i / segs), r * math.sin(2 * math.pi * i / segs), z)) for i in range(segs)]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((a[i], a[j], b[j], b[i]))
    for ring, flip in ((rings[0], True), (rings[-1], False)):
        if ring[0].co.xy.length > 1e-5:
            f = bm.faces.new(ring[::-1] if flip else ring)
    bm.normal_update()
    ob = mesh_from_bm(name, bm, mat)
    if subsurf:
        md = ob.modifiers.new('sub', 'SUBSURF'); md.levels = md.render_levels = subsurf
    return ob


def box(name, size, loc=(0, 0, 0), mat=None, bevel=0.0, segs=4):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    ob = mesh_from_bm(name, bm, mat, smooth_shade=bevel > 0); ob.location = loc
    if bevel:
        md = ob.modifiers.new('bev', 'BEVEL'); md.width = bevel; md.segments = segs; md.limit_method = 'NONE'
    return ob


def cylinder(name, r, h, loc=(0, 0, 0), mat=None, segs=96, bevel=0.0):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r, depth=h)
    ob = mesh_from_bm(name, bm, mat); ob.location = loc
    if bevel:
        md = ob.modifiers.new('bev', 'BEVEL'); md.width = bevel; md.segments = 4; md.limit_method = 'ANGLE'
        ob.data.polygons.foreach_set('use_smooth', [True] * len(ob.data.polygons))
    return ob


def font(file):
    path = os.path.join(FONT_DIR, file)
    return bpy.data.fonts.load(path) if os.path.exists(path) else None


def text(name, body, size, mat=None, fnt=None, extrude=0.0, bevel=0.0, align='CENTER'):
    cu = bpy.data.curves.new(name, 'FONT'); cu.body = body; cu.size = size
    cu.align_x = align; cu.align_y = 'CENTER'; cu.extrude = extrude; cu.bevel_depth = bevel
    if fnt: cu.font = fnt
    ob = link(bpy.data.objects.new(name, cu))
    if mat: ob.data.materials.append(mat)
    return ob


def area(name, size, loc, target, color='#ffffff', power=500, shape='RECTANGLE', size_y=None):
    li = bpy.data.lights.new(name, 'AREA'); li.shape = shape; li.size = size
    if size_y is not None: li.size_y = size_y
    li.color = srgb(color)[:3]; li.energy = power
    ob = link(bpy.data.objects.new(name, li)); ob.location = loc; aim(ob, target); return ob


def spot(name, loc, target, color='#ffffff', power=800, angle=40, blend=0.5, radius=0.1):
    li = bpy.data.lights.new(name, 'SPOT'); li.spot_size = math.radians(angle); li.spot_blend = blend
    li.color = srgb(color)[:3]; li.energy = power; li.shadow_soft_size = radius
    ob = link(bpy.data.objects.new(name, li)); ob.location = loc; aim(ob, target); return ob


def aim(ob, target):
    d = Vector(target) - ob.location
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def camera(lens=50, dof_target=None, fstop=4.0):
    cd = bpy.data.cameras.new('cam'); cd.lens = lens; cd.sensor_fit = 'AUTO'
    if dof_target is not None:
        cd.dof.use_dof = True; cd.dof.aperture_fstop = fstop
    ob = link(bpy.data.objects.new('cam', cd)); bpy.context.scene.camera = ob
    return ob


def set_camera(cam, pos, target, focus=None):
    cam.location = pos; aim(cam, target)
    if focus is not None and cam.data.dof.use_dof:
        cam.data.dof.focus_distance = (Vector(focus) - Vector(pos)).length


def run(build, pose, duration):
    a = args(); reset(); ctx = build(a) or {}
    os.makedirs(a.out, exist_ok=True)
    sc = bpy.context.scene
    if a.still is not None:
        pose(a.still, ctx); sc.render.filepath = os.path.join(a.out, 'still_%05.2f.png' % a.still)
        bpy.ops.render.render(write_still=True); log('still', sc.render.filepath); log('finished'); return
    n = int(round(duration * a.fps))
    lo, hi = (0, n - 1)
    if a.frames:
        lo, hi = [int(x) for x in a.frames.split('-')]
    for f in range(lo, hi + 1):
        path = os.path.join(a.out, 'f_%05d.png' % f)
        if os.path.exists(path): continue
        pose(f / a.fps, ctx); sc.render.filepath = path
        bpy.ops.render.render(write_still=True); log('frame', f, '/', hi)
    log('finished')
