"""Proof still for style 07 Bindery (docs/style-library/LIBRARY.md): the Big Cozy Winter word search book as a made
object, lying on a bone-white work surface under one low raking key from the left.

Texture: cover_winter-front-300dpi.png from the sizzle masters, trimmed of its 0.125 in bleed into tex/ (no stretch;
8.375 x 11 in at 300 dpi). Page count is not printed anywhere, so the thickness (12 mm) is a stand-in.

Run: python build_bindery.py   (writes bindery.json, validates, renders bindery.png, measures vibrancy)
"""
import os
from PIL import Image
import _proofkit as K

SLUG = "bindery"
SRC = os.path.join(K.MASTERS, "cover_winter-front-300dpi.png")
os.makedirs(K.TEX, exist_ok=True)
TEXF = os.path.join(K.TEX, "bindery_cover_trim.png")
BOX = (38, 38, 2550, 3337)                               # bleed off: 2512 x 3299 px = 8.37 x 11.0 in
if not os.path.exists(TEXF):
    Image.open(SRC).convert("RGB").crop(BOX).save(TEXF)

SURFACE, PAGE, SPINE = "#fbf7ef", "#f1e7d2", "#7d2320"
BW, BH, T = 8.373 * 0.254, 10.997 * 0.254, 0.12          # 10 cm units
GPOS, GROT = (0.0, T / 2, 0.0), (-90.0, 0.0, 8.0)
layers = [K.chip("Now in large print", 0.135)]

layers += [
    K.group("book", GPOS, list(GROT)),
    K.art("cover_art", [0, 0, T / 2 + 0.004], [BW, BH, 1], "tex/bindery_cover_trim.png", parent="book"),
    K.mesh("cover_card", "box", [0, 0, T / 2 - 0.008], [BW, BH, 0.02], "#f6f1e8", "book"),
    K.mesh("page_block", "box", [0.01, 0, 0], [BW - 0.03, BH - 0.025, T - 0.03], PAGE, "book", rough=0.97),
    K.mesh("back_card", "box", [0, 0, -T / 2 + 0.008], [BW, BH, 0.02], "#f6f1e8", "book"),
    K.mesh("spine", "box", [-BW / 2 + 0.008, 0, 0], [0.02, BH, T], SPINE, "book"),
    # the coral ribbon marker leaves the foot of the page block and lies on the surface
    K.mesh("ribbon", "box", [0.55, -BH / 2 - 0.26, -T / 2 + 0.006], [0.1, 0.62, 0.004], K.CORAL, "book",
           rot=[0, 0, -9], rough=0.6),
    K.mesh("surface", "plane", [0, 0, 0], [60, 60, 1], SURFACE, rot=[-90, 0, 0], rough=0.95, cast=False),
]

TGT = (0.0, 0.0, 0.25)
layers += [
    K.key_light((TGT[0] - 6.4, 5.6, TGT[2] - 1.2), TGT, 3.5, "#fff1dc"),
    K.fill_light(0.18),
]
CAM = ((1.0, 11.4, 5.0), TGT)
FOV = 24
layers.append(K.camera(CAM[0], CAM[1], FOV))

scene = {
    "name": "Bindery proof: Big Cozy Winter", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
    "background": {"type": "solid", "color": SURFACE},
    "world": {"env": "studio", "envIntensity": 0.08, "exposure": 1.0, "floor": False, "shadowSoftness": 0.6, "softShadows": True,
              "fog": False, "sky": False, "unrealOutput": "plate", "toneMapping": "aces"},
    "grade": {"contrast": 1.03, "saturation": 1.05, "temperature": 0.04, "vignette": 0.08, "grain": 0.02,
              "bloom": 0, "sharpen": 0.15},
    "layers": layers,
}

if __name__ == "__main__":
    K.write_scene(scene, SLUG)
    png = K.render(SLUG, 0.5)
    quad = K.plane_quad((0, 0, T / 2 + 0.004), (BW, BH), GPOS, GROT, CAM, FOV)
    print("quad:", [tuple(round(v) for v in p) for p in quad])
    K.measure(png, quad, TEXF)
