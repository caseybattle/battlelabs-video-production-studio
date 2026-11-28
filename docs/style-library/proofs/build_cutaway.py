"""Proof still for style 31 Cutaway (docs/style-library/LIBRARY.md): a painted wooden doll's-house building cut open
down its front, three floors of two rooms each, with timber cut faces and floorboards. Each room has its own small
warm (or slightly cooler) practical point light. The active room (middle floor, left: the edit studio) is "on":
its lamp is brighter, its screen glows and its chair is the one coral object; the caption hangs on its sign.

The coral chair is this proof's one accent, so the caption chip is restyled as a cream sign with ink text.
Floorboards are a generated near-white plank tile tinted timber. Run: python build_cutaway.py
"""
import os, math
import numpy as np
from PIL import Image, ImageDraw
import _proofkit as K

SLUG = "cutaway"
TIMBER, SAGE, PEACH, BUTTER, INK = "#e5cfab", "#d3dfcf", "#f4d6c0", "#f3e6b8", "#1d1b18"
os.makedirs(K.TEX, exist_ok=True)


def bake():
    im = Image.new("L", (512, 512), 240); d = ImageDraw.Draw(im)
    rng = np.random.default_rng(2)
    for k in range(8):
        y = k * 64
        d.rectangle([0, y, 511, y + 63], fill=int(rng.integers(222, 250)))
        d.line([(0, y), (511, y)], fill=170, width=3)
        x = int(rng.integers(40, 470))
        d.line([(x, y), (x, y + 63)], fill=185, width=2)
    im.convert("RGB").save(os.path.join(K.TEX, "cutaway_boards.png"))


bake()
RW, RH, RD, T = 3.6, 3.0, 2.6, 0.25
BW = 2 * RW + 3 * T
FLOORS = 3
BH = FLOORS * (RH + T) + T
WALLS = [[PEACH, SAGE], [SAGE, BUTTER], [BUTTER, PEACH]]          # [floor][col], alternating
ACTIVE = (1, 0)
layers = []
sign = K.chip("One roof", 0.4, size=38)
sign["props"].update({"bg": "#fbf6ea", "color": INK, "bgRadius": 6})
layers.append(sign)


def rc(f, c):
    return (-BW / 2 + T + RW / 2 + c * (RW + T), T + f * (RH + T))     # room centre x, floor top y


# shell: slabs (floor/ceiling), side and middle walls, back walls, floorboards
for f in range(FLOORS + 1):
    y = f * (RH + T) + T / 2
    layers.append(K.mesh(f"slab{f}", "box", [0, y, -RD / 2], [BW, T, RD], TIMBER, rough=0.8))
for c in range(3):
    x = -BW / 2 + T / 2 + c * (RW + T)
    layers.append(K.mesh(f"wall{c}", "box", [x, BH / 2, -RD / 2], [T, BH, RD], TIMBER, rough=0.8))
for f in range(FLOORS):
    for c in range(2):
        x, y0 = rc(f, c)
        layers += [
            K.mesh(f"back{f}{c}", "box", [x, y0 + RH / 2, -RD - 0.05], [RW, RH, 0.1], WALLS[f][c], rough=0.9),
            K.mesh(f"boards{f}{c}", "plane", [x, y0 + 0.005, -RD / 2], [RW, RD, 1], "#d9b98c", rot=[-90, 0, 0],
                   tex="tex/cutaway_boards.png", rough=0.8, cast=False),
            # skirting on the back wall
            K.mesh(f"skirt{f}{c}", "box", [x, y0 + 0.1, -RD + 0.04], [RW, 0.2, 0.06], "#fbf6ea", rough=0.8),
        ]
