"""Proof still for style 24 Stamp Pad (docs/style-library/LIBRARY.md): a launch checklist stamped beat by beat.
NEW, CHECKED and APPROVED are already pressed in navy; the coral SHIPPED mark has just landed and the wooden stamp
is lifting away. Ink marks are generated textures with speckle and a faint halo. Run: python build_stamp-pad.py"""
import os, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
import _proofkit as K

SLUG = "stamp-pad"
PAPER, KRAFT, NAVY, WOOD = "#f3ead9", "#d8bf98", (38, 50, 74), "#b98a5a"
os.makedirs(K.TEX, exist_ok=True)
T = lambda n: os.path.join(K.TEX, f"{SLUG}_{n}.png")
SLAB = "C:/Windows/Fonts/ROCKEB.TTF"


def ink(mask, rgb, name, seed):
    """Uneven stamp coverage: speckle holes, a lighter patch, a faint halo."""
    random.seed(seed)
    w, h = mask.size
    holes = Image.effect_noise((w, h), 90).point(lambda v: 0 if v > 232 else 255)
    patchy = Image.effect_noise((w // 16 + 1, h // 16 + 1), 80).resize((w, h), Image.BICUBIC)
    patchy = patchy.point(lambda v: 218 + min(37, max(0, v - 90)))
    a = ImageChops.multiply(ImageChops.multiply(mask, holes), patchy).filter(ImageFilter.GaussianBlur(0.7))
    halo = mask.filter(ImageFilter.GaussianBlur(6)).point(lambda v: int(v * 0.16))
    a = ImageChops.lighter(a, halo)
    im = Image.new("RGBA", (w, h), rgb + (0,)); im.putalpha(a); im.save(T(name))


def box_stamp(word, w, h, rgb, name, seed, size):
    m = Image.new("L", (w, h), 0); d = ImageDraw.Draw(m)
    d.rounded_rectangle([12, 12, w - 12, h - 12], 26, outline=255, width=16)
    d.rounded_rectangle([40, 40, w - 40, h - 40], 16, outline=255, width=6)
    f = ImageFont.truetype(SLAB, size)
    bb = d.textbbox((0, 0), word, font=f)
    d.text(((w - bb[2] - bb[0]) / 2, (h - bb[3] - bb[1]) / 2), word, font=f, fill=255)
    ink(m, rgb, name, seed)


def seal(rgb, name, seed):
    n = 600
    m = Image.new("L", (n, n), 0); d = ImageDraw.Draw(m)
    d.ellipse([10, 10, n - 10, n - 10], outline=255, width=18)
    d.ellipse([60, 60, n - 60, n - 60], outline=255, width=6)
    f = ImageFont.truetype(SLAB, 92)
    bb = d.textbbox((0, 0), "CHECKED", font=f)
    tw = bb[2] - bb[0]
    d.rectangle([40, n / 2 - 85, n - 40, n / 2 + 85], fill=0)
    d.text(((n - tw) / 2 - bb[0], n / 2 - 58), "CHECKED", font=f, fill=255)
    d.line([70, n / 2 - 85, n - 70, n / 2 - 85], fill=255, width=8)
    d.line([70, n / 2 + 85, n - 70, n / 2 + 85], fill=255, width=8)
    for k in range(5):
        a = math.radians(-90 + (k - 2) * 22)
        cx, cy = n / 2 + 195 * math.cos(a), n / 2 + 195 * math.sin(a)
        d.regular_polygon((cx, cy, 20), 5, fill=255)
        cy2 = n - cy
        d.regular_polygon((cx, cy2, 20), 5, fill=255)
    ink(m, rgb, name, seed)


def paper():
    w, h = 1000, 1800
    g = Image.effect_noise((w, h), 18).filter(ImageFilter.GaussianBlur(0.8))
    base = Image.new("RGB", (w, h), PAPER)
    im = ImageChops.multiply(base, Image.merge("RGB", [g.point(lambda v: 236 + v * 19 // 255)] * 3))
    d = ImageDraw.Draw(im)
    for y in range(160, h, 92):
        d.line([60, y, w - 60, y], fill="#e3d6bf", width=3)
    d.line([130, 0, 130, h], fill="#ecc9b8", width=3)
    im.save(T("paper"))


paper()
box_stamp("NEW", 760, 380, NAVY, "new", 1, 190)
seal(NAVY, "seal", 2)
box_stamp("APPROVED", 1300, 380, NAVY, "approved", 3, 170)
box_stamp("SHIPPED", 1200, 400, (231, 76, 60), "shipped", 4, 180)

layers = []
PZ = 0.004
layers += [
    K.mesh("desk", "plane", [0, 0, -0.02], [14, 18, 1], KRAFT, rough=0.9, cast=False),
    K.art("paper", [0, 0.3, 0], [4.2, 7.56, 1], f"tex/{SLUG}_paper.png"),
    K.mesh("m_new", "plane", [-0.85, 2.75, PZ], [1.9, 0.95, 1], "#ffffff", rot=[0, 0, 4],
           tex=f"tex/{SLUG}_new.png", rough=0.9, cast=False, opacity=0.995),
    K.mesh("m_seal", "plane", [1.05, 1.75, PZ], [1.5, 1.5, 1], "#ffffff", rot=[0, 0, -7],
           tex=f"tex/{SLUG}_seal.png", rough=0.9, cast=False, opacity=0.995),
    K.mesh("m_ok", "plane", [-0.1, 0.35, PZ], [3.3, 0.96, 1], "#ffffff", rot=[0, 0, -2],
           tex=f"tex/{SLUG}_approved.png", rough=0.9, cast=False, opacity=0.995),
    K.mesh("m_ship", "plane", [0.1, -1.15, PZ], [2.7, 0.9, 1], "#ffffff", rot=[0, 0, 3],
           tex=f"tex/{SLUG}_shipped.png", rough=0.9, cast=False, opacity=0.995),
]
# the stamp lifting off the fresh mark
SG = "stamp"
layers += [
    K.group(SG, [0.75, -3.05, 1.35], [-16, 10, 8]),
    K.mesh("rubber", "box", [0, 0, 0.04], [2.7, 0.9, 0.08], "#5a3b34", parent=SG, rough=0.8),
    K.mesh("block", "roundedBox", [0, 0, 0.28], [2.82, 1.02, 0.4], WOOD, parent=SG, rough=0.55, clearcoat=0.3),
    K.mesh("neck", "cylinder", [0, 0, 0.72], [0.18, 0.6, 0.18], WOOD, parent=SG, rot=[90, 0, 0], rough=0.5,
           clearcoat=0.3),
    K.mesh("knob", "sphere", [0, 0, 1.12], [0.38, 0.38, 0.34], "#a3744a", parent=SG, rough=0.45, clearcoat=0.4),
    K.mesh("label", "box", [0, -0.28, 0.49], [1.4, 0.3, 0.02], "#f7efe0", parent=SG, rough=0.9),
]
# ink tin at the frame edge, lid open beside it
layers += [
    K.mesh("tin", "cylinder", [-1.45, -3.35, 0.14], [0.72, 0.28, 0.72], "#9ea3aa", rot=[90, 0, 0], rough=0.35,
           metal=0.7),
    K.mesh("pad", "cylinder", [-1.45, -3.35, 0.29], [0.64, 0.02, 0.64], "#26324a", rot=[90, 0, 0], rough=0.95),
]
TGT = (0, 0, 0)
layers += [K.key_light((0.8, 5.5, 12.0), TGT, 3.6, "#ffffff"), K.fill_light(0.5, "#f8f4ec", "#e6d6bb")]
CAM = ((0, -5.0, 12.2), (0, 0.15, 0)); FOV = 32
layers.append(K.camera(CAM[0], CAM[1], FOV))
scene = {"name": "Stamp Pad proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": KRAFT},
         "world": {"env": "studio", "envIntensity": 0.2, "exposure": 1.0, "floor": False, "shadowSoftness": 0.8,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.05, "saturation": 1.06, "temperature": 0.0, "vignette": 0.05, "grain": 0.012,
                   "bloom": 0, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
