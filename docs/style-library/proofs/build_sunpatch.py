"""Proof scene for the "Sunpatch" style (docs/style-library/LIBRARY.md, style 01).

Restages the idea of One Wall shot 15 (the fourteen look prints) as a style test. It does NOT touch the
production: it only reads textures from productions/sizzle-01-v2/assets/ and writes sunpatch-fourteen-looks.json
next to this file. Units: 1 world unit = 10 cm. Wall is z = 0.

Run:   python build_sunpatch.py
Still: "Motion Foundry.exe" --still sunpatch-fourteen-looks.json --out sunpatch-fourteen-looks.png --at 0.6
"""
import json, math, os, random

HERE = os.path.dirname(os.path.abspath(__file__))
A = "../../../productions/sizzle-01-v2/assets/"
random.seed(14)

WALL, LEDGE, PAPER, INK, RED = "#f4e3c6", "#f8f1e4", "#fbf8f1", "#1d1b18", "#d11d00"

# ---- the one motivated light: morning sun through an off-camera window frame, upper left, in front ------------------
L = (-5.0, 7.0, 8.0)                       # same direction as One Wall KEY_A, so shadows fall down and right
KEY = {"color": "#ffdfae", "intensity": 4.0}
FILL = {"sky": "#fff0d6", "ground": "#f0d6b4", "intensity": 0.55}
ENV = 0.3

layers = []


def mesh(id, shape, pos, scale, color, parent=None, rot=None, tex=None, rough=0.85, cast=True, recv=True, opacity=1):
    p = {"shape": shape, "position": [round(v, 4) for v in pos], "scale": scale, "color": color, "metalness": 0.0,
         "roughness": rough, "clearcoat": 0.0, "spin": [0, 0, 0], "float": 0, "castShadow": cast, "receiveShadow": recv}
    if rot: p["rotation"] = [round(v, 3) for v in rot]
    if parent: p["parent"] = parent
    if tex: p["texture"] = A + tex
    if opacity < 1: p["opacity"] = opacity
    return {"id": id, "type": "mesh", "props": p}


def group(id, pos, rot=None, parent=None):
    p = {"position": [round(v, 4) for v in pos], "rotation": rot or [0, 0, 0], "spin": [0, 0, 0], "float": 0}
    if parent: p["parent"] = parent
    return {"id": id, "type": "group", "props": p}


# ---- overlays (2D, front-most first) --------------------------------------------------------------------------
layers += [
    {"id": "mascot", "type": "image", "props": {"src": A + "mascot.png", "fit": "contain", "radius": 0, "shadow": 0,
                                                 "reveal": "none", "exit": "none", "x": 0.115, "y": 0.13, "w": 0.075, "h": 0.044}},
    {"id": "mascot_badge", "type": "shape", "props": {"kind": "rect", "color": PAPER, "x": 0.115, "y": 0.13, "w": 0.108,
                                                       "h": 0.0608, "radius": 30, "reveal": "none", "exit": "none"}},
    {"id": "caption", "type": "captions", "props": {
        "words": json.dumps([{"w": "Fourteen", "s": 0.0, "e": 1.2}, {"w": "   looks", "s": 1.2, "e": 1.2}]),
        "srt": "", "style": "box", "wordsPerLine": 8, "font": "Inter", "weight": "800", "uppercase": False, "size": 62,
        "color": INK, "pastColor": INK, "activeColor": "#ffffff", "emphasis": "", "stroke": "", "strokeWidth": 0,
        "boxColor": RED, "bg": "", "y": 0.69, "maxWidth": 0.84}},
]

# ---- the fourteen prints: rows of 3, 4, 4, 3 so the block is portrait like the frame ---------------------------
PW, PH, BORDER = 0.6, 0.9, 0.035           # 6 x 9 cm print with a 3.5 mm white border
ROWS = [(7.65, [-0.8, 0.0, 0.8]), (6.55, [-1.2, -0.4, 0.4, 1.2]), (5.45, [-1.2, -0.4, 0.4, 1.2]), (4.35, [-0.8, 0.0, 0.8])]
ORDER = [1, 3, 8, 6, 2, 11, 7, 4, 10, 14, 5, 9, 12, 13]   # light and dark looks alternate
n = 0
for y, xs in ROWS:
    for x in xs:
        i = ORDER[n]; n += 1
        lift = random.uniform(2.5, 6.0)          # degrees the free bottom edge lifts off the wall
        roll = random.uniform(-1.6, 1.6)
        h = PH + 2 * BORDER
        z = h / 2 * math.sin(math.radians(lift)) + 0.012
        g = "look%02d" % i
        layers += [
            group(g, [x + random.uniform(-0.02, 0.02), y + random.uniform(-0.02, 0.02), z], [lift, 0, roll]),
            mesh(g + "_art", "plane", [0, 0, 0.008], [PW, PH, 1], "#d6d6d6", g, tex="look_%02d.png" % i, rough=0.9, cast=False),
            mesh(g + "_card", "box", [0, 0, 0], [PW + 2 * BORDER, h, 0.008], PAPER, g, rough=0.9),
            # one strip of paper tape over the top edge
            mesh(g + "_tape", "box", [random.uniform(-0.06, 0.06), h / 2 - 0.01, 0.012], [0.26, 0.085, 0.004], "#efe2c4",
                 g, rot=[0, 0, random.uniform(-7, 7)], rough=0.7, cast=False),
        ]

