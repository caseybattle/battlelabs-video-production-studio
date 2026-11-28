"""Studio Shot, Blender rebuild: a glazed ivory bottle with a brass pump turning on a black turntable over a
deep teal paper sweep. Big softbox at frame left paints a long window highlight down the glaze, a magenta gel
kicks a rim from behind, the floor is gloss acrylic. Camera eases in low. Same scene as ../studio-shot.html."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import *
import bmesh

DUR = 4.6


def cyclorama(mat):
    # floor from y=-8 to y=1, quarter-round radius 3 rising into a back wall at y=4
    R, prof = 3.0, []
    prof.append((-8.0, 0.0))
    for i in range(25):
        a = (i / 24) * math.pi / 2
        prof.append((1.0 + R * math.sin(a), R - R * math.cos(a)))
    prof.append((1.0 + R, 14.0))
    bm = bmesh.new(); X = (-10.0, 10.0); rows = []
    for (y, z) in prof:
        rows.append([bm.verts.new((x, y, z)) for x in X])
    for a, b in zip(rows, rows[1:]):
        bm.faces.new((a[0], a[1], b[1], b[0]))
    return mesh_from_bm('cyc', bm, mat)


def build(a):
    setup_render(a, world='#0a3836', world_strength=0.35)
    paper = material('paper', '#0d5e5a', rough=0.62, sheen=0.15)
    cyclorama(paper)
    acrylic = material('acrylic', '#0b3f3c', rough=0.04, coat=1.0)
    floor = box('floor', (12.0, 14.0, 0.01), (0, -5.0, 0.005), acrylic)

    turn = bpy.data.objects.new('turn', None); link(turn)
    deck = cylinder('deck', 1.05, 0.12, (0, 0, 0.07), material('deck', '#111214', rough=0.3, metal=0.4), bevel=0.02)
    deck.parent = turn
    ring = cylinder('ring', 1.08, 0.03, (0, 0, 0.13), material('ring', '#2a2c30', rough=0.2, metal=1.0), bevel=0.01)
    ring.parent = turn

    glaze = material('glaze', '#efe4d2', rough=0.22, coat=1.0, coat_rough=0.02, sheen=0.2)
    prof = [(0.0, 0.0), (0.40, 0.0), (0.42, 0.04), (0.425, 0.25), (0.425, 1.40), (0.41, 1.52), (0.34, 1.64),
            (0.22, 1.73), (0.165, 1.78), (0.165, 1.86), (0.0, 1.86)]
    bottle = lathe('bottle', prof, glaze, segs=96, subsurf=1)
    bottle.location = (0, 0, 0.145); bottle.parent = turn

    brass = material('brass', '#d8a656', rough=0.18, metal=1.0)
    collar = cylinder('collar', 0.19, 0.16, (0, 0, 0.145 + 1.94), brass, bevel=0.015); collar.parent = turn
    stem = cylinder('stem', 0.05, 0.22, (0, 0, 0.145 + 2.12), brass); stem.parent = turn
    head = box('head', (0.2, 0.17, 0.11), (0, 0, 0.145 + 2.27), brass, bevel=0.03); head.parent = turn
    spout = box('spout', (0.42, 0.07, 0.06), (0.28, 0, 0.145 + 2.29), brass, bevel=0.025); spout.parent = turn

    ink = material('ink', '#0b3f3c', rough=0.45)
    serif = font('georgia.ttf') or font('times.ttf')
    for body, size, z, ext in (('N°26', 0.36, 0.145 + 0.98, 0.004), ('MADE WITH CODE', 0.075, 0.145 + 0.70, 0.002)):
        t = text('label_' + body[:4], body, size, ink, serif, extrude=ext)
        t.rotation_euler = (math.pi / 2, 0, 0)
        t.location = (0, -0.47, z)
        sw = t.modifiers.new('wrap', 'SHRINKWRAP'); sw.target = bottle; sw.wrap_method = 'NEAREST_SURFACEPOINT'; sw.offset = 0.004
        t.parent = turn

    # lights: big softbox left, magenta rim behind right, teal pool on the paper, gentle top fill
    area('softbox', 2.4, (-3.8, -2.0, 2.6), (0, 0, 1.1), '#fff7ee', power=1400, size_y=5.5)
    area('rim', 0.9, (3.0, 2.6, 3.0), (0, 0, 1.3), '#ff2aa0', power=900, size_y=3.0)
    spot('pool', (0.0, -3.5, 7.0), (0.5, 3.6, 2.2), '#7ff0de', power=2600, angle=34, blend=0.9, radius=0.4)
    area('top', 3.0, (0.0, -0.5, 6.0), (0, 0, 0), '#fff4e6', power=260)
    area('kick', 1.2, (2.6, -3.2, 0.9), (0, 0, 1.0), '#9fd8d2', power=120)

    cam = camera(lens=55, dof_target=True, fstop=5.6)
    return {'turn': turn, 'cam': cam}


def pose(t, c):
    k = smooth(t / DUR)
    c['turn'].rotation_euler = (0, 0, math.radians(-38 + 62 * k))
    set_camera(c['cam'], (0.35 - 0.5 * k, -7.6 + 0.8 * k, 0.8 + 0.2 * k), (0.0, 0.0, 1.22 + 0.04 * k), focus=(0, 0, 1.1))


run(build, pose, DUR)
