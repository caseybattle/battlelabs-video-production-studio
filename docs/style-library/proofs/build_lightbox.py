"""Proof still for style 20 Lightbox (docs/style-library/LIBRARY.md): a printable planner page has just slid onto a
glowing light table over a sheet of tracing film and a second print, with a loupe, two clips and a film strip
caption. Textures are generated here with PIL. Run: python build_lightbox.py"""
import os, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import _proofkit as K

SLUG = "lightbox"
GLOW, ALU, INK = "#fff8ec", "#c9c6bf", K.INK
FD = "C:/Windows/Fonts/"
os.makedirs(K.TEX, exist_ok=True)
T = lambda n: os.path.join(K.TEX, f"{SLUG}_{n}.png")


def font(name, size):
    return ImageFont.truetype(FD + name, size)


def bake():
    # hero page: a bright printable planner page
    W, H = 1000, 1300
    im = Image.new("RGB", (W, H), "#fffdf8"); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 170], fill="#2f6fd6")
    d.text((60, 45), "GARDEN PLANNER", font=font("ariblk.ttf", 72), fill="#ffffff")
    cols = ["#f2b632", "#36b37e", "#7b5cd6", "#2fb4c8", "#f07ab0", "#8bc34a"]
    for i in range(6):
        cx, cy = 60 + (i % 2) * 460, 230 + (i // 2) * 330
        d.rounded_rectangle([cx, cy, cx + 420, cy + 290], 26, fill=cols[i])
        if i % 3 == 0:
            d.ellipse([cx + 140, cy + 60, cx + 280, cy + 200], fill="#ffffff")
        elif i % 3 == 1:
            for k in range(4):
                d.ellipse([cx + 60 + k * 80, cy + 120, cx + 120 + k * 80, cy + 220], fill="#ffffff")
                d.rectangle([cx + 86 + k * 80, cy + 60, cx + 94 + k * 80, cy + 130], fill="#ffffff")
        else:
            for k in range(5):
                d.rectangle([cx + 50 + k * 70, cy + 230 - (k + 1) * 34, cx + 100 + k * 70, cy + 240], fill="#ffffff")
    im.save(T("page"))
    # second print under it: bold stripes
    im = Image.new("RGB", (900, 1200), "#fffdf8"); d = ImageDraw.Draw(im)
    sc = ["#2fb4c8", "#f2b632", "#36b37e", "#2f6fd6", "#7b5cd6"]
    for i in range(10):
        d.rectangle([0, i * 120, 900, i * 120 + 70], fill=sc[i % 5])
    im.save(T("print"))
    # tracing film: faint grid with alpha
    im = Image.new("RGBA", (800, 1100), (255, 255, 255, 70)); d = ImageDraw.Draw(im)
    for x in range(0, 800, 50):
        d.line([x, 0, x, 1100], fill=(60, 90, 140, 150 if x % 200 == 0 else 80), width=2)
    for y in range(0, 1100, 50):
        d.line([0, y, 800, y], fill=(60, 90, 140, 150 if y % 200 == 0 else 80), width=2)
    im.save(T("film"))
    # caption film strip: ink printed on clear film, sprocket holes
    im = Image.new("RGBA", (1400, 260), (250, 248, 242, 120)); d = ImageDraw.Draw(im)
    for x in range(20, 1400, 70):
        d.rounded_rectangle([x, 14, x + 36, 44], 6, fill=(30, 28, 25, 220))
        d.rounded_rectangle([x, 216, x + 36, 246], 6, fill=(30, 28, 25, 220))
    d.text((60, 72), "PRINT READY  PAGE 12", font=font("ariblk.ttf", 96), fill=(29, 27, 24, 255))
    im.save(T("strip"))


bake()
def binder(x, y, rz):
    """A black binder clip seen from above: a dark body and two bright wire handles."""
    g = f"clip_{x}"
    return [K.group(g, [x, y, 0.05], [0, 0, rz]),
            K.mesh(g + "b", "roundedBox", [0, 0, 0.06], [0.62, 0.36, 0.14], "#1f2023", parent=g, rough=0.35,
                   clearcoat=0.6),
            K.mesh(g + "w1", "box", [-0.2, 0.36, 0.15], [0.035, 0.5, 0.035], "#b9bcc2", parent=g, rough=0.25,
                   metal=0.9, rot=[0, 0, 8]),
            K.mesh(g + "w2", "box", [0.2, 0.36, 0.15], [0.035, 0.5, 0.035], "#b9bcc2", parent=g, rough=0.25,
                   metal=0.9, rot=[0, 0, -8]),
            K.mesh(g + "w3", "box", [0, 0.6, 0.15], [0.42, 0.035, 0.035], "#b9bcc2", parent=g, rough=0.25,
                   metal=0.9)]


layers = [K.chip("Light it from below", 0.80, size=56)]
# table and rim
layers += [
    K.mesh("table", "box", [0, 0, -0.1], [9, 13, 0.2], GLOW, rough=0.6, emissive=GLOW, emissiveIntensity=1.15,
           cast=False),
    K.mesh("rimL", "box", [-2.2, 0, 0.02], [0.14, 13, 0.08], ALU, rough=0.4, metal=0.3),
    K.mesh("rimB", "box", [0, -3.98, 0.02], [9, 0.14, 0.08], ALU, rough=0.4, metal=0.3),
]
# sheets: print at the back, tracing film, hero page settling on top
layers += [
    K.art("print", [1.15, 2.05, 0.004], [2.7, 3.6, 1], f"tex/{SLUG}_print.png", rot=[0, 0, -11]),
    K.mesh("film", "plane", [-0.75, 1.35, 0.012], [2.6, 3.55, 1], "#ffffff", rot=[0, 0, 7],
           tex=f"tex/{SLUG}_film.png", rough=0.2, cast=False, opacity=0.995),
    K.art("page", [0.05, -0.35, 0.02], [3.25, 4.22, 1], f"tex/{SLUG}_page.png", rot=[0, 0, -3.5]),
    K.mesh("strip", "plane", [-0.25, -3.25, 0.03], [3.9, 0.72, 1], "#ffffff", rot=[0, 0, 2.5],
           tex=f"tex/{SLUG}_strip.png", rough=0.2, cast=False, opacity=0.995),
]
# loupe and two paper clips: the only thick objects, so they read dark on the glow
layers += [
    K.mesh("loupe_rim", "torus", [1.2, 2.75, 0.25], [0.6, 0.6, 0.6], "#8a8d93", rough=0.3, metal=0.5),
    K.mesh("loupe_body", "cylinder", [1.2, 2.75, 0.12], [0.62, 0.24, 0.62], "#33363b", rot=[90, 0, 0],
           rough=0.4, metal=0.5, opacity=0.35),
    K.mesh("loupe_lens", "cylinder", [1.2, 2.75, 0.27], [0.56, 0.03, 0.56], "#ffffff", rot=[90, 0, 0],
           rough=0.05, transmission=0.9, clearcoat=1.0),
    *binder(-1.55, 1.62, -3.5), *binder(1.72, -1.6, -93),
]
TGT = (0, 0, 0)
layers += [K.key_light((5.0, 6.0, 7.0), TGT, 2.4, "#ffe6c4"), K.fill_light(0.7, "#fffaf2", "#f3eadb"),
           {"id": "under", "type": "light", "props": {"kind": "point", "intensity": 0.6, "color": "#fff8ec",
                                                     "position": [0, 0, -1.0], "castShadow": False}}]
CAM = ((0, -0.6, 13.0), (0, 0.15, 0)); FOV = 34
layers.append(K.camera(CAM[0], CAM[1], FOV))
scene = {"name": "Lightbox proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": GLOW},
         "world": {"env": "studio", "envIntensity": 0.2, "exposure": 1.0, "floor": False, "shadowSoftness": 0.8,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.06, "saturation": 1.08, "temperature": 0.02, "vignette": 0.04, "grain": 0.012,
                   "bloom": 0.15, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
