"""Proof still for style 30 Bumper Table (docs/style-library/LIBRARY.md): a bright cream tabletop arcade playfield
seen low over the flippers, looking up the table. Original abstract playfield art (lanes, arrows, dots, a sunburst;
our own words only), candy bumpers whose caps carry words, rubber rails, and a chrome ball that has just struck the
coral jackpot bumper, whose cap is lit. The backboard at the top carries the caption.

The coral jackpot bumper is this proof's one accent, so the caption chip is restyled yellow with ink text.
Glass: a transmission 0.95 sheet was tried; the preview refracted the table into a garbled mirror, so it is off
(GLASS = False). Unreal should carry the glass.
Run: python build_bumper-table.py
"""
import os, math
from PIL import Image, ImageDraw, ImageFont
import _proofkit as K

SLUG = "bumper-table"
CREAM, TEAL, YEL, LILAC, INK = "#f6efe1", "#5bb8b0", "#f2c84b", "#b9a7d9", "#1d1b18"
FONT = "C:/Windows/Fonts/arialbd.ttf"
os.makedirs(K.TEX, exist_ok=True)
PW, PL = 5.6, 12.0                       # playfield width (x) and length (z)
Z0 = -3.0                                # playfield centre z; near (flipper) end at Z0 + PL/2


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def bake():
    W, H = 840, 1800                     # px per unit = 150; top of image = far end of the table
    im = Image.new("RGB", (W, H), rgb(CREAM)); d = ImageDraw.Draw(im)
    f = lambda s: ImageFont.truetype(FONT, s)
    # sunburst behind the bumper cluster
    cx, cy = W // 2, 640
    for k in range(18):
        a0, a1 = k * 20, k * 20 + 10
        d.pieslice([cx - 520, cy - 520, cx + 520, cy + 520], a0, a1, fill=(250, 228, 170) if k % 2 else (236, 226, 246))
    d.ellipse([cx - 300, cy - 300, cx + 300, cy + 300], fill=rgb(CREAM))
    d.ellipse([cx - 300, cy - 300, cx + 300, cy + 300], outline=rgb(LILAC), width=10)
    # top lanes with dots
    for i, col in enumerate([TEAL, YEL, LILAC]):
        x = 250 + i * 170
        d.rounded_rectangle([x - 40, 60, x + 40, 240], 40, fill=rgb(col))
        d.ellipse([x - 22, 270, x + 22, 314], fill=rgb(col))
    # arrow inserts pointing up the side lanes
    for x, col in ((150, TEAL), (690, LILAC)):
        for j in range(3):
            y = 1150 - j * 110
            d.polygon([(x, y - 60), (x - 50, y + 10), (x + 50, y + 10)], fill=rgb(col))
    # centre inserts
    for j, col in enumerate([YEL, TEAL, LILAC, YEL]):
        y = 1180 + j * 70
        d.ellipse([cx - 26, y - 26, cx + 26, y + 26], fill=rgb(col), outline=rgb(INK), width=3)
    d.text((cx, 1480), "GO FOR IT", font=f(60), fill=rgb(INK), anchor="mm")
    # inlane guides above the flippers
    d.line([(90, 1450), (300, 1640)], fill=rgb(TEAL), width=14)
    d.line([(750, 1450), (540, 1640)], fill=rgb(LILAC), width=14)
    im.save(os.path.join(K.TEX, "bumper-table_field.png"))
    # backboard art
    b = Image.new("RGB", (1000, 560), rgb(LILAC)); d = ImageDraw.Draw(b)
    for k in range(12):
        d.ellipse([60 + k * 80, 470, 100 + k * 80, 510], fill=rgb(YEL) if k % 2 else rgb(TEAL))
    d.rounded_rectangle([60, 60, 940, 420], 40, fill=rgb(CREAM))
    b.save(os.path.join(K.TEX, "bumper-table_back.png"))


bake()


def zf(v):        # image v (0 top .. 1800 bottom) -> world z
    return Z0 - PL / 2 + v / 1800 * PL


def xf(u):
    return -PW / 2 + u / 840 * PW


layers = []
cap = K.chip("Every hit lands", 0.2, size=50)
cap["props"].update({"bg": YEL, "color": INK})
layers.append(cap)