# ---- ledge with the lion card (the brand mark, under the caption) --------------------------------------------------
LEDGE_TOP = 1.6
ang = 9.0
ch = 1.0
layers += [
    group("lion", [-1.05, LEDGE_TOP + ch / 2 * math.cos(math.radians(ang)), 0.34], [-ang, 9, 0]),
    mesh("lion_art", "plane", [0, 0, 0.022], [0.84, 0.84, 1], "#d6d6d6", "lion", tex="lion.png", rough=0.9, cast=False),
    mesh("lion_card", "box", [0, 0, 0], [1.0, ch, 0.04], PAPER, "lion", rough=0.9),
    mesh("ledge", "box", [0, LEDGE_TOP - 0.11, 0.625], [12.4, 0.22, 1.25], LEDGE, rough=0.8),
    mesh("ledge_lip", "box", [0, LEDGE_TOP + 0.04, 1.22], [12.4, 0.08, 0.06], LEDGE, rough=0.8),
    mesh("wall", "plane", [0, 10, 0], [60, 60, 1], WALL, rough=0.95, cast=False),
]

# ---- the window: an off-camera frame that shapes the sun. Sits 65 cm+ off the wall, up and left of frame -----------
# A point (x, y, z) throws its shadow on the wall at (x - z*Lx/Lz, y - z*Ly/Lz).
kx, ky = -L[0] / L[2], L[1] / L[2]          # 0.625, 0.875
C = (0.1, 6.0)                               # centre of the sun patch on the wall
ZG = 6.5
YAW = 25.0                                   # the window wall is not parallel to our wall, so the patch slants
G = (C[0] - kx * ZG, C[1] + ky * ZG, ZG)
layers.append(group("window", list(G), [0, -YAW, 0]))
U0, U1, V0, V1 = -3.4, 3.4, -5.0, 2.9      # the opening, in window coordinates (wider than the frame)
BAR = 0.11
PANE = 1.5                                   # the centre pane is wider than the print block, so no bar crosses a print
LOW = -3.55                                  # one glazing bar, placed to fall between the caption and the ledge
flags = {
    "win_top": (U0, U1, V1, 7.0), "win_bottom": (U0, U1, -7.0, V0),
    "win_mullion_l": (-PANE - BAR, -PANE, V0, V1), "win_mullion_r": (PANE, PANE + BAR, V0, V1),
    "win_bar": (U0, U1, LOW - BAR / 2, LOW + BAR / 2),
}
for id, (u0, u1, v0, v1) in flags.items():
    layers.append(mesh(id, "box", [(u0 + u1) / 2, (v0 + v1) / 2, 0], [u1 - u0, v1 - v0, 0.05], "#e9dcc3", "window",
                       rough=0.9, recv=False))

# ---- lights ------------------------------------------------------------------------------------------------------
T = (0.1, 5.0, 0.0)
layers += [
    {"id": "key", "type": "light", "props": {"kind": "directional", "intensity": KEY["intensity"], "color": KEY["color"],
                                              "position": [T[0] + L[0] * 2.1, T[1] + L[1] * 2.1, T[2] + L[2] * 2.1],
                                              "target": list(T), "castShadow": True}},
    {"id": "fill", "type": "light", "props": {"kind": "hemisphere", "intensity": FILL["intensity"], "color": FILL["sky"],
                                               "groundColor": FILL["ground"], "castShadow": False}},
]

# ---- camera: 85 mm feel, 14 degrees oblique from the right, slow 4 cm slide --------------------------------------
tgt = [0.05, 4.85, 0.0]
dist, yaw = 19.0, math.radians(14)
p0 = [tgt[0] + dist * math.sin(yaw), tgt[1] + 0.35, dist * math.cos(yaw)]
p1 = [p0[0] - 0.4, p0[1], p0[2] + 0.1]
layers.append({"id": "camera", "type": "camera",
               "props": {"position": [round(v, 3) for v in p0], "target": tgt, "fov": 24, "dof": True,
                         "focus": round(dist, 2), "aperture": 0.3},
               "keys": {"position": [{"t": 0, "v": [round(v, 3) for v in p0]},
                                     {"t": 1.2, "v": [round(v, 3) for v in p1], "ease": "inOut"}]}})

scene = {
    "name": "Sunpatch proof: fourteen looks", "width": 1080, "height": 1920, "fps": 30, "duration": 1.2,
    "background": {"type": "solid", "color": "#efe7da"},
    "world": {"env": "studio", "envIntensity": ENV, "exposure": 1.1, "floor": False, "shadowSoftness": 0.45,
              "fog": False, "sky": False, "unrealOutput": "plate"},
    "grade": {"contrast": 1.04, "saturation": 1.04, "temperature": 0.1, "vignette": 0.1, "grain": 0.03,
              "bloom": 0.1, "bloomThreshold": 0.92, "sharpen": 0.15},
    "layers": layers,
}
out = os.path.join(HERE, "sunpatch-fourteen-looks.json")
with open(out, "w", encoding="utf-8") as f:
    json.dump(scene, f, indent=1)
print("wrote", out, len(layers), "layers")
