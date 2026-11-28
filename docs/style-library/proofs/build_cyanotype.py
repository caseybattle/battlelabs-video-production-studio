"""Proof still for style 22 Cyanotype (docs/style-library/LIBRARY.md): the lift. A leaf cut-out and a brass key are
being lifted off a cyan sun print on a birch board, revealing the white prints they left, beside the printed word
MADE, a ruler print and fern sprigs. The print is a generated texture (the preview has no print filter).
Run: python build_cyanotype.py"""
import os, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
import _proofkit as K

SLUG = "cyanotype"
CYAN, DEEP, PAPER, BIRCH = (42, 95, 160), (31, 76, 134), (247, 244, 236), "#e6d8bf"
os.makedirs(K.TEX, exist_ok=True)
T = lambda n: os.path.join(K.TEX, f"{SLUG}_{n}.png")
PW, PH = 4.1, 7.6                      # paper size in units
PX = 240                               # texture px per unit
PC = (0.0, -0.85)                       # paper centre
LEAF_AT, KEY_AT = (-0.85, 2.35), (1.05, -1.25)   # print positions (paper-local units)


def to_px(x, y):
    return (int((x + PW / 2) * PX), int((PH / 2 - y) * PX))


def leaf_poly(cx, cy, L, Wd, ang, n=40):
    pts = []
    for i in range(n + 1):
        t = i / n
        pts.append((t * L - L / 2, Wd / 2 * math.sin(math.pi * t) ** 0.8))
    for i in range(n, -1, -1):
        t = i / n
        pts.append((t * L - L / 2, -Wd / 2 * math.sin(math.pi * t) ** 0.8))
    c, s = math.cos(ang), math.sin(ang)
    return [(cx + x * c - y * s, cy + x * s + y * c) for x, y in pts]