# roof (gable) and ground
layers += [
    K.mesh("roofL", "box", [-BW / 4 - 0.05, BH + 1.0, -RD / 2], [BW / 2 / math.cos(math.radians(30)) + 0.6, 0.3, RD + 0.4],
           "#c98f6a", rot=[0, 0, 30], rough=0.7),
    K.mesh("roofR", "box", [BW / 4 + 0.05, BH + 1.0, -RD / 2], [BW / 2 / math.cos(math.radians(30)) + 0.6, 0.3, RD + 0.4],
           "#c98f6a", rot=[0, 0, -30], rough=0.7),
    K.mesh("gable", "box", [0, BH + 0.75, -RD - 0.05], [BW - 0.6, 1.5, 0.1], PEACH, rough=0.9),
    K.mesh("ground", "box", [0, -0.3, 0], [30, 0.6, 14], "#bcd3a8", rough=0.95),
    K.mesh("bgwall", "plane", [0, 8, -9], [40, 30, 1], "#dcebf4", rough=0.95, cast=False, recv=False),
]


def lamp(f, c, on):
    x, y0 = rc(f, c)
    ytop = y0 + RH
    by = ytop - 0.75
    return [
        K.mesh(f"cord{f}{c}", "cylinder", [x, ytop - 0.25, -RD / 2], [0.03, 0.5, 0.03], INK, rough=0.6, cast=False),
        K.mesh(f"shade{f}{c}", "cone", [x, by + 0.12, -RD / 2], [0.7, 0.4, 0.7], "#fbf6ea", rough=0.6, cast=False,
               rot=[0, 0, 0]),
        K.mesh(f"bulb{f}{c}", "sphere", [x, by - 0.05, -RD / 2], [0.2, 0.2, 0.2], "#fff3d6", rough=0.3, cast=False,
               emissive="#ffe2a8", emissiveIntensity=3.0 if on else 0.8),
    ]


PRAC = {}
for f in range(FLOORS):
    for c in range(2):
        on = (f, c) == ACTIVE
        layers += lamp(f, c, on)
        x, y0 = rc(f, c)
        warm = ((f + c) % 2 == 0)
        layers.append({"id": f"prac{f}{c}", "type": "light", "props": {
            "kind": "point", "intensity": 22.0 if on else 3.0, "color": "#ffc98a" if on else ("#ffd7a0" if warm else "#fff0e0"),
            "position": K.r4([x, y0 + RH - 1.0, -RD / 2 + (1.0 if on else 0.4)]), "target": K.r4([x, y0, -RD / 2]),
            "castShadow": False}})

# --- furniture, only what each beat needs -------------------------------------------------------------------
def at(f, c, dx, dy, dz):
    x, y0 = rc(f, c)
    return [x + dx, y0 + dy, -RD / 2 + dz]

