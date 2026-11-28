"""Proof still for style 32 Layout (docs/style-library/LIBRARY.md): the closing high three-quarter view of a model
railway baseboard. An oval of track on ballast, three stations whose boards read START, BUILD and SHIP, simple low
trees, a painted sky backscene and a timber fascia carrying the caption. The coral locomotive pulls two coaches
into BUILD. Grass, backscene and timber are generated with PIL. Run: python build_layout.py"""
import math, os, random
from PIL import Image, ImageDraw, ImageFilter
import _proofkit as K

SLUG = "layout"
GRASS, BALLAST, SKY, TIMBER, INK = "#a9c48f", "#c9c0b0", "#dceaf2", "#e2c9a2", "#1d1b18"
os.makedirs(K.TEX, exist_ok=True)
BW, BD = 9.0, 13.0           # baseboard width (x) and depth (z)


def bake():
    random.seed(32)
    g = Image.new("RGB", (512, 512), (169, 196, 143)); px = g.load()
    for _ in range(30000):
        x, y = random.randrange(512), random.randrange(512)
        d = random.choice([-22, -14, -8, 8, 14])
        r, gg, b = px[x, y]
        px[x, y] = (max(0, min(255, r + d)), max(0, min(255, gg + d)), max(0, min(255, b + d // 2)))
    g.filter(ImageFilter.GaussianBlur(0.8)).save(os.path.join(K.TEX, "layout_grass.png"))
    # painted backscene: sky, soft clouds, two bands of hills
    w, h = 1800, 600
    s = Image.new("RGB", (w, h), (220, 234, 242)); d = ImageDraw.Draw(s)
    for i in range(h):
        t = i / h
        d.line([(0, i), (w, i)], fill=(int(176 + 40 * t), int(212 + 20 * t), int(238 + 6 * t)))
    for cx, cy, r in [(260, 120, 70), (360, 110, 90), (460, 130, 60), (1150, 90, 80), (1260, 100, 60), (1500, 160, 50)]:
        d.ellipse([cx - r * 1.6, cy - r * 0.6, cx + r * 1.6, cy + r * 0.6], fill=(250, 252, 253))
    pts = [(0, h)] + [(x, 360 - 60 * math.sin(x / 260) - 30 * math.sin(x / 90)) for x in range(0, w + 1, 20)] + [(w, h)]
    d.polygon(pts, fill=(170, 199, 190))
    pts = [(0, h)] + [(x, 450 - 45 * math.sin(x / 200 + 1.3) - 20 * math.sin(x / 70)) for x in range(0, w + 1, 20)] + [(w, h)]
    d.polygon(pts, fill=(150, 186, 140))
    s.filter(ImageFilter.GaussianBlur(2)).save(os.path.join(K.TEX, "layout_backscene.png"))
    t = Image.new("RGB", (1024, 128), (226, 201, 162)); d = ImageDraw.Draw(t)
    for i in range(40):
        y = random.uniform(0, 128); d.line([(0, y), (1024, y + random.uniform(-6, 6))], fill=(212, 186, 146), width=2)
    t.filter(ImageFilter.GaussianBlur(1.2)).save(os.path.join(K.TEX, "layout_timber.png"))


bake()
random.seed(9)
layers = []

# track: an oval of ballast, sleepers and two rails
CX, CZ, RX, RZ = 0.0, -0.6, 2.85, 4.6
N = 80


def pt(t):
    return CX + RX * math.cos(t), CZ + RZ * math.sin(t)


def yaw(t):
    dx, dz = -RX * math.sin(t), RZ * math.cos(t)
    return math.degrees(math.atan2(-dz, dx))


def normal(t):
    nx, nz = RZ * math.cos(t), RX * math.sin(t); n = math.hypot(nx, nz)
    return nx / n, nz / n


for i in range(N):
    t0, t1 = 2 * math.pi * i / N, 2 * math.pi * (i + 1) / N
    (x0, z0), (x1, z1) = pt(t0), pt(t1)
    L = math.hypot(x1 - x0, z1 - z0) + 0.02
    a = math.degrees(math.atan2(-(z1 - z0), x1 - x0))
    mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
    nx, nz = normal((t0 + t1) / 2)
    layers.append(K.mesh(f"bal{i}", "box", [mx, 0.03, mz], [L, 0.06, 0.62], BALLAST, rot=[0, a, 0], rough=1.0))
    for s, side in ((1, "a"), (-1, "b")):
        layers.append(K.mesh(f"rail{side}{i}", "box", [mx + s * 0.14 * nx, 0.115, mz + s * 0.14 * nz],
                             [L, 0.035, 0.03], "#8b8782", rot=[0, a, 0], rough=0.35, metal=0.6, cast=False))
    for k in range(2):
        tt = t0 + (t1 - t0) * (k + 0.5) / 2
        sx, sz = pt(tt)
        layers.append(K.mesh(f"slp{i}_{k}", "box", [sx, 0.075, sz], [0.07, 0.03, 0.44], "#7a6650",
                             rot=[0, yaw(tt), 0], rough=0.9, cast=False))

# stations: name, track parameter, side (1 outside, -1 inside)
STATIONS = [("START", math.radians(110), 1), ("BUILD", math.radians(-16), -1), ("SHIP", math.radians(225), 1)]
for i, (name, t, side) in enumerate(STATIONS):
    x, z = pt(t); nx, nz = normal(t)
    px, pz = x + side * 0.7 * nx, z + side * 0.7 * nz
    a = yaw(t)
    gid = f"stn{i}"
    layers.append(K.group(gid, [px, 0, pz], rot=[0, round(a, 2), 0]))
    layers += [
        K.mesh(f"plat{i}", "box", [0, 0.12, 0], [1.9, 0.24, 0.62], "#ece5d6", parent=gid, rough=0.85),
        K.mesh(f"edge{i}", "box", [0, 0.245, -0.28 * side], [1.9, 0.012, 0.06], "#f2d36b", parent=gid, rough=0.7,
               cast=False),
        K.mesh(f"shel{i}", "box", [0.45, 0.5, 0.12 * side], [0.8, 0.5, 0.3], "#f4efe4", parent=gid, rough=0.8),
        K.mesh(f"roof{i}", "box", [0.45, 0.78, 0.08 * side], [0.95, 0.06, 0.45], "#5d8fd6", parent=gid, rough=0.5),
    ]
    # name board on two posts, turned to face the camera
    bid = f"board{i}"
    layers.append(K.group(bid, [px - 0.1 * nx * side, 0.24, pz - 0.1 * nz * side], rot=[0, 20, 0]))
    layers += [
        K.mesh(f"postL{i}", "cylinder", [-0.5, 0.35, 0], [0.04, 0.7, 0.04], "#3a3a3a", parent=bid, rough=0.5),
        K.mesh(f"postR{i}", "cylinder", [0.5, 0.35, 0], [0.04, 0.7, 0.04], "#3a3a3a", parent=bid, rough=0.5),
        K.mesh(f"nb{i}", "box", [0, 0.82, 0], [1.25, 0.38, 0.05], "#fbf8f1", parent=bid, rough=0.6,
               emissive="#fbf8f1", emissiveIntensity=0.15),
        K.mesh(f"nbt{i}", "text3d", [0, 0.8, 0.03], [0.26, 0.26, 1], INK, parent=bid, rough=0.6, text3d=name,
               depth3d=0.01),
    ]

# train arriving at BUILD: loco (coral) and two coaches, each a group aligned to the track tangent
def vehicle(vid, t, parts):
    x, z = pt(t)
    layers.append(K.group(vid, [x, 0.13, z], rot=[0, round(yaw(t), 2), 0]))
    for p in parts:
        p["props"]["parent"] = vid
        layers.append(p)


TL = math.radians(1)
vehicle("loco", TL, [
    K.mesh("loco_frame", "box", [0, 0.08, 0], [0.95, 0.08, 0.34], "#2f2f2f", rough=0.6),
    K.mesh("loco_boiler", "cylinder", [0.12, 0.28, 0], [0.32, 0.62, 0.32], K.CORAL, rot=[0, 0, 90], rough=0.35,
           clearcoat=0.6),
    K.mesh("loco_cab", "box", [-0.3, 0.33, 0], [0.32, 0.42, 0.36], K.CORAL, rough=0.35, clearcoat=0.6),
    K.mesh("loco_roof", "box", [-0.3, 0.56, 0], [0.38, 0.04, 0.4], "#2f2f2f", rough=0.5),
    K.mesh("loco_chim", "cylinder", [0.33, 0.5, 0], [0.09, 0.16, 0.09], "#2f2f2f", rough=0.5),
    K.mesh("loco_dome", "sphere", [0.08, 0.45, 0], [0.13, 0.1, 0.13], "#d9b45a", rough=0.3, metal=0.6),
])
for j, col in enumerate(["#5d8fd6", "#f2c94c"]):
    vehicle(f"coach{j}", TL - math.radians(9.5) * (j + 1), [
        K.mesh(f"c{j}_frame", "box", [0, 0.08, 0], [0.9, 0.08, 0.32], "#2f2f2f", rough=0.6),
        K.mesh(f"c{j}_body", "box", [0, 0.3, 0], [0.88, 0.36, 0.34], col, rough=0.45, clearcoat=0.4),
        K.mesh(f"c{j}_roof", "box", [0, 0.5, 0], [0.92, 0.05, 0.38], "#f4efe4", rough=0.6),
        K.mesh(f"c{j}_win", "box", [0, 0.34, 0], [0.7, 0.1, 0.345], "#e9f1f6", rough=0.2),
    ])

# scenery: simple low trees and bushes, a pond and a small hill inside the oval
def tree(i, x, z, h):
    kind = random.random()
    layers.append(K.mesh(f"trunk{i}", "cylinder", [x, h * 0.18, z], [0.08, h * 0.36, 0.08], "#8a6a4a", rough=0.9))
    if kind < 0.5:
        layers.append(K.mesh(f"crown{i}", "cone", [x, h * 0.62, z], [h * 0.42, h * 0.8, h * 0.42],
                             random.choice(["#5f9a62", "#6fae6a", "#4f8a5a"]), rough=0.9))
    else:
        layers.append(K.mesh(f"crown{i}", "sphere", [x, h * 0.55, z], [h * 0.5, h * 0.5, h * 0.5],
                             random.choice(["#7fb56f", "#8cc07a", "#6aa866"]), rough=0.9))


spots = []
for i in range(60):
    x, z = random.uniform(-BW / 2 + 0.3, BW / 2 - 0.3), random.uniform(-BD / 2 + 0.4, BD / 2 - 0.8)
    e = ((x - CX) / RX) ** 2 + ((z - CZ) / RZ) ** 2
    if 0.62 < e < 1.55:          # keep clear of the track and stations
        continue
    if any(math.hypot(x - a, z - b) < 0.55 for a, b in spots):
        continue
    spots.append((x, z))
for i, (x, z) in enumerate(spots[:30]):
    tree(i, x, z, random.uniform(0.55, 0.95))
layers += [
    K.mesh("pond", "cylinder", [0.6, 0.012, 0.9], [1.6, 0.02, 1.1], "#8fc3df", rough=0.15, clearcoat=1.0, cast=False),
    K.mesh("hill", "sphere", [-0.6, -0.3, -2.4], [2.0, 1.2, 2.4], "#9cbd84", rough=0.95),
]

# baseboard, fascia, backscene
layers += [
    K.mesh("board", "box", [0, -0.05, 0], [BW, 0.1, BD], "#ffffff", tex="tex/layout_grass.png", textureRepeat=4,
           rough=0.95),
    K.mesh("fascia", "box", [0, -1.5, BD / 2 + 0.03], [BW + 0.1, 3.0, 0.06], "#ffffff", tex="tex/layout_timber.png",
           rough=0.6, clearcoat=0.2),
    K.mesh("backscene", "plane", [0, 2.2, -BD / 2], [BW + 6, 5.0, 1], "#ffffff", tex="tex/layout_backscene.png",
           rough=1.0, cast=False, emissive="#ffffff", emissiveIntensity=0.15),
    K.mesh("floor", "plane", [0, -3.05, 0], [60, 60, 1], "#efe9df", rot=[-90, 0, 0], rough=1.0, cast=False),
]

CAM = ((3.0, 10.5, 16.0), (0.2, 0.0, 1.5)); FOV = 40
fp = K.project((0, -0.5, BD / 2 + 0.06), CAM[0], CAM[1], FOV)
print("fascia at", round(fp[0] / K.W, 3), round(fp[1] / K.H, 3))
layers.insert(0, {"id": "caption", "type": "text", "props": {
    "text": "Every stop, one chapter", "font": "Inter", "weight": "800", "size": 44, "color": INK, "bg": TIMBER,
    "bgOpacity": 0, "bgPad": 0, "bgRadius": 0, "x": 0.5, "y": 0.83, "maxWidth": 0.84,
    "align": "center", "lineHeight": 1.0, "reveal": "none", "exit": "none", "shadow": 0, "glow": 0}})

layers += [K.key_light((-6.0, 11.0, 4.0), (0, 0, -0.5), 4.4, "#fff6ea"), K.fill_light(0.36, "#f2f7fb", "#dccfb5")]
layers.append(K.camera(CAM[0], CAM[1], FOV))
scene = {"name": "Layout proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": "#efe9df"},
         "world": {"env": "studio", "envIntensity": 0.22, "exposure": 1.0, "floor": False, "shadowSoftness": 0.6,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.05, "saturation": 1.18, "temperature": 0.02, "vignette": 0.05, "grain": 0.015,
                   "bloom": 0, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
