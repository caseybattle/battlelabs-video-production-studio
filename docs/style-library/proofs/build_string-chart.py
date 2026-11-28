"""Proof still for style 36 String Chart (docs/style-library/LIBRARY.md): a bright cork pinboard in a light frame,
pinned node cards for one simple content workflow, teal and mustard string between the pins and one coral link
(the feedback loop that matters). Final pull-out frame: the whole map. Cork grain is generated with PIL.
Run: python build_string-chart.py"""
import math, os, random
from PIL import Image, ImageFilter
import _proofkit as K

SLUG = "string-chart"
CORK, FRAME, CARD, TEAL, MUSTARD, INK = "#d8b48a", "#f1e9dc", "#fbf8f1", "#4c9a96", "#d8a93c", "#1d1b18"
os.makedirs(K.TEX, exist_ok=True)
CORK_TEX = os.path.join(K.TEX, "string-chart_cork.png")


def bake_cork():
    random.seed(36)
    base = Image.new("RGB", (512, 512), (216, 180, 138))
    px = base.load()
    for _ in range(26000):
        x, y = random.randrange(512), random.randrange(512)
        d = random.choice([-38, -26, -16, 14, 22])
        r, g, b = px[x, y]
        for dx, dy in ((0, 0), (1, 0), (0, 1)):
            xx, yy = (x + dx) % 512, (y + dy) % 512
            px[xx, yy] = (max(0, min(255, r + d)), max(0, min(255, g + d - 2)), max(0, min(255, b + d - 6)))
    base = base.filter(ImageFilter.GaussianBlur(0.6))
    # lift toward white so the texture multiplies to the palette value, not darker
    lut = [min(255, int(v * 1.0)) for v in range(256)] * 3
    base.point(lut).save(CORK_TEX)


bake_cork()

layers = []
CAM = ((0, 0, 16.0), (0, 0, 0)); FOV = 32

# board + frame
BW, BH = 4.7, 8.6
layers += [
    K.mesh("cork", "box", [0, 0, -0.05], [BW, BH, 0.1], "#ffffff", tex="tex/string-chart_cork.png",
           textureRepeat=2, rough=0.95),
    K.mesh("frameL", "box", [-BW / 2 - 0.16, 0, 0.0], [0.32, BH + 0.64, 0.24], FRAME, rough=0.6, clearcoat=0.2),
    K.mesh("frameR", "box", [BW / 2 + 0.16, 0, 0.0], [0.32, BH + 0.64, 0.24], FRAME, rough=0.6, clearcoat=0.2),
    K.mesh("frameT", "box", [0, BH / 2 + 0.16, 0.0], [BW, 0.32, 0.24], FRAME, rough=0.6, clearcoat=0.2),
    K.mesh("frameB", "box", [0, -BH / 2 - 0.16, 0.0], [BW, 0.32, 0.24], FRAME, rough=0.6, clearcoat=0.2),
    K.mesh("wall", "plane", [0, 0, -0.3], [30, 30, 1], "#f4efe6", rough=0.95, cast=False),
]

# nodes: name, x, y, card tilt, pin colour
NODES = [
    ("IDEA", -1.15, 2.85, -4, "#5d8fd6"),
    ("NOTES", 1.2, 3.0, 5, "#f2c94c"),
    ("DRAFT", 1.0, 1.0, -3, "#6cbf84"),
    ("TOOLS", -1.25, 0.55, 4, "#9c86cf"),
    ("REVIEW", -0.95, -1.55, 3, "#5d8fd6"),
    ("SHIP", 1.25, -1.15, -5, "#6cbf84"),
    ("LEARN", 0.35, -3.0, 2, "#f2c94c"),
]
CW, CH = 1.55, 0.9
pins = {}
for i, (name, x, y, tilt, pc) in enumerate(NODES):
    y -= 0.45
    layers.append(K.mesh(f"card_{name}", "box", [x, y, 0.012], [CW, CH, 0.012], CARD, rot=[0, 0, tilt], rough=0.85, emissive=CARD, emissiveIntensity=0.12))
    size = 0.34 if len(name) <= 5 else 0.29
    layers.append(K.mesh(f"label_{name}", "text3d", [x, y - 0.14, 0.03], [size, size, 1], INK, rot=[0, 0, tilt],
                         rough=0.7, text3d=name, depth3d=0.008))
    # pin at the card's top centre (rotated with the card)
    a = math.radians(tilt)
    px, py = x - math.sin(a) * 0.27, y + math.cos(a) * 0.27
    pins[name] = (px, py)
    layers.append(K.mesh(f"pinhead_{name}", "sphere", [px, py, 0.17], [0.13, 0.13, 0.11], pc, rough=0.25,
                         clearcoat=0.8))
    layers.append(K.mesh(f"pinneck_{name}", "cylinder", [px, py, 0.08], [0.03, 0.12, 0.03], "#c9c9c9",
                         rot=[90, 0, 0], rough=0.3, metal=0.8))

