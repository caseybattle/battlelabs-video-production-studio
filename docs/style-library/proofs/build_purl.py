"""Proof still for style 27 Purl (docs/style-library/LIBRARY.md): a chunky knitted landscape (sky, hills, a
tea-cosy cottage, trees, a cloud and sun) with the key word WARM knitted in coral yarn. A yarn ball with two
wooden needles sits in the foreground and its loose strand climbs up to the word, the frame where the word has
just been "knitted in" from the strand.

Preview caveat (from the library): wool fuzz and a knit normal need Unreal. Here every soft surface carries a
generated, seamless near-white stockinette V tile (tinted by the mesh colour) at roughness 1.0 on rounded forms.
The caption sits on a woven oatmeal label in ink, as the spec asks, so the coral word is this proof's one accent.
Run: python build_purl.py
"""
import os, math
import numpy as np
from PIL import Image
import _proofkit as K

SLUG = "purl"
OAT, ROSE, MOSS, SKY, INK = "#ece2cf", "#e8b9ad", "#a9bf95", "#bcd3e4", "#1d1b18"
SKYWALL = "#aecdea"   # sky family, a touch richer: the knit tile and shading pull it toward grey
os.makedirs(K.TEX, exist_ok=True)
KNIT = os.path.join(K.TEX, "purl_knit.png")
REPS = (1, 2, 12, 14, 24, 28)


def bake():
    # stockinette: columns of V stitches; each leg is a soft tilted lozenge. Cell 32 x 36, tile 256 x 288.
    cw, ch, cols, rows = 32, 36, 8, 8
    Wt, Ht = cw * cols, ch * rows
    yy, xx = np.mgrid[0:Ht, 0:Wt].astype(np.float32)
    lx = (xx % cw) / cw - 0.5          # -0.5..0.5 across the column
    ly = (yy % ch) / ch                # 0..1 down the row
    val = np.zeros_like(lx)
    for side in (-1, 1):
        # leg centre line runs from the top outer corner to the bottom middle
        cx = side * (0.25 - 0.22 * (ly - 0.5))
        d = (lx - cx) / 0.2
        e = (ly - 0.5) / 0.62
        r = np.sqrt(d * d + e * e)
        leg = np.clip(1 - r, 0, 1) ** 0.6
        val = np.maximum(val, leg)
    img = (192 + 63 * val).clip(0, 255).astype(np.uint8)
    for rep in REPS:   # one file per repeat value: the preview caches textures by path, so repeats would collide
        Image.fromarray(img).convert("RGB").save(KNIT.replace(".png", f"_{rep}.png"))


bake()
def kn(rep):
    return dict(tex=f"tex/purl_knit_{rep}.png", textureRepeat=rep, rough=1.0, clearcoat=0.0)

layers = []
cap = K.chip("Made slowly, by hand", 0.115, size=52)
cap["props"].update({"bg": OAT, "color": INK})
layers.append(cap)

layers += [
    # knitted sky wall and a back field
    K.mesh("sky", "plane", [0, 4, -2.7], [16, 18, 1], SKYWALL, **kn(28)),
    K.mesh("sun", "cylinder", [1.75, 5.55, -2.5], [0.8, 0.25, 0.8], OAT, rot=[90, 0, 0], **kn(2)),
    K.mesh("cloud1", "capsule", [-1.5, 5.15, -2.35], [0.45, 1.3, 0.35], OAT, rot=[0, 0, 90], **kn(2)),
    K.mesh("cloud2", "capsule", [-0.9, 5.45, -2.4], [0.38, 0.85, 0.3], OAT, rot=[0, 0, 90], **kn(2)),
    # hills
    K.mesh("hill_back", "sphere", [2.6, -0.2, -2.0], [4.0, 2.6, 1.6], "#98b086", **kn(12)),
    K.mesh("hill_rose", "sphere", [-3.0, -0.6, -1.6], [3.6, 2.4, 1.6], ROSE, **kn(12)),
    K.mesh("hill_front", "sphere", [2.0, -1.2, 1.2], [2.8, 1.3, 1.3], "#b5c9a1", **kn(14)),
    K.mesh("field", "box", [0, -1.6, 0], [16, 1.2, 10], OAT, **kn(24)),
    # tea-cosy cottage on the back hill
    K.mesh("house", "roundedBox", [1.75, 1.75, -1.3], [1.3, 1.1, 1.0], ROSE, **kn(2)),
    K.mesh("roof", "sphere", [1.75, 2.3, -1.3], [0.85, 0.75, 0.62], SKY, **kn(2)),
    K.mesh("door", "capsule", [1.6, 1.45, -0.78], [0.22, 0.32, 0.08], OAT, **kn(1)),
    K.mesh("win", "sphere", [2.05, 1.85, -0.79], [0.18, 0.18, 0.05], "#f6e7b8", rough=1.0),
    # knitted trees
    K.mesh("tree1", "sphere", [-2.0, 1.45, -1.2], [0.7, 0.95, 0.7], MOSS, **kn(2)),
    K.mesh("trunk1", "cylinder", [-2.0, 0.6, -1.2], [0.14, 0.7, 0.14], "#c9a27a", **kn(1)),
    K.mesh("tree2", "sphere", [-1.1, 1.1, -0.6], [0.5, 0.7, 0.5], "#8fae7c", **kn(2)),
    K.mesh("trunk2", "cylinder", [-1.1, 0.45, -0.6], [0.12, 0.5, 0.12], "#c9a27a", **kn(1)),
]
# the key word, knitted in coral (rounded, chunky)
word, size = "WARM", 1.1
for i, chh in enumerate(word):
    x = -1.45 + i * 0.97
    layers.append(K.mesh(f"w{i}", "text3d", [x, 3.55, -0.4], [size, size, 1], K.CORAL, rot=[0, 0, [-3, 2, -2, 3][i]],
                         text3d=chh, depth3d=0.45, cast=False, **kn(1)))