def bake():
    w, h = int(PW * PX), int(PH * PX)
    random.seed(3)
    # mottled cyan ground
    n = Image.effect_noise((w // 8, h // 8), 60).resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(6))
    base = Image.new("RGB", (w, h), CYAN)
    deep = Image.new("RGB", (w, h), DEEP)
    ground = Image.composite(deep, base, n.point(lambda v: max(0, min(255, (v - 100) * 2))))
    grain = Image.effect_noise((w, h), 22).point(lambda v: v - 128)
    ground = Image.merge("RGB", [ImageChops.add(ch, grain.point(lambda v: 0), 1, 0) for ch in ground.split()])
    # white print mask
    m = Image.new("L", (w, h), 0); d = ImageDraw.Draw(m)
    lp = leaf_poly(*to_px(*LEAF_AT), 2.0 * PX, 0.95 * PX, math.radians(-38))
    d.polygon(lp, fill=255)
    cx, cy = to_px(*LEAF_AT)
    a = math.radians(-38)
    d.line([(cx - 1.25 * PX * math.cos(a), cy - 1.25 * PX * math.sin(a)), (cx, cy)], fill=255, width=14)
    for k in range(-3, 4):                                       # veins stay cyan
        px_, py_ = cx + k * 0.24 * PX * math.cos(a), cy + k * 0.24 * PX * math.sin(a)
        for sgn in (1, -1):
            b = a + sgn * math.radians(50)
            d.line([(px_, py_), (px_ + 0.32 * PX * math.cos(b), py_ + 0.32 * PX * math.sin(b))], fill=0, width=5)
    d.line([lp[0], (cx + 1.0 * PX * math.cos(a), cy + 1.0 * PX * math.sin(a))], fill=0, width=6)
    # key print
    kx, ky = to_px(*KEY_AT)
    d.ellipse([kx - 120, ky - 120, kx + 120, ky + 120], fill=255)
    d.ellipse([kx - 52, ky - 52, kx + 52, ky + 52], fill=0)
    d.rectangle([kx - 460, ky - 28, kx - 100, ky + 28], fill=255)
    for tx, tw, th in [(360, 34, 70), (410, 40, 52)]:
        d.rectangle([kx - tx - tw, ky + 20, kx - tx, ky + 20 + th], fill=255)
    # ruler print with cyan ticks
    rx0, ry0 = to_px(-1.75, -2.85); rx1, ry1 = to_px(1.75, -3.4)
    d.rectangle([rx0, ry0, rx1, ry1], fill=255)
    for i in range(0, rx1 - rx0 - 20, 24):
        d.rectangle([rx0 + 14 + i, ry0, rx0 + 18 + i, ry0 + (56 if i % 120 == 0 else 30)], fill=0)
    # stencil word with bridges
    f = ImageFont.truetype("C:/Windows/Fonts/ariblk.ttf", int(1.05 * PX))
    wx, wy = to_px(-1.8, 1.05)
    d.text((wx, wy), "MADE", font=f, fill=255)
    bb = d.textbbox((wx, wy), "MADE", font=f)
    for bx in range(bb[0] + 70, bb[2], 150):
        d.rectangle([bx, bb[1], bx + 10, bb[3]], fill=0)
    # fern sprigs
    for (fx, fy, ang, L) in [(1.3, 3.5, 2.2, 1.5), (-1.75, -0.95, 0.35, 1.0), (1.55, 1.95, 1.8, 0.9)]:
        sx, sy = to_px(fx, fy)
        ex, ey = sx + L * PX * math.cos(ang), sy - L * PX * math.sin(ang)
        d.line([(sx, sy), (ex, ey)], fill=255, width=8)
        for t in range(1, 10):
            px_, py_ = sx + (ex - sx) * t / 10, sy + (ey - sy) * t / 10
            ll = 0.22 * PX * (1 - t / 12)
            for sgn in (1, -1):
                b = -ang + sgn * 1.0
                d.polygon(leaf_poly(px_ + ll / 2 * math.cos(b), py_ + ll / 2 * math.sin(b), ll, ll * 0.4, b, 10), fill=255)
    soft = m.filter(ImageFilter.GaussianBlur(2.2))
    halo = m.filter(ImageFilter.GaussianBlur(14)).point(lambda v: int(v * 0.35))
    white = Image.new("RGB", (w, h), PAPER)
    pale = Image.new("RGB", (w, h), (150, 182, 214))
    out = Image.composite(pale, ground, halo)
    out = Image.composite(white, out, soft)
    paper_grain = Image.effect_noise((w, h), 14).filter(ImageFilter.GaussianBlur(0.6))
    out = ImageChops.multiply(out, Image.merge("RGB", [paper_grain.point(lambda v: 232 + v * 23 // 255)] * 3))
    out.save(T("print"))
    # leaf cut-out with alpha (a green pressed leaf)
    lw, lh = int(2.3 * PX), int(1.2 * PX)
    leaf = Image.new("RGBA", (lw, lh), (0, 0, 0, 0)); ld = ImageDraw.Draw(leaf)
    poly = leaf_poly(lw / 2 + 0.08 * PX, lh / 2, 2.0 * PX, 0.95 * PX, 0)
    ld.polygon(poly, fill=(74, 150, 82, 255))
    ld.line([(0, lh / 2), (lw / 2 + 1.0 * PX, lh / 2)], fill=(52, 112, 60, 255), width=12)
    for k in range(-3, 4):
        x0 = lw / 2 + 0.08 * PX + k * 0.24 * PX
        for sgn in (1, -1):
            ld.line([(x0, lh / 2), (x0 + 0.2 * PX, lh / 2 + sgn * 0.25 * PX)], fill=(58, 125, 66, 255), width=5)
    leaf.save(T("leaf"))


bake()
layers = [K.chip("How it was made", 0.112, size=56)]
P = lambda x, y, z: [PC[0] + x, PC[1] + y, z]
layers += [
    K.mesh("board", "box", [0, 0, -0.15], [10, 14, 0.3], BIRCH, rough=0.75),
    K.art("paper", [PC[0], PC[1], 0.005], [PW, PH, 1], f"tex/{SLUG}_print.png"),
    # leaf cut-out mid lift: up, sideways, tilted
    K.art("leaf", P(LEAF_AT[0] + 0.45, LEAF_AT[1] + 0.35, 1.5), [2.3, 1.2, 1], f"tex/{SLUG}_leaf.png",
          rot=[14, -10, -24], opacity=0.995),
]
# brass key lifted higher and drifting toward frame edge
KG = "brasskey"
layers += [
    K.group(KG, P(KEY_AT[0] - 0.25, KEY_AT[1] - 0.35, 2.2), [8, -12, 12]),
    K.mesh("bow", "torus", [0, 0, 0], [0.38, 0.38, 0.6], "#d8ac52", parent=KG, rough=0.35, metal=0.55),
    K.mesh("shaft", "box", [-0.78, 0, 0], [1.2, 0.18, 0.09], "#d8ac52", parent=KG, rough=0.35, metal=0.55),
    K.mesh("t1", "box", [-1.18, -0.2, 0], [0.12, 0.25, 0.09], "#d8ac52", parent=KG, rough=0.35, metal=0.55),
    K.mesh("t2", "box", [-1.36, -0.16, 0], [0.14, 0.2, 0.09], "#d8ac52", parent=KG, rough=0.35, metal=0.55),
]
TGT = (0, 0, 0)
layers += [K.key_light((1.2, 2.2, 14.0), TGT, 3.8, "#fff3e0"), K.fill_light(0.4, "#f7f4ec", "#e6d8bf")]
CAM = ((0, 0, 13.0), TGT); FOV = 36
layers.append(K.camera(CAM[0], CAM[1], FOV))
scene = {"name": "Cyanotype proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": BIRCH},
         "world": {"env": "studio", "envIntensity": 0.2, "exposure": 1.0, "floor": False, "shadowSoftness": 0.5,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.05, "saturation": 1.06, "temperature": 0.0, "vignette": 0.05, "grain": 0.012,
                   "bloom": 0, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