# links: from, to, colour
LINKS = [("IDEA", "NOTES", TEAL), ("IDEA", "TOOLS", MUSTARD), ("NOTES", "DRAFT", TEAL), ("TOOLS", "DRAFT", MUSTARD),
         ("DRAFT", "REVIEW", TEAL), ("TOOLS", "REVIEW", TEAL), ("REVIEW", "SHIP", MUSTARD), ("SHIP", "LEARN", TEAL),
         ("DRAFT", "SHIP", MUSTARD), ("LEARN", "IDEA", K.CORAL)]
for i, (a, b, col) in enumerate(LINKS):
    (x1, y1), (x2, y2) = pins[a], pins[b]
    L = math.hypot(x2 - x1, y2 - y1)
    ang = math.degrees(math.atan2(y2 - y1, x2 - x1)) - 90
    r = 0.028 if col == K.CORAL else 0.022
    z = 0.11 + 0.004 * i
    if col == K.CORAL:
        # the key link bows around the left side of the map: three straight runs via two extra pins
        pts = [pins[a], (-1.95, -2.75), (-2.0, 1.2), pins[b]]
        for j in range(3):
            (u1, v1), (u2, v2) = pts[j], pts[j + 1]
            LL = math.hypot(u2 - u1, v2 - v1); aa = math.degrees(math.atan2(v2 - v1, u2 - u1)) - 90
            layers.append(K.mesh(f"str_{i}_{j}", "cylinder", [(u1 + u2) / 2, (v1 + v2) / 2, z], [r, LL, r], col,
                                 rot=[0, 0, aa], rough=0.75))
        for j, (u, v) in enumerate(pts[1:3]):
            layers.append(K.mesh(f"pinhead_k{j}", "sphere", [u, v, 0.17], [0.11, 0.11, 0.09], K.CORAL, rough=0.25,
                                 clearcoat=0.8))
            layers.append(K.mesh(f"pinneck_k{j}", "cylinder", [u, v, 0.08], [0.03, 0.12, 0.03], "#c9c9c9",
                                 rot=[90, 0, 0], rough=0.3, metal=0.8))
        continue
    layers.append(K.mesh(f"str_{i}", "cylinder", [(x1 + x2) / 2, (y1 + y2) / 2, z], [r, L, r], col,
                         rot=[0, 0, ang], rough=0.75))

# caption card in the top band, Inter 800 overlay in ink
CAP_Y = 3.5
layers.append(K.mesh("capcard", "box", [0, CAP_Y, 0.014], [3.3, 0.62, 0.012], CARD, rot=[0, 0, 0], rough=0.85, emissive=CARD, emissiveIntensity=0.12))
for j, (u, c) in enumerate(((-1.45, "#e8e2d6"), (1.45, "#e8e2d6"))):
    layers.append(K.mesh(f"cappin{j}", "sphere", [u, CAP_Y + 0.13, 0.12], [0.09, 0.09, 0.08], "#ffffff", rough=0.3,
                         clearcoat=0.6))
yfrac = K.project((0, CAP_Y, 0.03), CAM[0], CAM[1], FOV)[1] / K.H
layers.insert(0, {"id": "caption", "type": "text", "props": {
    "text": "How it all connects", "font": "Inter", "weight": "800", "size": 50, "color": INK, "bg": CARD,
    "bgOpacity": 0, "bgPad": 0, "bgRadius": 0, "x": 0.5, "y": round(yfrac, 4), "maxWidth": 0.84, "align": "center",
    "lineHeight": 1.0, "reveal": "none", "exit": "none", "shadow": 0, "glow": 0}})

TGT = (0, 0, 0)
layers += [K.key_light((-6.0, 6.5, 9.0), TGT, 4.3, "#fff6ea"), K.fill_light(0.5, "#f7f6f2", "#e8e2d6")]
layers.append(K.camera(CAM[0], CAM[1], FOV))
scene = {"name": "String Chart proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": "#f4efe6"},
         "world": {"env": "studio", "envIntensity": 0.22, "exposure": 1.0, "floor": False, "shadowSoftness": 0.6,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.05, "saturation": 1.08, "temperature": 0.02, "vignette": 0.05, "grain": 0.015,
                   "bloom": 0, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
