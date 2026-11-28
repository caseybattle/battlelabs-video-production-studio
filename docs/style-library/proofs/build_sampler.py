"""Proof still for style 23 Sampler (docs/style-library/LIBRARY.md): the pulled-back frame of a cross-stitch hoop.
A little house, sun and ground are stitched in raised thread X's; the word MAKE is being stitched in coral, with the
needle parked where the last stitches go. Spools and scissors sit on the table. Each stitch is two crossed thin
boxes; the linen weave is a generated texture. Run: python build_sampler.py"""
import os, math
from PIL import Image, ImageDraw, ImageFilter
import _proofkit as K

SLUG = "sampler"
LINEN, BEECH, TABLE = "#efe5d2", "#d9b98c", "#f1e3cb"
os.makedirs(K.TEX, exist_ok=True)
T = lambda n: os.path.join(K.TEX, f"{SLUG}_{n}.png")
ART = [
    "......................",
    "................YY....",
    "...............YYYY...",
    "...............YYYY...",
    "................YY....",
    "..........R...........",
    ".........RRR..........",
    "........RRRRR.........",
    ".......RRRRRRR........",
    "......RRRRRRRRR.......",
    ".....RRRRRRRRRRR......",
    "......WWWWWWWWW.......",
    "......WLLWWWLLW.......",
    "......WLLWWWLLW.......",
    "......WWWWDDWWW.......",
    "......WWWWDDWWW.......",
    "..GGGGGGGGGGGGGGGGGG..",
    "......................",
]
FONT = {"M": ["X...X", "XX.XX", "X.X.X", "X...X", "X...X"], "A": [".X.", "X.X", "XXX", "X.X", "X.X"],
        "K": ["X.X", "X.X", "XX.", "X.X", "X.X"], "E": ["XXX", "X..", "XX.", "X..", "XXX"]}
word = [""] * 5
for ch in "MAKE":
    for i in range(5):
        word[i] += FONT[ch][i].replace("X", "C") + "."
ART += [".." + w[:-1].ljust(20, ".") for w in word]
# the last stitches of the E are still to come: leave them out
TODO = {(22, 17), (22, 18)}
COL = {"Y": "#f5b82e", "R": "#7b4fc9", "W": "#1f9e9a", "L": "#bfe6f2", "D": "#2d6cdf", "G": "#3fa34d",
       "C": K.CORAL}
CELL = 0.09
R_IN = 1.45                                   # fabric radius inside the hoop


def bake():
    n = 1024
    im = Image.new("RGB", (n, n), LINEN); d = ImageDraw.Draw(im)
    step = 8
    for i in range(0, n, step):
        d.line([i, 0, i, n], fill="#e2d5bd", width=2)
        d.line([0, i, n, i], fill="#e6dac3", width=2)
    im = im.filter(ImageFilter.GaussianBlur(0.6))
    a = Image.new("L", (n, n), 0); ImageDraw.Draw(a).ellipse([2, 2, n - 2, n - 2], fill=255)
    im.putalpha(a); im.save(T("linen"))


bake()
layers = []
# hoop: a ring of short beech segments plus a brass clasp at the top
NSEG, RH = 56, R_IN + 0.08
for i in range(NSEG):
    a = 2 * math.pi * i / NSEG
    layers.append(K.mesh(f"hoop{i}", "box", [RH * math.cos(a), RH * math.sin(a), 0.07],
                         [0.16, 2 * math.pi * RH / NSEG * 1.08, 0.2], BEECH, rot=[0, 0, math.degrees(a)],
                         rough=0.6, clearcoat=0.2))
layers += [
    K.mesh("clasp_a", "box", [-0.09, RH + 0.18, 0.08], [0.1, 0.3, 0.22], BEECH, rough=0.6),
    K.mesh("clasp_b", "box", [0.09, RH + 0.18, 0.08], [0.1, 0.3, 0.22], BEECH, rough=0.6),
    K.mesh("screw", "cylinder", [0, RH + 0.22, 0.1], [0.05, 0.5, 0.05], "#c7a35a", rot=[0, 0, 90], rough=0.3,
           metal=0.8),
    K.mesh("screw_head", "cylinder", [0.3, RH + 0.22, 0.1], [0.11, 0.08, 0.11], "#c7a35a", rot=[0, 0, 90],
           rough=0.3, metal=0.8),
    K.mesh("fabric", "plane", [0, 0, 0.0], [2 * R_IN + 0.1, 2 * R_IN + 0.1, 1], "#ffffff",
           tex=f"tex/{SLUG}_linen.png", rough=0.95, cast=False, opacity=0.995),
    K.mesh("table", "plane", [0, 0, -0.04], [14, 18, 1], TABLE, rough=0.8, cast=False),
]
# stitches
rows, cols = len(ART), len(ART[0])
x0, y0 = -(cols - 1) / 2 * CELL, (rows - 1) / 2 * CELL + 0.06
L, Wd, Hh = CELL * 1.18, CELL * 0.26, CELL * 0.22
for r, line in enumerate(ART):
    for c, ch in enumerate(line):
        if ch == "." or (r, c) in TODO:
            continue
        x, y = x0 + c * CELL, y0 - r * CELL
        for k, ang in enumerate((45, -45)):
            layers.append(K.mesh(f"s{r}_{c}_{k}", "box", [x, y, 0.012 + k * 0.012], [L, Wd, Hh], COL[ch],
                                 rot=[0, 0, ang], rough=0.9))