layers += [
    K.mesh("field", "box", [0, -0.1, Z0], [PW, 0.2, PL], "#ffffff", tex="tex/bumper-table_field.png", rough=0.55,
           clearcoat=0.6),
    K.mesh("cab_l", "box", [-PW / 2 - 0.25, 0.25, Z0], [0.5, 0.9, PL + 0.5], LILAC, rough=0.4, clearcoat=0.4),
    K.mesh("cab_r", "box", [PW / 2 + 0.25, 0.25, Z0], [0.5, 0.9, PL + 0.5], LILAC, rough=0.4, clearcoat=0.4),
    K.mesh("cab_t", "box", [0, 0.25, Z0 - PL / 2 - 0.25], [PW + 1.0, 0.9, 0.5], LILAC, rough=0.4, clearcoat=0.4),
    K.mesh("apron", "box", [0, 0.2, Z0 + PL / 2 + 0.2], [PW + 1.0, 0.6, 0.5], TEAL, rough=0.4, clearcoat=0.4),
    # backboard standing at the far end
    K.mesh("backbox", "box", [0, 2.4, Z0 - PL / 2 - 0.6], [PW + 1.0, 4.4, 0.6], LILAC, rough=0.4, clearcoat=0.3),
    K.art("backart", [0, 2.5, Z0 - PL / 2 - 0.29], [PW + 0.4, 3.1, 1], "tex/bumper-table_back.png"),
]
# rubber rails (dark ink rubber over white posts) along the sides and the top arch
for side in (-1, 1):
    layers.append(K.mesh(f"rail{side}", "capsule", [side * (PW / 2 - 0.15), 0.12, Z0 + 0.6], [0.12, PL - 2.2, 0.12],
                         "#2e3238", rot=[90, 0, 0], rough=0.7))
    # slingshots above the flippers
    layers.append(K.mesh(f"sling{side}", "roundedBox", [side * 1.65, 0.18, zf(1420)], [0.35, 0.36, 1.3], "#ffffff",
                         rot=[0, side * 24, 0], rough=0.4, clearcoat=0.5))
    layers.append(K.mesh(f"slingr{side}", "box", [side * 1.5, 0.2, zf(1420)], [0.06, 0.3, 1.35], "#2e3238",
                         rot=[0, side * 24, 0], rough=0.7))
    # flippers
    layers.append(K.mesh(f"flip{side}", "capsule", [side * 1.05, 0.16, zf(1620)], [0.34, 1.15, 0.34], "#ffffff",
                         rot=[90, 0, side * (90 - 28)], rough=0.35, clearcoat=0.6))
    layers.append(K.mesh(f"flipr{side}", "capsule", [side * 1.05, 0.1, zf(1620)], [0.38, 1.2, 0.2], TEAL,
                         rot=[90, 0, side * (90 - 28)], rough=0.6))
BUMPERS = [  # (u, v) image px, colour, word, lit
    (420, 470, K.CORAL, "WIN", True),
    (200, 720, TEAL, "HOOK", False),
    (640, 720, YEL, "BUILD", False),
    (420, 960, LILAC, "SHIP", False),
]
for i, (u, v, col, word, lit) in enumerate(BUMPERS):
    x, z = xf(u), zf(v)
    layers += [
        K.mesh(f"b{i}_skirt", "cylinder", [x, 0.08, z], [1.0, 0.14, 1.0], "#ffffff", rough=0.35, clearcoat=0.5),
        K.mesh(f"b{i}_body", "cylinder", [x, 0.36, z], [0.76, 0.44, 0.76], col, rough=0.3, clearcoat=0.7),
        K.mesh(f"b{i}_cap", "cylinder", [x, 0.65, z], [0.86, 0.15, 0.86], "#ffffff" if not lit else col,
               rough=0.25, clearcoat=0.8, emissive=col if lit else "#000000", emissiveIntensity=0.8 if lit else 0),
        K.mesh(f"b{i}_word", "text3d", [x, 0.735, z + 0.02], [0.22, 0.22, 1], INK if not lit else "#ffffff",
               rot=[-90, 0, 0], text3d=word, depth3d=0.01, rough=0.6, cast=False),
    ]
# chrome ball just bouncing off the jackpot bumper
bx, bz = xf(300), zf(560)
layers.append(K.mesh("ball", "sphere", [bx, 0.27, bz], [0.54, 0.54, 0.54], "#f4f6f9", metal=0.55, rough=0.12, clearcoat=1.0))
# glass sheet over the playfield (no shadows)
GLASS = False   # transmission 0.95 refracted the whole table into a garbled mirror in the preview; see caveat
if GLASS:
    layers.append(K.mesh("glass", "box", [0, 0.72, Z0], [PW + 0.9, 0.03, PL + 0.4], "#ffffff", rough=0.05,
                         transmission=0.95, cast=False, recv=False, metal=0.0))

TGT = (0, 0.3, Z0 + 0.35)
layers += [K.key_light((1.5, 13.0, 3.0), TGT, 3.4, "#fff4e2"), K.fill_light(0.8, "#fffaf0", "#e8dcc6")]
CAM = ((0, 9.0, Z0 + PL / 2 + 9.5), TGT); FOV = 30
layers.append(K.camera(CAM[0], CAM[1], FOV))
px, py = K.project((0, 2.5, Z0 - PL / 2 - 0.29), CAM[0], CAM[1], FOV)
cap["props"].update({"y": round(max(0.105, py / K.H), 3)})
print("backboard chip y", cap["props"]["y"])
scene = {"name": "Bumper Table proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": "#f3ece0"},
         "world": {"env": "studio", "envIntensity": 0.3, "exposure": 1.0, "floor": False, "shadowSoftness": 0.6,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.05, "saturation": 1.1, "temperature": 0.02, "vignette": 0.05, "grain": 0.015,
                   "bloom": 0.15, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