# yarn ball + needles in the foreground
BALL = (-0.9, -0.35, 3.4)
layers += [
    K.mesh("ball", "sphere", BALL, [0.95, 0.95, 0.95], SKY, **kn(2)),
    K.mesh("needle1", "cylinder", [-0.5, 0.35, 3.3], [0.05, 2.6, 0.05], "#c99a64", rot=[0, 0, -28], rough=0.6),
    K.mesh("knob1", "sphere", [0.1, 1.5, 3.3], [0.13, 0.13, 0.13], "#c99a64", rough=0.6),
    K.mesh("needle2", "cylinder", [-1.4, 0.4, 3.2], [0.05, 2.6, 0.05], "#c99a64", rot=[0, 0, 22], rough=0.6),
    K.mesh("knob2", "sphere", [-1.88, 1.6, 3.2], [0.13, 0.13, 0.13], "#c99a64", rough=0.6),
]
# loose strand: from the ball up and over the hill to the bottom of the W
pts = [(BALL[0] + 0.25, BALL[1] + 0.9, BALL[2] + 0.05), (-0.1, -0.2, 2.6), (0.4, -0.95, 1.9), (0.7, -0.2, 0.9), (0.2, 1.2, 0.2),
       (-1.2, 2.0, -0.1), (-1.45, 3.22, -0.4)]

def catmull(p, n=10):
    out = []
    P = [p[0]] + p + [p[-1]]
    for i in range(1, len(P) - 2):
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * ((2 * P[i][j]) + (-P[i - 1][j] + P[i + 1][j]) * t +
                                    (2 * P[i - 1][j] - 5 * P[i][j] + 4 * P[i + 1][j] - P[i + 2][j]) * t * t +
                                    (-P[i - 1][j] + 3 * P[i][j] - 3 * P[i + 1][j] + P[i + 2][j]) * t ** 3)
                          for j in range(3)))
    out.append(p[-1])
    return out

curve = catmull(pts)
for i in range(len(curve) - 1):
    a, b = curve[i], curve[i + 1]
    mid = [(a[j] + b[j]) / 2 for j in range(3)]
    d = [b[j] - a[j] for j in range(3)]
    L = math.sqrt(sum(v * v for v in d))
    # orient a y-axis capsule along d: rotate about z then x (Three XYZ order: R = Rx Ry Rz)
    u = [v / L for v in d]
    rx = math.degrees(math.atan2(u[2], u[1]))
    rz = math.degrees(math.atan2(-u[0], math.hypot(u[1], u[2])))
    layers.append(K.mesh(f"s{i}", "capsule", mid, [0.05, L + 0.05, 0.05], "#9dbcd6", rot=[rx, 0, rz], rough=1.0))

TGT = (0, 2.3, 0)
layers += [K.key_light((-5.0, 6.0, 10.0), TGT, 3.0, "#ffe6c8"), K.fill_light(0.85, "#fbf4ea", "#e6dccb")]
CAM = ((0, 4.3, 15.5), TGT); FOV = 34
layers.append(K.camera(CAM[0], CAM[1], FOV))
scene = {"name": "Purl proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": SKY},
         "world": {"env": "studio", "envIntensity": 0.2, "exposure": 1.05, "floor": False, "shadowSoftness": 0.9,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.05, "saturation": 1.15, "temperature": 0.02, "vignette": 0.05, "grain": 0.015,
                   "bloom": 0, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