# needle parked at the next stitch, coral tail running out to a spool
nx, ny = x0 + 17 * CELL, y0 - 22 * CELL
layers += [
    K.mesh("needle", "cylinder", [nx + 0.35, ny + 0.22, 0.06], [0.03, 0.85, 0.03], "#e8eaee", rot=[0, 0, -58],
           rough=0.3, metal=0.5),
    K.mesh("tail", "box", [nx + 0.85, ny - 0.55, 0.03], [0.022, 1.9, 0.022], K.CORAL, rot=[0, 0, 32], rough=0.9),
]
# spools at the top, scissors at the bottom
for i, (sx, sy, col) in enumerate([(-1.25, 2.55, "#3fa34d"), (-0.45, 2.75, "#f5b82e"), (0.45, 2.7, "#7b4fc9"),
                                   (1.3, 2.5, "#1f9e9a")]):
    layers += [K.mesh(f"sp{i}", "cylinder", [sx, sy, 0.22], [0.3, 0.44, 0.3], col, rot=[90, 0, 0], rough=0.85),
               K.mesh(f"spc{i}", "cylinder", [sx, sy, 0.45], [0.36, 0.04, 0.36], "#f6ecd8", rot=[90, 0, 0],
                      rough=0.6),
               K.mesh(f"sph{i}", "cylinder", [sx, sy, 0.47], [0.07, 0.04, 0.07], "#b48a5a", rot=[90, 0, 0],
                      rough=0.6)]
SG = "scissors"
layers += [
    K.group(SG, [-0.55, -2.45, 0.05], [0, 0, 18]),
    K.mesh("hA", "torus", [-0.25, -0.35, 0], [0.32, 0.32, 0.3], "#2d6cdf", parent=SG, rough=0.4),
    K.mesh("hB", "torus", [0.25, -0.35, 0], [0.32, 0.32, 0.3], "#2d6cdf", parent=SG, rough=0.4),
    K.mesh("bA", "box", [0.12, 0.45, 0.02], [0.09, 1.25, 0.03], "#e3e6ea", parent=SG, rot=[0, 0, -9],
           rough=0.35, metal=0.45),
    K.mesh("bB", "box", [-0.12, 0.45, 0.04], [0.09, 1.25, 0.03], "#e3e6ea", parent=SG, rot=[0, 0, 9],
           rough=0.35, metal=0.45),
    K.mesh("pivot", "cylinder", [0, -0.05, 0.07], [0.05, 0.03, 0.05], "#8d9096", parent=SG, rot=[90, 0, 0],
           metal=0.9, rough=0.3),
]
layers.insert(0, {"id": "caption", "type": "text", "props": {
    "text": "Stitch by stitch", "font": "Inter", "weight": "800", "size": 64, "color": K.INK, "bg": "#ffffff", "bgOpacity": 0, "bgPad": 0,
    "x": 0.62, "y": 0.80, "maxWidth": 0.6, "align": "center", "lineHeight": 1.0, "reveal": "none", "exit": "none",
    "shadow": 0, "glow": 0}})
TGT = (0, 0, 0)
layers += [K.key_light((-9.0, 2.5, 4.2), TGT, 4.2, "#ffe2b8"), K.fill_light(0.4, "#fff6ea", "#e9d9bd")]
CAM = ((0, -3.2, 12.4), (0, 0.05, 0)); FOV = 30
layers.append(K.camera(CAM[0], CAM[1], FOV))
scene = {"name": "Sampler proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": TABLE},
         "world": {"env": "studio", "envIntensity": 0.2, "exposure": 1.0, "floor": False, "shadowSoftness": 0.5,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.05, "saturation": 1.08, "temperature": 0.02, "vignette": 0.05, "grain": 0.012,
                   "bloom": 0, "sharpen": 0.2},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