# ground left: print room (printer feeding a sheet, paper stack)
layers += [
    K.mesh("prt_table", "box", at(0, 0, -0.4, 0.45, -0.3), [1.8, 0.9, 1.0], "#b98a5a", rough=0.7),
    K.mesh("printer", "roundedBox", at(0, 0, -0.4, 1.15, -0.4), [1.1, 0.5, 0.7], "#f2f1ee", rough=0.5),
    K.mesh("sheet", "box", at(0, 0, -0.4, 1.32, 0.05), [0.6, 0.01, 0.55], "#ffffff", rot=[-20, 0, 0], rough=0.9),
    K.mesh("stack", "box", at(0, 0, 1.0, 0.25, -0.6), [0.7, 0.5, 0.5], "#fbf6ea", rough=0.9),
]
# ground right: kitchen (counter, kettle, mugs)
layers += [
    K.mesh("counter", "box", at(0, 1, 0, 0.5, -0.65), [3.2, 1.0, 1.0], "#a9bf95", rough=0.6),
    K.mesh("top", "box", at(0, 1, 0, 1.03, -0.65), [3.3, 0.06, 1.05], "#fbf6ea", rough=0.4),
    K.mesh("kettle", "sphere", at(0, 1, -0.6, 1.3, -0.6), [0.5, 0.45, 0.5], "#5d8fd6", rough=0.3, clearcoat=0.6),
    K.mesh("spout", "cylinder", at(0, 1, -0.3, 1.35, -0.6), [0.07, 0.3, 0.07], "#5d8fd6", rot=[0, 0, -50]),
    K.mesh("mug1", "cylinder", at(0, 1, 0.5, 1.17, -0.5), [0.2, 0.22, 0.2], "#f2c94c", rough=0.4),
    K.mesh("mug2", "cylinder", at(0, 1, 0.85, 1.17, -0.6), [0.2, 0.22, 0.2], "#fbf6ea", rough=0.4),
]
# middle left: ACTIVE edit studio (desk, glowing screen, coral chair, hanging sign)
layers += [
    K.mesh("desk", "box", at(1, 0, 0.2, 0.75, -0.6), [2.4, 0.08, 0.9], "#b98a5a", rough=0.6),
    K.mesh("deskL", "box", at(1, 0, -0.9, 0.37, -0.6), [0.08, 0.74, 0.8], "#b98a5a", rough=0.6),
    K.mesh("deskR", "box", at(1, 0, 1.3, 0.37, -0.6), [0.08, 0.74, 0.8], "#b98a5a", rough=0.6),
    K.mesh("monitor", "box", at(1, 0, 0.25, 1.35, -0.85), [1.3, 0.8, 0.06], "#2e3238", rough=0.4),
    K.mesh("screen", "box", at(1, 0, 0.25, 1.35, -0.81), [1.18, 0.68, 0.02], "#bfe6ff", rough=0.3,
           emissive="#8fd0ff", emissiveIntensity=1.4, cast=False),
    K.mesh("stand", "box", at(1, 0, 0.25, 0.88, -0.88), [0.12, 0.2, 0.08], "#2e3238"),
    K.mesh("chair_s", "roundedBox", at(1, 0, 0.3, 0.5, 0.15), [0.75, 0.12, 0.7], K.CORAL, rough=0.45),
    K.mesh("chair_b", "roundedBox", at(1, 0, 0.3, 0.95, 0.48), [0.75, 0.8, 0.1], K.CORAL, rough=0.45),
    K.mesh("chair_p", "cylinder", at(1, 0, 0.3, 0.25, 0.15), [0.08, 0.5, 0.08], "#2e3238"),
    K.mesh("signboard", "box", at(1, 0, 1.0, 2.3, 0.9), [1.55, 0.42, 0.04], "#fbf6ea", rough=0.8, cast=False),
    K.mesh("signcordL", "cylinder", at(1, 0, 0.45, 2.72, 0.9), [0.02, 0.4, 0.02], INK, cast=False),
    K.mesh("signcordR", "cylinder", at(1, 0, 1.55, 2.72, 0.9), [0.02, 0.4, 0.02], INK, cast=False),
]
# middle right: library (bookshelf with coloured books, armchair)
BOOK = ["#5d8fd6", "#f2c94c", "#6cbf84", "#9c86cf", "#e9b8b0", "#5bb8b0"]
layers.append(K.mesh("shelf", "box", at(1, 1, 0.7, 1.15, -1.0), [1.8, 2.3, 0.5], "#b98a5a", rough=0.7))
for r in range(3):
    for k in range(7):
        h = 0.45 + 0.08 * ((k * 3 + r) % 3)
        layers.append(K.mesh(f"book{r}{k}", "box", at(1, 1, 0.05 + k * 0.21, 0.3 + r * 0.72 + h / 2, -0.75),
                             [0.17, h, 0.4], BOOK[(k + r * 2) % 6], rough=0.6))
