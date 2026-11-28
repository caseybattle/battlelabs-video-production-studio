"""Proof still for style 28 Sorting Office (docs/style-library/LIBRARY.md): an oak pigeonhole cabinet, 4 x 6 slots
with brass label holders, about half already filled with cards. A card is mid-way down the sloped chute and the
slot it is heading for already shows the next filled state: its label carries the single coral tab.

The caption sits on a card-coloured chip in ink over the chute (the spec puts the caption on the chute card), so
the coral tab on the newest slot is this proof's one accent. Oak grain is a generated near-white tile tinted oak.
Run: python build_sorting-office.py
"""
import os, math
import numpy as np
from PIL import Image
import _proofkit as K

SLUG = "sorting-office"
OAK, BRASS, CARD, INK = "#c99a64", "#c8a86a", "#fbf6ea", "#1d1b18"
os.makedirs(K.TEX, exist_ok=True)


def grain(path, w, h, seed, lo, hi):
    rng = np.random.default_rng(seed)
    rows = np.repeat(rng.normal(0, 1, (h // 3 + 1,)), 3)[:h]
    rows = np.convolve(rows, np.ones(7) / 7, mode="same")
    fine = rng.normal(0, 1, (h, w // 24 + 1)).repeat(24, axis=1)[:, :w]
    ring = np.sin(np.linspace(0, 22 * math.pi, h))[:, None] * np.sin(np.linspace(0, 3 * math.pi, w))[None, :]
    v = 0.6 * rows[:, None] + 0.2 * fine + 0.45 * ring
    v = (v - v.min()) / (v.max() - v.min())
    Image.fromarray((lo + (hi - lo) * v).astype(np.uint8)).convert("RGB").save(path)


grain(os.path.join(K.TEX, "sorting-office_oak.png"), 512, 512, 4, 196, 255)
WOOD = dict(tex="tex/sorting-office_oak.png", rough=0.6)

COLS, ROWS, SW, SH, T, D = 4, 6, 1.5, 1.35, 0.14, 1.0
CW, CH = COLS * SW + (COLS + 1) * T, ROWS * SH + (ROWS + 1) * T
layers = []
cap = K.chip("Sorted while you sleep", 0.105, size=40)
cap["props"].update({"bg": CARD, "color": INK})
layers.append(cap)   # positioned over the chute card after the camera is set

# carcass: back, outer sides, shelves, dividers
layers += [
    K.mesh("back", "box", [0, 0, -D - 0.05], [CW + 0.4, CH + 0.4, 0.1], "#dcb27e", **WOOD),
    K.mesh("top", "box", [0, CH / 2 + 0.1, -D / 2 + 0.05], [CW + 0.5, 0.2, D + 0.2], OAK, **WOOD),
    K.mesh("plinth", "box", [0, -CH / 2 - 0.2, -D / 2 + 0.05], [CW + 0.5, 0.4, D + 0.2], "#b98b58", **WOOD),
]
for r in range(ROWS + 1):
    y = -CH / 2 + T / 2 + r * (SH + T)
    layers.append(K.mesh(f"shelf{r}", "box", [0, y, -D / 2], [CW, T, D], OAK, **WOOD))
for c in range(COLS + 1):
    x = -CW / 2 + T / 2 + c * (SW + T)
    w = T + (0.1 if c in (0, COLS) else 0)
    layers.append(K.mesh(f"div{c}", "box", [x, 0, -D / 2], [w, CH, D], OAK, **WOOD))

NAMES = ["SCRIPT", "VOICE", "MUSIC", "EDIT",
         "DESIGN", "TYPE", "COLOUR", "MOTION",
         "ADS", "POSTS", "REELS", "EMAIL",
         "SITE", "SHOP", "BLOG", "SEO",
         "BRAND", "PITCH", "DECKS", "PRINT",
         "IDEAS", "NOTES", "DRAFTS", "LIVE"]
FILLED = {0, 1, 4, 6, 9, 10, 13, 16, 17, 19, 20, 22}
NEW = 3                         # top-right slot: the one the chute card is landing in
CARD_TINTS = ["#fbf6ea", "#f3e3c4", "#dfe9f2", "#e6efdf", "#f6dfd8"]


def slot_xy(i):
    r = ROWS - 1 - i // COLS; c = i % COLS
    return (-CW / 2 + T + SW / 2 + c * (SW + T), -CH / 2 + T + SH / 2 + r * (SH + T))


for i, name in enumerate(NAMES):
    x, y = slot_xy(i)
    ly = y - SH / 2 + 0.17
    layers += [
        K.mesh(f"lab{i}", "box", [x, ly, 0.02], [0.92, 0.26, 0.04], BRASS, metal=0.9, rough=0.35),
        K.mesh(f"labc{i}", "box", [x, ly, 0.045], [0.8, 0.17, 0.01], CARD, rough=0.9, cast=False),
        K.mesh(f"labt{i}", "text3d", [x, ly, 0.055], [0.12, 0.12, 1], INK, text3d=name, depth3d=0.004, rough=0.8,
               cast=False),
    ]
    if i in FILLED or i == NEW:
        n = 1 + (i * 7) % 3
        for k in range(n):
            tint = CARD_TINTS[(i + k) % len(CARD_TINTS)]
            lean = -14 + k * 5
            hgt = 0.82 - k * 0.07
            layers.append(K.mesh(f"card{i}_{k}", "box", [x + (k - 1) * 0.05, y - SH / 2 + hgt / 2 + 0.02,
                                                      -0.4 - k * 0.18], [1.15 - k * 0.05, hgt, 0.02], tint,
                                 rot=[lean, 0, (k - 1) * 2], rough=0.9))
        if i == NEW:
            layers.append(K.mesh("tab", "box", [x + 0.55, ly, 0.05], [0.16, 0.26, 0.05], K.CORAL, rough=0.5))

# the chute: a sloped oak board coming down from above to the top-right slot, a card mid-slide
tx, ty = slot_xy(NEW)
# the chute: a ramp in front of the cabinet face, rising to the upper left, feeding the top-right slot
A, L = 33, 5.6
ca, sa = math.cos(math.radians(A)), math.sin(math.radians(A))
end = (tx + 0.2, ty + SH / 2 + 0.15, 0.5)                    # lower-right lip, just over the slot opening
c = (end[0] - ca * L / 2, end[1] + sa * L / 2, end[2])
R = [0, 0, -A]
def along(a, up=0.0, z=0.0):
    return [c[0] + ca * a - sa * up * -1 * 0 + sa * up, c[1] - sa * a + ca * up, c[2] + z]
layers += [
    K.mesh("chute", "box", c, [L, 1.3, 0.1], OAK, rot=R, **WOOD),
    K.mesh("chute_lo", "box", along(0, -0.68, 0.12), [L, 0.1, 0.3], "#b88a57", rot=R, **WOOD),
    K.mesh("chute_hi", "box", along(0, 0.68, 0.12), [L, 0.1, 0.3], "#b88a57", rot=R, **WOOD),
]
RIDE = along(0.75, 0.0, 0.08)
layers.append(K.mesh("ride", "box", RIDE, [1.15, 0.85, 0.02], CARD, rot=[0, 0, -A + 4], rough=0.9))

TGT = (0.25, 1.3, 0)
layers += [K.key_light((-7.0, 8.0, 7.0), TGT, 3.8, "#ffdfb0"), K.fill_light(0.7, "#fbf4e8", "#e0cfb2")]
CAM = ((2.9, 2.0, 21.5), TGT); FOV = 30
layers.append(K.camera(CAM[0], CAM[1], FOV))
px, py = K.project(RIDE, CAM[0], CAM[1], FOV)
cap["props"].update({"x": round(px / K.W, 3), "y": round(max(0.105, py / K.H), 3)})
print("chip at", cap["props"]["x"], cap["props"]["y"])
scene = {"name": "Sorting Office proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": "#efe4d2"},
         "world": {"env": "studio", "envIntensity": 0.3, "exposure": 1.0, "floor": False, "shadowSoftness": 0.5,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.05, "saturation": 1.08, "temperature": 0.02, "vignette": 0.05, "grain": 0.015,
                   "bloom": 0, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
