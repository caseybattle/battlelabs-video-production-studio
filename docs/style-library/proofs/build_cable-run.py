"""Proof still for style 29 Cable Run (docs/style-library/LIBRARY.md): a thin steel wire climbs steeply from a low
start tower (bottom left) to a tall finish tower on a cork mountain (top right) over a card-and-cork tabletop
landscape. Four tin gondolas ride it, each with a stage card; the coral hero gondola is just arriving at the far
tower (the payoff frame). Sun from the right lights it crisply; the pale sky wall is set not to receive shadows (the 18-unit shadow
box clipped them into a hard-edged cut-off), so shadows only land on the landscape.

The hero gondola is this proof's one coral accent, so the caption chip is restyled as the far tower's sign
(card colour, ink text), as the spec places the caption on that sign. Cork speckle is a generated tile.
Run: python build_cable-run.py
"""
import os, math
import numpy as np
from PIL import Image, ImageFilter
import _proofkit as K

SLUG = "cable-run"
CORK, CARDL, SKYW, INK, WOOD = "#cfa77a", "#e9dcc4", "#e3eef4", "#1d1b18", "#b98a5a"
WALL = "#cde3f0"      # sky-wall family, one step richer so the lit wall does not grey out
os.makedirs(K.TEX, exist_ok=True)


