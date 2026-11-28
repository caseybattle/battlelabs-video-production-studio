"""Proof still for style 34 Lump Sugar (docs/style-library/LIBRARY.md): "1%" built from stacked sugar cubes on a
pale marble cafe table, window light from behind and to the left. The telling frame: the last cube (coral) is
dropping into its slot. A cup and saucer sit at the frame edge, a tent card carries the second line.
Marble, sugar speckle and the soft window backdrop are generated with PIL. Run: python build_lump-sugar.py"""
import math, os, random
from PIL import Image, ImageDraw, ImageFilter
import _proofkit as K

SLUG = "lump-sugar"
SUGAR, MARBLE, VEIN, GLAZE, INK, CARD = "#fbfaf6", "#eeeae3", "#c9c4bb", "#dce7ee", "#1d1b18", "#fbf8f1"
os.makedirs(K.TEX, exist_ok=True)


def bake():
    random.seed(34)
    # marble: near white with soft grey veins (multiplied by a white material, so it shows at full strength)
    m = Image.new("RGB", (1024, 1024), (238, 234, 227))
    d = ImageDraw.Draw(m)
    for _ in range(7):
        x, y = random.uniform(0, 1024), random.uniform(0, 1024)
        a = random.uniform(0, math.pi)
        pts = []
        for _ in range(140):
            a += random.uniform(-0.25, 0.25); x += math.cos(a) * 9; y += math.sin(a) * 9
            pts.append((x % 1024, y % 1024))
        for p, q in zip(pts, pts[1:]):
            if abs(p[0] - q[0]) < 50 and abs(p[1] - q[1]) < 50:
                d.line([p, q], fill=(201, 196, 187), width=random.choice([2, 3, 4]))
    m = m.filter(ImageFilter.GaussianBlur(2.2))
    n = Image.effect_noise((1024, 1024), 10).filter(ImageFilter.GaussianBlur(1.5))
    m = Image.blend(m, Image.merge("RGB", [n.point(lambda v: 230 + v // 25)] * 3), 0.12)
    m.save(os.path.join(K.TEX, "lump-sugar_marble.png"))
    # sugar speckle: granular white
    s = Image.effect_noise((256, 256), 60).point(lambda v: 236 + v * 19 // 255)
    Image.merge("RGB", [s, s, s.point(lambda v: v - 3)]).save(os.path.join(K.TEX, "lump-sugar_speckle.png"))
    # window backdrop: bright panes with soft mullions, out of focus
    w = Image.new("RGB", (768, 1024), (128, 184, 226))
    d = ImageDraw.Draw(w)
    for x in (250, 520):
        d.rectangle([x - 22, 0, x + 22, 1024], fill=(250, 250, 248))
    d.rectangle([0, 560, 768, 600], fill=(250, 250, 248))
    d.rectangle([0, 0, 768, 40], fill=(232, 234, 236))
    w.filter(ImageFilter.GaussianBlur(9)).save(os.path.join(K.TEX, "lump-sugar_window.png"))


bake()

GLYPHS = {"1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
          "+": [".....", ".....", "..#..", "..#..", "#####", "..#..", "..#.."]}
C = 0.34          # cube edge
G = C * 1.03      # pitch
TEXT = "+1"
cols = len(TEXT) * 6 - 1
x0 = -(cols - 1) * G / 2
DROP = ("1", 0, 2)  # glyph, row, col of the coral cube that is still falling

random.seed(7)
layers = []
SUG = dict(tex="tex/lump-sugar_speckle.png", rough=0.7, transmission=0.0, emissive=SUGAR, emissiveIntensity=0.06)
for gi, ch in enumerate(TEXT):
    for r, row in enumerate(GLYPHS[ch]):
        for c, v in enumerate(row):
            if v != "#":
                continue
            x = x0 + (gi * 6 + c) * G
            y = (6 - r) * G + C / 2
            if (ch, r, c) == DROP:
                layers.append(K.mesh("cube_coral", "roundedBox", [x + 0.02, y + C * 1.05, 0.03], [C, C, C], K.CORAL,
                                     rot=[9, 14, -11], rough=0.6))
                continue
            jit = [random.uniform(-2, 2) for _ in range(3)]
            layers.append(K.mesh(f"cube_{gi}_{r}_{c}", "roundedBox",
                                 [x + random.uniform(-0.01, 0.01), y, random.uniform(-0.015, 0.015)], [C, C, C], SUGAR,
                                 rot=jit, **SUG))

# loose cubes and granules on the table
layers.append(K.mesh("loose1", "roundedBox", [-1.25, C / 2, 1.3], [C, C, C], SUGAR, rot=[0, 28, 0], **SUG))
layers.append(K.mesh("loose2", "roundedBox", [0.55, C / 2, 1.9], [C, C, C], SUGAR, rot=[0, -17, 0], **SUG))
for i in range(26):
    gx, gz = random.uniform(-1.6, 1.2), random.uniform(0.4, 3.2)
    gs = random.uniform(0.03, 0.06)
    layers.append(K.mesh(f"gran{i}", "box", [gx, gs / 2, gz], [gs, gs, gs], SUGAR,
                         rot=[0, random.uniform(0, 90), 0], rough=0.6, cast=False))

# cup and saucer at the right edge
CX, CZ = 1.7, 4.3
layers += [
    K.mesh("saucer", "cylinder", [CX, 0.04, CZ], [1.05, 0.08, 1.05], GLAZE, rough=0.25, clearcoat=0.8),
    K.mesh("cup", "cylinder", [CX, 0.5, CZ], [0.62, 0.84, 0.62], GLAZE, rough=0.22, clearcoat=0.9),
    K.mesh("coffee", "cylinder", [CX, 0.9, CZ], [0.55, 0.02, 0.55], "#7a4e33", rough=0.2, clearcoat=1.0),
    K.mesh("handle", "torus", [CX - 0.4, 0.5, CZ], [0.17, 0.17, 0.17], GLAZE, rot=[0, 0, 0], rough=0.22,
           clearcoat=0.9),
]

# tent card, front left, facing the camera
TX, TZ = 0.05, 4.3
layers += [
    K.mesh("card_front", "box", [TX, 0.285, TZ + 0.095], [1.5, 0.6, 0.012], CARD, rot=[-18, 4, 0], rough=0.85,
           emissive=CARD, emissiveIntensity=0.1),
    K.mesh("card_back", "box", [TX, 0.285, TZ - 0.095], [1.5, 0.6, 0.012], CARD, rot=[18, 4, 0], rough=0.85),
]

# table and window backdrop
layers += [
    K.mesh("table", "box", [0, -0.1, -2], [26, 0.2, 30], "#8fb9a3", rough=0.55, clearcoat=0.35),
    K.mesh("window", "plane", [0, 4, -14], [34, 22, 1], "#ffffff", tex="tex/lump-sugar_window.png", rough=1.0,
           cast=False, recv=False, emissive="#9fcbec", emissiveIntensity=0.35),
]

ANG = math.radians(8)
TGT = (0.0, 0.9, 1.5)
DIST = 10.8
CAM = ((TGT[0] + DIST * math.sin(ANG), 5.2, TGT[2] + DIST * math.cos(ANG)), TGT); FOV = 34
cy = K.project((TX, 0.3, TZ + 0.1), CAM[0], CAM[1], FOV)
cap = {"id": "caption", "type": "text", "props": {
    "text": "one small change", "font": "Inter", "weight": "800", "size": 44, "color": INK, "bg": CARD,
    "bgOpacity": 0, "bgPad": 0, "bgRadius": 0, "x": round(cy[0] / K.W, 4), "y": round(cy[1] / K.H, 4),
    "maxWidth": 0.5, "align": "center", "lineHeight": 1.0, "reveal": "none", "exit": "none", "shadow": 0, "glow": 0}}
print("caption at", round(cy[0] / K.W, 3), round(cy[1] / K.H, 3))
layers.insert(0, cap)

layers += [
    K.key_light((-8.0, 5.5, -4.0), (0, 0.8, 0), 5.0, "#fff1de"),
    {"id": "front", "type": "light", "props": {"kind": "directional", "intensity": 0.7, "color": "#f3f6fa",
                                               "position": [4, 5, 12], "target": [0, 1, 0], "castShadow": False}},
    K.fill_light(0.22, "#f4f7fa", "#cfe2d7"),
    {"id": "rim", "type": "light", "props": {"kind": "directional", "intensity": 1.4, "color": "#ffd9a8", "position": [7, 3, -8], "target": [0, 1, 0], "castShadow": False}},
]
layers.append(K.camera(CAM[0], CAM[1], FOV))
scene = {"name": "Lump Sugar proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": "#f3f4f4"},
         "world": {"env": "studio", "envIntensity": 0.22, "exposure": 1.0, "floor": False, "shadowSoftness": 0.6,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.06, "saturation": 1.06, "temperature": 0.0, "vignette": 0.05, "grain": 0.015,
                   "bloom": 0.05, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
