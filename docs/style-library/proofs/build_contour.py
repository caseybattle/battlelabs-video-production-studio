"""Proof still for style 35 Contour (docs/style-library/LIBRARY.md): a growth story as a terrain of stacked card
layers on a gridded base board. Three hills grow from front to back (small, middle, tallest); paper flags on pins
name them and the coral flag marks the peak that matters. Low raking warm key so each layer edge throws a step
shadow. The shapes are illustrative, not data. Grid texture is generated with PIL. Run: python build_contour.py"""
import math, os
from PIL import Image, ImageDraw
import _proofkit as K

SLUG = "contour"
BASE, INK, PAPER = "#ede5d4", "#1d1b18", "#fbf8f1"
RAMP = ["#f5eedf", "#e6e6cf", "#d3ddc2", "#b9cdb4", "#a3c2ae", "#8fb6aa", "#7fa9a4"]
os.makedirs(K.TEX, exist_ok=True)
BW, BD = 10.0, 18.0


def bake():
    w, h = 600, 1080
    im = Image.new("RGB", (w, h), (237, 229, 212))
    d = ImageDraw.Draw(im)
    for x in range(0, w + 1, 15):
        d.line([(x, 0), (x, h)], fill=(222, 212, 192) if x % 60 else (205, 194, 172), width=1 if x % 60 else 2)
    for y in range(0, h + 1, 15):
        d.line([(0, y), (w, y)], fill=(222, 212, 192) if y % 60 else (205, 194, 172), width=1 if y % 60 else 2)
    im.save(os.path.join(K.TEX, "contour_grid.png"))


bake()


def ramp(t):
    t = max(0.0, min(1.0, t)) * (len(RAMP) - 1)
    i = min(int(t), len(RAMP) - 2); f = t - i
    a = [int(RAMP[i][j:j + 2], 16) for j in (1, 3, 5)]; b = [int(RAMP[i + 1][j:j + 2], 16) for j in (1, 3, 5)]
    return "#" + "".join(f"{round(x + (y - x) * f):02x}" for x, y in zip(a, b))


TH, PITCH = 0.075, 0.105      # card thickness and layer pitch (gap shows the edge)
MAXL = 15
# hills: centre x, z, radius x, radius z, levels, yaw, drift of each layer's centre (gives an organic stack)
HILLS = [(0.45, 0.5, 1.05, 0.85, 5, 15, (0.03, -0.02)),
         (-0.4, -2.0, 1.35, 1.1, 9, -20, (0.04, 0.03)),
         (0.3, -4.8, 1.6, 1.35, 15, 30, (-0.035, 0.035))]
layers = []
tops = []
for hi, (cx, cz, rx, rz, n, yaw, (dx, dz)) in enumerate(HILLS):
    for k in range(n):
        f = (1 - k / n) ** 0.75
        f = 0.25 + 0.75 * f
        x, z = cx + dx * k, cz + dz * k
        y = k * PITCH + TH / 2
        col = ramp(k / (MAXL - 1))
        layers.append(K.mesh(f"h{hi}_l{k}", "cylinder", [x, y, z], [2 * rx * f, TH, 2 * rz * f], col,
                             rot=[0, yaw + k * 3, 0], rough=0.95))
        if k:  # hidden spacer that holds the layer up, slightly darker so the gap reads
            layers.append(K.mesh(f"h{hi}_s{k}", "cylinder", [x, y - PITCH / 2, z], [2 * rx * f * 0.8, PITCH - TH + 0.004,
                                 2 * rz * f * 0.8], "#cfc6b4", rot=[0, yaw + k * 3, 0], rough=1.0))
    tops.append((cx + dx * (n - 1), n * PITCH, cz + dz * (n - 1)))

ANG, EL = math.radians(22), math.radians(40)
TGT = (0.0, 0.5, -1.3)
DIST = 16.0
CAMP = (TGT[0] + DIST * math.sin(ANG) * math.cos(EL), TGT[1] + DIST * math.sin(EL),
        TGT[2] + DIST * math.cos(ANG) * math.cos(EL))
CAM = (CAMP, TGT); FOV = 30

# flags on pins: label, hill index, colour, pin height
FLAGS = [("start", 0, PAPER, 0.75), ("grow", 1, PAPER, 0.8), ("peak", 2, K.CORAL, 0.95)]
yawc = math.degrees(ANG)
for i, (lab, hi, col, ph) in enumerate(FLAGS):
    x, y, z = tops[hi]
    gid = f"flag{i}"
    layers.append(K.group(gid, [x, y, z], rot=[0, round(yawc, 2), 0]))
    layers.append(K.mesh(f"pin{i}", "cylinder", [0, ph / 2, 0], [0.035, ph, 0.035], "#8a8a8a", parent=gid, rough=0.3,
                         metal=0.7))
    layers.append(K.mesh(f"pinhead{i}", "sphere", [0, ph, 0], [0.07, 0.07, 0.07], "#8a8a8a", parent=gid, rough=0.3,
                         metal=0.7))
    fw = 0.62 if len(lab) <= 4 else 0.72
    layers.append(K.mesh(f"flagcard{i}", "box", [fw / 2 + 0.02, ph - 0.17, 0], [fw, 0.3, 0.012], col, parent=gid,
                         rough=0.85, emissive=col, emissiveIntensity=0.3))
    layers.append(K.mesh(f"flagtxt{i}", "text3d", [fw / 2 + 0.02, ph - 0.2, 0.012], [0.17, 0.17, 1],
                         "#ffffff" if col == K.CORAL else INK, parent=gid, rough=0.7, text3d=lab, depth3d=0.004,
                         **({"emissive": "#ffffff", "emissiveIntensity": 0.6} if col == K.CORAL else {})))

layers += [
    K.mesh("board", "box", [0, -0.06, -2.5], [BW, 0.12, BD], "#ffffff", tex="tex/contour_grid.png", rough=0.92),
    K.mesh("table", "plane", [0, -0.13, -2], [60, 60, 1], "#f3eee4", rot=[-90, 0, 0], rough=0.95, cast=False),
]

# caption on the board margin, front edge
cap_pt = K.project((0.2, 0, 4.9), CAM[0], CAM[1], FOV)
print("caption at", round(cap_pt[0] / K.W, 3), round(cap_pt[1] / K.H, 3))
layers.insert(0, {"id": "caption", "type": "text", "props": {
    "text": "Growth, layer by layer", "font": "Inter", "weight": "800", "size": 52, "color": INK, "bg": BASE,
    "bgOpacity": 0, "bgPad": 0, "bgRadius": 0, "x": 0.5, "y": 0.8, "maxWidth": 0.84,
    "align": "center", "lineHeight": 1.0, "reveal": "none", "exit": "none", "shadow": 0, "glow": 0}})

layers += [K.key_light((-9.5, 3.6, 1.0), (0, 0, -1), 4.4, "#ffe5c2"),
           K.fill_light(0.38, "#f4f6f8", "#e6dccb")]
layers.append(K.camera(CAM[0], CAM[1], FOV))
scene = {"name": "Contour proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": "#f3eee4"},
         "world": {"env": "studio", "envIntensity": 0.2, "exposure": 1.0, "floor": False, "shadowSoftness": 0.5,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.06, "saturation": 1.14, "temperature": 0.02, "vignette": 0.05, "grain": 0.015,
                   "bloom": 0, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