def bake():
    rng = np.random.default_rng(11)
    n = rng.random((256, 256))
    v = np.where(n > 0.86, 150, 235) + rng.normal(0, 10, (256, 256))
    im = Image.fromarray(v.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    im = Image.fromarray((np.asarray(im).astype(np.float32) * 0.5 + 255 * 0.5 * (np.asarray(im) > 0)).clip(0, 255)
                         .astype(np.uint8)) if False else im
    im.convert("RGB").save(os.path.join(K.TEX, "cable-run_cork.png"))


bake()
CORKT = dict(tex="tex/cable-run_cork.png", textureRepeat=4, rough=0.95)
layers = []
sign = K.chip("Start to finish", 0.2, size=44)
sign["props"].update({"bg": "#fbf6ea", "color": INK, "bgRadius": 6})
layers.append(sign)

# sky wall + tabletop
layers += [
    K.mesh("wall", "plane", [0, 6, -8.0], [50, 50, 1], WALL, rough=0.95, cast=False, recv=False),
    K.mesh("table", "box", [0, -0.5, 0], [20, 1.0, 9], "#d9c3a0", rough=0.9),
]
# card clouds pinned to the wall
layers += [K.mesh(f"cloud{i}", "capsule", [x, y, -3.3], [0.7 * w, 1.0 * w * 3, 0.15], "#fbf8f2", rot=[0, 0, 90],
                  rough=0.95) for i, (x, y, w) in enumerate([(-1.6, 10.2, 0.8), (-0.6, 10.55, 0.55)])]
layers.append(K.mesh("sun", "cylinder", [-1.9, 7.9, -3.2], [1.5, 0.08, 1.5], "#f6d77e", rot=[90, 0, 0],
                     rough=0.9))
# card landscape: flat cut-out hills standing at several depths, cork mountain under the far tower
HILLS = [(-2.2, -0.6, -2.4, 3.2, "#efe5d1"), (0.6, -1.2, -2.2, 3.6, "#e2d3b6"), (-3.4, -1.6, -1.4, 3.0, CARDL),
         (-0.6, -2.0, 0.8, 3.0, "#e6d8bd"), (3.6, -1.4, 0.5, 2.6, "#efe5d1")]
for i, (x, y, z, r, col) in enumerate(HILLS):
    layers.append(K.mesh(f"hill{i}", "cylinder", [x, y, z], [r * 2, 0.06, r * 2], col, rot=[90, 0, 0], rough=0.92))
layers += [
    K.mesh("cork", "cone", [2.5, 2.2, -0.6], [5.2, 4.6, 3.0], CORK, **CORKT),
    K.mesh("cork2", "cone", [0.9, 1.0, -1.2], [3.2, 2.2, 2.0], "#c39a6c", **CORKT),
    K.mesh("cork3", "sphere", [-2.6, 0.2, 0.6], [1.6, 0.9, 1.0], CORK, **CORKT),
]
# little card trees
for i, (x, z, s) in enumerate([(-1.4, 1.2, 0.6), (-0.9, 1.6, 0.45), (0.2, 1.4, 0.55), (3.0, 1.8, 0.5)]):
    layers += [K.mesh(f"tree{i}", "cone", [x, s * 0.9, z], [s, s * 1.6, s], "#a9bf95", rough=0.9),
               K.mesh(f"trk{i}", "cylinder", [x, 0.1, z], [0.08, 0.25, 0.08], WOOD, rough=0.9)]


def tower(tid, x, y0, h, top):
    out = []
    for dx in (-0.35, 0.35):
        out.append(K.mesh(f"{tid}_post{dx}", "box", [x + dx * (1 - 0.0), y0 + h / 2, 0], [0.16, h, 0.16], WOOD,
                          rough=0.7))
    for k in range(int(h / 0.9)):
        yy = y0 + 0.5 + k * 0.9
        out.append(K.mesh(f"{tid}_bar{k}", "box", [x, yy, 0.06], [0.8, 0.08, 0.06], "#a77a4c", rough=0.7))
        out.append(K.mesh(f"{tid}_x{k}", "box", [x, yy + 0.45, 0.07], [0.06, 0.95, 0.05], "#a77a4c",
                          rot=[0, 0, 38 if k % 2 else -38], rough=0.7))
    out += [K.mesh(f"{tid}_cap", "box", [x, top - 0.25, 0], [1.1, 0.14, 0.4], WOOD, rough=0.7),
            K.mesh(f"{tid}_wheel", "cylinder", [x, top, 0.12], [0.55, 0.1, 0.55], "#8d9aa6", rot=[90, 0, 0],
                   rough=0.35, metal=0.8),
            K.mesh(f"{tid}_hub", "cylinder", [x, top, 0.2], [0.14, 0.12, 0.14], "#f2c94c", rot=[90, 0, 0], rough=0.4)]
    return out


A = (-2.25, 3.0)                    # start pulley top
B = (2.35, 9.75)                    # finish pulley top
layers += tower("t1", A[0], 0.0, 2.75, A[1])
layers += tower("t2", B[0], 4.3, 5.2, B[1])
dx, dy = B[0] - A[0], B[1] - A[1]
L = math.hypot(dx, dy)
ang = math.degrees(math.atan2(dy, dx))
layers.append(K.mesh("wire", "cylinder", [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 + 0.27, 0.12],
                     [0.026, L, 0.026], "#7c8894", rot=[0, 0, ang - 90], rough=0.25, metal=0.9))

ENAMEL = ["#7fb7c9", "#f2d27a", "#9fd1b0", K.CORAL]
STAGES = ["SOUND", "VISUALS", "SCRIPT", "IDEA"]
for i, (t, col, word) in enumerate(zip([0.16, 0.38, 0.6, 0.86], ENAMEL, STAGES)):
    wx, wy = A[0] + dx * t, A[1] + dy * t + 0.27
    gid = f"g{i}"
    layers += [
        K.mesh(f"{gid}_trolley", "roundedBox", [wx, wy + 0.04, 0.12], [0.36, 0.18, 0.22], "#6f7b86",
               rot=[0, 0, ang], rough=0.35, metal=0.8),
        K.mesh(f"{gid}_hang", "cylinder", [wx, wy - 0.4, 0.12], [0.04, 0.8, 0.04], "#6f7b86", rough=0.35,
               metal=0.8),
        K.mesh(f"{gid}_body", "roundedBox", [wx, wy - 1.05, 0.12], [0.95, 0.62, 0.6], col, rough=0.35,
               clearcoat=0.5),
        K.mesh(f"{gid}_roof", "roundedBox", [wx, wy - 0.72, 0.12], [1.05, 0.1, 0.66], "#f4f1ea", rough=0.4),
        K.mesh(f"{gid}_card", "box", [wx, wy - 0.98, 0.44], [0.86, 0.3, 0.02], "#fbf6ea", rough=0.9),
        K.mesh(f"{gid}_txt", "text3d", [wx, wy - 0.98, 0.46], [0.17, 0.17, 1], INK, text3d=word, depth3d=0.006,
               rough=0.8, cast=False),
    ]
# finish sign board on the far tower (the chip sits on it)
SIGN = (B[0] - 0.2, 6.9, 0.35)
layers += [
    K.mesh("signboard", "box", SIGN, [2.6, 0.62, 0.06], "#fbf6ea", rough=0.85),
    K.mesh("signrim", "box", [SIGN[0], SIGN[1], SIGN[2] - 0.03], [2.75, 0.76, 0.05], WOOD, rough=0.7),
]

TGT = (0.1, 5.2, 0)
layers += [K.key_light((7.0, 9.5, 13.0), TGT, 4.0, "#fff1d8"), K.fill_light(0.45, "#eef5f9", "#dccbb0")]
CAM = ((0.1, 5.4, 26.0), TGT); FOV = 28
layers.append(K.camera(CAM[0], CAM[1], FOV))
px, py = K.project(SIGN, CAM[0], CAM[1], FOV)
sign["props"].update({"x": round(px / K.W, 3), "y": round(py / K.H, 3)})
print("sign chip at", sign["props"]["x"], sign["props"]["y"])
scene = {"name": "Cable Run proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": WALL},
         "world": {"env": "studio", "envIntensity": 0.2, "exposure": 1.04, "floor": False, "shadowSoftness": 0.25,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.06, "saturation": 1.08, "temperature": 0.02, "vignette": 0.05, "grain": 0.015,
                   "bloom": 0, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
