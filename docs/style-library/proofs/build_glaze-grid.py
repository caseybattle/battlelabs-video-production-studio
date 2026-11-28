"""Proof still for style 06 Glaze Grid (docs/style-library/LIBRARY.md): the real Word Pop board as glazed ceramic
tiles in an oak tray, with the solved word CHURRO raised and glazed coral.

Board: the 7 x 7 candy board from look_word-pop-candy.png (row 1) and frame 15 s of word-pop-reel-cream.mp4 (rows 2
to 7, the same board with no logo over it). Words on it: CHURRO, GUMMY, MINT, TAFFY (column reads). No texture is
mapped; letters are 3D ink. Vibrancy is compared with the board region of look_word-pop-candy.png.

Run: python build_glaze-grid.py
"""
import os
import _proofkit as K

SLUG = "glaze-grid"
SRC = os.path.join(K.MASTERS, "look_word-pop-candy.png")
SRC_BOX = (51, 226, 1021, 1196)                          # the board in the 1080 x 1920 still
BOARD = ["IUCMYTT", "CCHIFTE", "LGUNKAG", "MURTTFY", "MMRADFH", "TMORUYA", "NYSTMFH"]
SOLVED = {(r, 2) for r in range(6)}                      # CHURRO, column 3, rows 1 to 6

GLAZE, OAK, LETTER, OAK_DARK = "#f7efe0", "#d9bf96", "#2a2622", "#ead8b8"
TS, TH, GAP = 0.2, 0.08, 0.015                            # 2 cm tiles, 8 mm tall, 1.5 mm gaps
P = TS + GAP
FLOOR = 0.06
layers = [K.chip("Can you spot it?", 0.80, size=58)]

for r, row in enumerate(BOARD):
    for c, ch in enumerate(row):
        x, z = (c - 3) * P, (r - 3) * P
        up = 0.03 if (r, c) in SOLVED else 0.0
        col = K.CORAL if (r, c) in SOLVED else GLAZE
        ink = "#fff6ec" if (r, c) in SOLVED else LETTER
        y = FLOOR + TH / 2 + up
        g = "t%d%d" % (r, c)
        layers += [
            K.mesh(g, "roundedBox", [x, y, z], [TS, TH, TS], col, rough=0.16, clearcoat=1.0),
            K.mesh(g + "_ink", "text3d", [x, y + TH / 2 + 0.002, z + 0.004], [0.17, 0.17, 0.05], ink, rough=0.7,
                   rot=[-90, 0, 0], text3d=ch, depth3d=0.04, cast=False),
        ]

# the game's word bank, spelled in small tiles on an oak bar behind the tray (cream only: coral is the solved word)
BANK = [("CHURRO", -0.62, -1.42), ("GUMMY", 0.66, -1.42), ("MINT", -0.62, -1.18), ("TAFFY", 0.66, -1.18)]
ST, SP = 0.11, 0.125
layers.append(K.mesh("bank_bar", "box", [0, 0.02, -1.30], [2.2, 0.04, 0.5], OAK, rough=0.6))
for word, cx, cz in BANK:
    for i, ch in enumerate(word):
        x = cx + (i - (len(word) - 1) / 2) * SP
        g = "b_%s%d" % (word, i)
        layers += [K.mesh(g, "roundedBox", [x, 0.04 + 0.025, cz], [ST, 0.05, ST], GLAZE, rough=0.16, clearcoat=1.0),
                   K.mesh(g + "_ink", "text3d", [x, 0.093, cz + 0.002], [0.095, 0.095, 0.04], LETTER, rough=0.7,
                          rot=[-90, 0, 0], text3d=ch, depth3d=0.04, cast=False)]

IN = 7 * P + 0.03                                         # tray inside
WALL, WH = 0.06, 0.16
layers += [
    K.mesh("tray_base", "box", [0, FLOOR / 2, 0], [IN + 2 * WALL, FLOOR, IN + 2 * WALL], OAK, rough=0.6),
    K.mesh("tray_n", "box", [0, WH / 2, -(IN + WALL) / 2], [IN + 2 * WALL, WH, WALL], OAK, rough=0.6),
    K.mesh("tray_s", "box", [0, WH / 2, (IN + WALL) / 2], [IN + 2 * WALL, WH, WALL], OAK, rough=0.6),
    K.mesh("tray_w", "box", [-(IN + WALL) / 2, WH / 2, 0], [WALL, WH, IN], OAK, rough=0.6),
    K.mesh("tray_e", "box", [(IN + WALL) / 2, WH / 2, 0], [WALL, WH, IN], OAK, rough=0.6),
    K.mesh("table", "plane", [0, 0, 0], [40, 40, 1], OAK_DARK, rot=[-90, 0, 0], rough=0.7, cast=False),
]

TGT = (0.0, 0.08, -0.2)
layers += [K.key_light((TGT[0] - 3.6, 5.8, TGT[2] - 1.6), TGT, 3.4, "#fff3e2"), K.fill_light(0.16)]
CAM = ((0.0, 6.2, 4.15), TGT)
FOV = 30
layers.append(K.camera(CAM[0], CAM[1], FOV, aperture=0.12, dof=True))

scene = {
    "name": "Glaze Grid proof: Word Pop", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
    "background": {"type": "solid", "color": OAK_DARK},
    "world": {"env": "studio", "envIntensity": 0.22, "exposure": 1.0, "floor": False, "shadowSoftness": 0.6,
              "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate", "toneMapping": "aces"},
    "grade": {"contrast": 1.04, "saturation": 1.06, "temperature": 0.03, "vignette": 0.1, "grain": 0.02,
              "bloom": 0, "sharpen": 0.15},
    "layers": layers,
}

if __name__ == "__main__":
    K.write_scene(scene, SLUG)
    png = K.render(SLUG, 0.5)
    half = 3.5 * P
    top = FLOOR + TH
    quad = [K.project(p, CAM[0], CAM[1], FOV) for p in
            [(-half, top, -half), (-half, top, half), (half, top, half), (half, top, -half)]]
    print("quad:", [tuple(round(v) for v in p) for p in quad])
    K.measure(png, quad, SRC, SRC_BOX)
