"""Proof still for style 26 Balsa (docs/style-library/LIBRARY.md): a half-built balsa wing panel pinned over its
printed plan on a sage cutting mat. The next rib has lifted out of the balsa sheet and hangs over its empty
station, mid-way into the frame (the most telling frame of "parts pop out and slot in, in order").

Textures (generated here with PIL/numpy, our own words only): balsa grain (near-white, tinted by the mesh colour),
the printed plan, the cutting-mat grid, and the balsa sheet with laser-cut rib outlines and one empty cut-out.
Run: python build_balsa.py
"""
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import _proofkit as K

SLUG = "balsa"
BALSA, MAT, PAPER, INK = "#ead7b4", "#9fb8a4", "#f7f3ea", "#1d1b18"
os.makedirs(K.TEX, exist_ok=True)
T = lambda n: os.path.join(K.TEX, f"balsa_{n}.png")
FONT = "C:/Windows/Fonts/arialbd.ttf"


def grain(w, h, seed, lo=200, hi=255):
    rng = np.random.default_rng(seed)
    rows = rng.normal(0, 1, (h // 4 + 1,))
    rows = np.repeat(rows, 4)[:h]
    rows = np.convolve(rows, np.ones(5) / 5, mode="same")
    fine = rng.normal(0, 1, (h, w // 32 + 1)).repeat(32, axis=1)[:, :w]
    v = 0.75 * rows[:, None] + 0.25 * fine + 0.25 * np.sin(np.linspace(0, 14 * math.pi, h))[:, None]
    v = (v - v.min()) / (v.max() - v.min())
    return (lo + (hi - lo) * v).astype(np.uint8)


def bake():
    # wood grain tile (streaks run along u)
    Image.fromarray(grain(512, 512, 3, 214, 255)).convert("RGB").save(T("grain"))
    # cutting mat: white with grey grid (tinted sage by the mesh colour)
    m = Image.new("RGB", (1024, 1024), (255, 255, 255)); d = ImageDraw.Draw(m)
    for i in range(0, 1024, 32):
        d.line([(i, 0), (i, 1023)], fill=(222, 228, 224), width=1)
        d.line([(0, i), (1023, i)], fill=(222, 228, 224), width=1)
    for i in range(0, 1024, 160):
        d.line([(i, 0), (i, 1023)], fill=(196, 206, 200), width=3)
        d.line([(0, i), (1023, i)], fill=(196, 206, 200), width=3)
    m.save(T("mat"))
    # printed plan (portrait; top of the image = far end of the mat)
    W, H = 1200, 1800
    p = Image.new("RGB", (W, H), (247, 243, 234)); d = ImageDraw.Draw(p)
    ink, faint = (29, 27, 24), (120, 126, 140)
    f_big, f_mid, f_sm = (ImageFont.truetype(FONT, s) for s in (64, 34, 26))
    d.rectangle([24, 24, W - 24, H - 24], outline=ink, width=4)
    d.text((60, 50), "WING PANEL A", font=f_big, fill=ink)
    d.text((62, 130), "SCALE 1:1   BUILD IN ORDER", font=f_mid, fill=faint)
    # wing outline + rib stations (match the 3D model layout)
    x0, x1, y0, y1 = 300, 900, 250, 1650
    d.rectangle([x0, y0, x1, y1], outline=ink, width=3)
    for k in range(8):
        y = y0 + 80 + k * 180
        d.line([(x0 - 30, y), (x1 + 30, y)], fill=ink, width=3)
        d.text((x1 + 50, y - 16), f"RIB {8 - k}", font=f_mid, fill=ink)
        d.ellipse([x0 + 60, y - 6, x0 + 72, y + 6], outline=faint, width=2)
    d.line([(x0 + 140, y0), (x0 + 140, y1)], fill=faint, width=2)
    d.line([(x1 - 120, y0), (x1 - 120, y1)], fill=faint, width=2)
    d.text((40, 900), "SPAR", font=f_mid, fill=ink)
    d.text((40, 1700), "PIN HERE", font=f_sm, fill=faint)
    for yy in range(260, 1640, 40):
        d.line([(x0 + 2, yy), (x0 + 12, yy)], fill=faint, width=1)
    p.save(T("plan"))
    # balsa sheet: grain baked in colour, laser-cut rib outlines, one empty cut-out
    g = grain(900, 1200, 9, 0, 255).astype(np.float32) / 255
    base = np.array([234, 215, 180], np.float32)
    rgb = (base[None, None, :] * (0.9 + 0.1 * g[..., None])).clip(0, 255).astype(np.uint8)
    s = Image.fromarray(rgb); d = ImageDraw.Draw(s)
    cut = (150, 112, 70)
    for k in range(5):
        y = 120 + k * 210
        box = [80, y, 820, y + 120]
        if k == 1:
            d.rounded_rectangle(box, 60, fill=(92, 70, 48))        # empty slot: the part has popped out
        d.rounded_rectangle(box, 60, outline=cut, width=5)
        d.rectangle([250, y + 40, 290, y + 80], outline=cut, width=4)
        d.rectangle([600, y + 40, 640, y + 80], outline=cut, width=4)
    s.save(T("sheet"))


bake()
layers = [K.chip("Built in order", 0.668, size=54, x=0.36)]
WOOD = dict(tex="tex/balsa_grain.png", rough=0.85)

# mat + plan (flat on the table, y up)
layers += [
    K.mesh("mat", "box", [0, -0.05, 0], [16, 0.1, 24], MAT, tex="tex/balsa_mat.png", textureRepeat=3, rough=0.9),
    K.art("plan", [-0.4, 0.003, -0.6], [6.0, 9.0, 1], "tex/balsa_plan.png", rot=[-90, 0, 0]),
]
# plan geometry maps to world: u in [0,1] -> x in [-3.4, 2.6], v in [0,1] -> z in [-5.1, 3.9]
def px2w(px, py):
    return (-3.4 + px / 1200 * 6.0, -5.1 + py / 1800 * 9.0)

xl, _ = px2w(300, 0); xr, _ = px2w(900, 0)
stations = [px2w(0, 250 + 80 + k * 180)[1] for k in range(8)]    # far (k=0) to near (k=7)
built = stations[:5]
cx = (xl + xr) / 2
for i, z in enumerate(built):
    layers.append(K.mesh(f"rib{i}", "roundedBox", [cx, 0.2, z], [xr - xl + 0.3, 0.36, 0.05], BALSA, **WOOD))
sx1, sx2 = px2w(440, 0)[0], px2w(780, 0)[0]
zf, zn = stations[0] - 0.4, stations[-1] + 0.4
for i, sx in enumerate((sx1, sx2)):
    layers.append(K.mesh(f"spar{i}", "box", [sx, 0.42, (zf + zn) / 2], [0.09, 0.09, zn - zf], BALSA, **WOOD))
layers.append(K.mesh("lead", "box", [xl - 0.1, 0.22, (zf + built[-1] + 0.3) / 2], [0.1, 0.12, built[-1] + 0.3 - zf],
                     BALSA, **WOOD))
# the next rib in flight: lifted from the sheet, angled toward its empty station
nz = stations[5]
layers.append(K.mesh("rib_next", "roundedBox", [cx + 0.5, 1.1, nz + 0.15], [xr - xl + 0.3, 0.36, 0.05], BALSA,
                     rot=[10, -7, -12], **WOOD))
# balsa sheet with the remaining parts, to the right
layers.append(K.mesh("sheet", "box", [1.5, 0.03, 5.5], [2.7, 0.06, 3.6], "#ffffff", tex="tex/balsa_sheet.png",
                     rough=0.85, rot=[0, 78, 0]))
# dressmaker pins (no coral: the caption chip is this proof's one accent)
PIN = ["#3d6fb8", "#f2c94c", "#6cbf84", "#3d6fb8", "#f2c94c", "#9c86cf"]
pins = [(sx1 - 0.18, stations[0]), (sx2 + 0.18, stations[1]), (sx1 - 0.18, stations[2]),
        (sx2 + 0.18, stations[3]), (sx1 - 0.18, stations[4]), (xl - 0.12, stations[3] + 0.5)]
for i, (x, z) in enumerate(pins):
    tilt = [8, -10, 6, -6, 10, -8][i]
    layers.append(K.mesh(f"pin{i}", "cylinder", [x, 0.3, z], [0.018, 0.6, 0.018], "#cfd3d8", rot=[0, 0, tilt],
                         rough=0.3, metal=0.9))
    hx = x - math.sin(math.radians(tilt)) * 0.32
    layers.append(K.mesh(f"pinh{i}", "sphere", [hx, 0.62, z], [0.09, 0.09, 0.09], PIN[i], rough=0.3, clearcoat=0.6))
# craft knife in the near foreground
layers += [
    K.mesh("knife", "cylinder", [-2.3, 0.09, 5.3], [0.09, 2.2, 0.09], "#5d8fd6", rot=[90, 0, -70], rough=0.4),
    K.mesh("knife_c", "cylinder", [-1.17, 0.09, 5.71], [0.1, 0.25, 0.1], "#cfd3d8", rot=[90, 0, -70], rough=0.3, metal=0.9),
    K.mesh("blade", "box", [-0.86, 0.06, 5.82], [0.42, 0.02, 0.13], "#eef0f3", rot=[0, -20, 0], rough=0.2, metal=0.6),
]
# loose spare strips
layers += [K.mesh(f"strip{i}", "box", [3.4 + i * 0.25, 0.03, -2.4 + i * 0.1], [0.08, 0.06, 4.2], BALSA,
                  rot=[0, 4 - i * 3, 0], **WOOD) for i in range(3)]

TGT = (-0.1, 0, 1.3)
layers += [K.key_light((7.5, 7.5, 4.5), TGT, 3.8, "#ffdcae"), K.fill_light(0.5, "#eef3f6", "#d9cdb5")]
CAM = ((0.9, 15.0, 12.6), TGT); FOV = 32
layers.append(K.camera(CAM[0], CAM[1], FOV))
scene = {"name": "Balsa proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": MAT},
         "world": {"env": "studio", "envIntensity": 0.2, "exposure": 1.0, "floor": False, "shadowSoftness": 0.5,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.05, "saturation": 1.08, "temperature": 0.02, "vignette": 0.05, "grain": 0.015,
                   "bloom": 0, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