layers += [
    K.mesh("arm", "roundedBox", at(1, 1, -0.9, 0.45, -0.1), [1.0, 0.9, 0.9], "#5bb8b0", rough=0.8),
    K.mesh("armb", "roundedBox", at(1, 1, -0.9, 0.95, -0.45), [1.0, 0.9, 0.25], "#5bb8b0", rough=0.8),
]
# top left: meeting room (round table, four stools, a plan on the wall)
layers += [
    K.mesh("table", "cylinder", at(2, 0, 0, 0.75, -0.4), [1.9, 0.08, 1.2], "#b98a5a", rough=0.6),
    K.mesh("tleg", "cylinder", at(2, 0, 0, 0.37, -0.4), [0.12, 0.74, 0.12], "#8d6a45"),
    K.mesh("stool1", "cylinder", at(2, 0, -1.2, 0.3, -0.3), [0.5, 0.6, 0.5], "#9c86cf", rough=0.6),
    K.mesh("stool2", "cylinder", at(2, 0, 1.2, 0.3, -0.3), [0.5, 0.6, 0.5], "#f2c94c", rough=0.6),
    K.mesh("board", "box", at(2, 0, 0, 1.75, -1.24), [2.0, 1.1, 0.04], "#fbf6ea", rough=0.8),
    K.mesh("note1", "box", at(2, 0, -0.5, 1.9, -1.2), [0.35, 0.35, 0.02], "#f2c94c", rough=0.9),
    K.mesh("note2", "box", at(2, 0, 0.1, 1.6, -1.2), [0.35, 0.35, 0.02], "#9fd1b0", rough=0.9),
    K.mesh("note3", "box", at(2, 0, 0.6, 1.95, -1.2), [0.35, 0.35, 0.02], "#bcd3e4", rough=0.9),
]
# top right: sound room (two speakers, a record on a low unit)
layers += [
    K.mesh("unit", "box", at(2, 1, 0, 0.35, -0.7), [2.0, 0.7, 0.8], "#b98a5a", rough=0.7),
    K.mesh("record", "cylinder", at(2, 1, 0, 0.74, -0.7), [0.75, 0.03, 0.75], "#2e3238", rough=0.3),
    K.mesh("label", "cylinder", at(2, 1, 0, 0.76, -0.7), [0.25, 0.02, 0.25], "#9c86cf", rough=0.5),
    K.mesh("spkL", "roundedBox", at(2, 1, -1.35, 0.75, -0.8), [0.6, 1.5, 0.6], "#2e3238", rough=0.5),
    K.mesh("spkR", "roundedBox", at(2, 1, 1.35, 0.75, -0.8), [0.6, 1.5, 0.6], "#2e3238", rough=0.5),
    K.mesh("coneL", "cylinder", at(2, 1, -1.35, 0.95, -0.49), [0.38, 0.04, 0.38], "#8d9aa6", rot=[90, 0, 0]),
    K.mesh("coneR", "cylinder", at(2, 1, 1.35, 0.95, -0.49), [0.38, 0.04, 0.38], "#8d9aa6", rot=[90, 0, 0]),
    K.mesh("twL", "cylinder", at(2, 1, -1.35, 1.32, -0.49), [0.16, 0.04, 0.16], "#8d9aa6", rot=[90, 0, 0]),
    K.mesh("twR", "cylinder", at(2, 1, 1.35, 1.32, -0.49), [0.16, 0.04, 0.16], "#8d9aa6", rot=[90, 0, 0]),
    K.mesh("woofL", "cylinder", at(2, 1, -1.35, 0.45, -0.49), [0.3, 0.04, 0.3], "#8d9aa6", rot=[90, 0, 0]),
    K.mesh("woofR", "cylinder", at(2, 1, 1.35, 0.45, -0.49), [0.3, 0.04, 0.3], "#8d9aa6", rot=[90, 0, 0]),
]

CY = (BH + 1.6) / 2
TGT = (0, CY, -1.0)
layers += [K.key_light((3.0, CY + 7.0, 16.0), TGT, 1.9, "#fff2e0"), K.fill_light(0.42, "#f8f4ec", "#d8cbb0")]
CAM = ((0, CY, 24.5), TGT); FOV = 32
layers.append(K.camera(CAM[0], CAM[1], FOV))
px, py = K.project(at(1, 0, 1.0, 2.3, 0.9), CAM[0], CAM[1], FOV)
sign["props"].update({"x": round(px / K.W, 3), "y": round(py / K.H, 3)})
print("sign chip at", sign["props"]["x"], sign["props"]["y"])
scene = {"name": "Cutaway proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": "#dcebf4"},
         "world": {"env": "studio", "envIntensity": 0.25, "exposure": 1.0, "floor": False, "shadowSoftness": 0.6,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.05, "saturation": 1.08, "temperature": 0.02, "vignette": 0.05, "grain": 0.015,
                   "bloom": 0.0, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
