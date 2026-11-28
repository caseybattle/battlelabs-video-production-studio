"""Proof still for style 37 Tracing Paper (docs/style-library/LIBRARY.md): a small house drawn up sheet by sheet on a
drafting board. Graphite base lines on the board, a blue-pencil vellum sheet with the roof and guides, a graphite
sheet with windows and door, and the last sheet in colour with the coral door as the key shape. Drafting tape on
the corners, the caption on a tape strip, a pencil and set square at the edge. Telling frame: the final sheet is
taped down. Line art is generated with PIL (Segoe Print for the hand labels). Run: python build_tracing-paper.py"""
import math, os, random
from PIL import Image, ImageDraw, ImageFont
import _proofkit as K

SLUG = "tracing-paper"
BOARD, VELLUM, GRAPH, BLUE, INK, TAPE = "#e9dcc2", "#f6f4ef", (58, 58, 58), (95, 134, 184), "#1d1b18", "#efe2bd"
os.makedirs(K.TEX, exist_ok=True)
DW, DH, PPU = 4.2, 5.6, 200          # drawing frame in units and pixels per unit
FONT = "C:/Windows/Fonts/segoepr.ttf"


def P(x, y):
    return (DW / 2 + x) * PPU, (DH / 2 - y) * PPU


def canvas():
    return Image.new("RGBA", (int(DW * PPU), int(DH * PPU)), (0, 0, 0, 0))


def sketch(d, a, b, col, w=4, n=2, jit=0.025, over=0.0):
    (x1, y1), (x2, y2) = a, b
    L = math.hypot(x2 - x1, y2 - y1) or 1
    ux, uy = (x2 - x1) / L, (y2 - y1) / L
    for _ in range(n):
        j = lambda: random.uniform(-jit, jit)
        p = P(x1 - ux * over + j(), y1 - uy * over + j()); q = P(x2 + ux * over + j(), y2 + uy * over + j())
        d.line([p, q], fill=col + (235,), width=w)


def label(d, txt, x, y, col, size=64):
    d.text(P(x, y), txt, font=ImageFont.truetype(FONT, size), fill=col + (255,), anchor="mm")


def bake():
    random.seed(37)
    # layer 0 on the board: ground, walls, construction lines
    im = canvas(); d = ImageDraw.Draw(im)
    sketch(d, (-2.0, -1.6), (2.0, -1.6), GRAPH, 5)
    for a, b in [((-1.3, -1.6), (-1.3, 0.3)), ((1.3, -1.6), (1.3, 0.3)), ((-1.3, 0.3), (1.3, 0.3))]:
        sketch(d, a, b, GRAPH, 5, over=0.18)
    for yy in (-0.55, 0.0):
        sketch(d, (-1.9, yy), (1.9, yy), GRAPH, 2, n=1)
    im.save(os.path.join(K.TEX, "tracing-paper_l0.png"))
    # sheet 1, blue pencil: roof, centre line, guides, label
    im = canvas(); d = ImageDraw.Draw(im)
    sketch(d, (-1.55, 0.3), (0, 1.55), BLUE, 5, over=0.15); sketch(d, (1.55, 0.3), (0, 1.55), BLUE, 5, over=0.15)
    sketch(d, (0, -1.9), (0, 2.1), BLUE, 2, n=1)
    sketch(d, (0.75, 0.9), (0.75, 1.55), BLUE, 4); sketch(d, (1.05, 0.6), (1.05, 1.55), BLUE, 4)
    sketch(d, (0.75, 1.55), (1.05, 1.55), BLUE, 4)
    label(d, "plan", -1.35, 1.55, BLUE)
    im.save(os.path.join(K.TEX, "tracing-paper_l1.png"))
    # sheet 2, graphite detail: windows, door, label with arrow
    im = canvas(); d = ImageDraw.Draw(im)
    for x0 in (-0.95, 0.4):
        for a, b in [((x0, -0.6), (x0 + 0.55, -0.6)), ((x0 + 0.55, -0.6), (x0 + 0.55, -0.05)),
                     ((x0 + 0.55, -0.05), (x0, -0.05)), ((x0, -0.05), (x0, -0.6)),
                     ((x0 + 0.275, -0.6), (x0 + 0.275, -0.05)), ((x0, -0.325), (x0 + 0.55, -0.325))]:
            sketch(d, a, b, GRAPH, 4)
    for a, b in [((-0.27, -1.6), (-0.27, -0.75)), ((0.27, -1.6), (0.27, -0.75)), ((-0.27, -0.75), (0.27, -0.75))]:
        sketch(d, a, b, GRAPH, 4)
    sketch(d, (-0.12, 0.95), (-0.12, 1.25), GRAPH, 3, n=1)
    label(d, "detail", 1.25, -2.2, GRAPH)
    sketch(d, (0.75, -2.0), (0.38, -1.4), GRAPH, 3, n=1)
    sketch(d, (0.38, -1.4), (0.52, -1.48), GRAPH, 3, n=1); sketch(d, (0.38, -1.4), (0.39, -1.56), GRAPH, 3, n=1)
    im.save(os.path.join(K.TEX, "tracing-paper_l2.png"))
    # sheet 3, colour: soft marker fills, coral door is the key shape
    im = canvas(); d = ImageDraw.Draw(im)
    fill = lambda pts, rgb, a=215: d.polygon([P(*p) for p in pts], fill=rgb + (a,))
    fill([(-1.5, 0.32), (0, 1.52), (1.5, 0.32)], (76, 154, 150))
    fill([(0.77, 0.93), (1.03, 0.93), (1.03, 1.53), (0.77, 1.53)], (76, 154, 150))
    fill([(-1.27, -1.58), (1.27, -1.58), (1.27, 0.28), (-1.27, 0.28)], (242, 201, 76), 190)
    for x0 in (-0.95, 0.4):
        fill([(x0 + 0.03, -0.58), (x0 + 0.52, -0.58), (x0 + 0.52, -0.08), (x0 + 0.03, -0.08)], (168, 205, 232), 235)
    fill([(-0.25, -1.58), (0.25, -1.58), (0.25, -0.77), (-0.25, -0.77)], (231, 76, 60), 255)
    d.ellipse([P(-1.55, 2.45), P(-0.95, 1.85)], fill=(242, 201, 76, 230))
    for i in range(14):
        x = -2.0 + i * 0.3
        d.line([P(x, -1.62), P(x + 0.12, -1.85)], fill=(108, 191, 132, 230), width=7)
    d.line([P(-2.0, -1.66), P(2.0, -1.66)], fill=(108, 191, 132, 230), width=10)
    label(d, "final", -1.25, -2.3, (231, 76, 60), 60)
    im.save(os.path.join(K.TEX, "tracing-paper_l3.png"))
    # set square: translucent triangle with a cut-out
    sq = Image.new("RGBA", (600, 600), (0, 0, 0, 0)); d = ImageDraw.Draw(sq)
    d.polygon([(10, 10), (590, 590), (10, 590)], fill=(170, 205, 230, 120), outline=(120, 160, 195, 220))
    d.polygon([(120, 260), (340, 480), (120, 480)], fill=(0, 0, 0, 0), outline=(120, 160, 195, 220))
    for i in range(0, 560, 28):
        d.line([(10, 590 - i), (28 if i % 140 else 48, 590 - i)], fill=(60, 90, 120, 230), width=2)
    sq.save(os.path.join(K.TEX, "tracing-paper_square.png"))


bake()

DC = (0.0, 0.35)      # drawing centre on the board
layers = []
# sheets: z, rotation, size, line texture
SHEETS = [(0.02, -2.5, (4.6, 6.1), "l1"), (0.04, 1.8, (4.5, 6.0), "l2"), (0.06, -0.8, (4.55, 6.05), "l3")]
for i, (z, rz, (sw, sh), tex) in enumerate(SHEETS):
    layers.append(K.mesh(f"vellum{i}", "box", [DC[0] + 0.05 * (i - 1), DC[1], z], [sw, sh, 0.003], VELLUM,
                         rot=[0, 0, rz], rough=0.9, opacity=0.27, cast=False))
    layers.append(K.art(f"lines{i}", [DC[0], DC[1], z + 0.003], [DW, DH, 1], f"tex/tracing-paper_{tex}.png",
                        opacity=0.995))
layers.append(K.art("lines_base", [DC[0], DC[1], 0.003], [DW, DH, 1], "tex/tracing-paper_l0.png", opacity=0.995))

# drafting tape on the top sheet's corners (and one strip carrying the caption)
TOPRZ = math.radians(SHEETS[-1][1]); sw, sh = SHEETS[-1][2]
for j, (sx, sy) in enumerate([(-1, 1), (1, 1), (-1, -1), (1, -1)]):
    cx, cy = sx * sw / 2, sy * sh / 2
    x = DC[0] + cx * math.cos(TOPRZ) - cy * math.sin(TOPRZ); y = DC[1] + cx * math.sin(TOPRZ) + cy * math.cos(TOPRZ)
    layers.append(K.mesh(f"tape{j}", "box", [x, y, 0.075], [0.62, 0.24, 0.01], TAPE,
                         rot=[0, 0, -45 * sx * sy + SHEETS[-1][1]], rough=0.8, opacity=0.9))
CAPY = -3.05
layers.append(K.mesh("tape_cap", "box", [0.1, CAPY, 0.08], [3.2, 0.5, 0.01], TAPE, rot=[0, 0, 1.2], rough=0.8))

# pencil and set square at the edge
PG = "pencil"
layers.append(K.group(PG, [1.55, -4.05, 0.12], rot=[0, 0, 28]))
layers += [
    K.mesh("pencil_body", "cylinder", [0, 0, 0], [0.13, 2.6, 0.13], "#5f86b8", parent=PG, rot=[0, 0, 90], rough=0.4,
           clearcoat=0.5),
    K.mesh("pencil_grip", "cylinder", [0.75, 0, 0], [0.145, 0.7, 0.145], "#3a3a3a", parent=PG, rot=[0, 0, 90],
           rough=0.7),
    K.mesh("pencil_cone", "cone", [-1.42, 0, 0], [0.13, 0.24, 0.13], "#c9ccd2", parent=PG, rot=[0, 0, 90], rough=0.3,
           metal=0.8),
    K.mesh("pencil_lead", "cylinder", [-1.6, 0, 0], [0.02, 0.14, 0.02], "#3a3a3a", parent=PG, rot=[0, 0, 90],
           rough=0.5),
]
layers.append(K.mesh("setsquare", "plane", [1.75, 3.6, 0.1], [2.3, 2.3, 1], "#ffffff",
                     tex="tex/tracing-paper_square.png", rot=[0, 0, 200], rough=0.2, cast=False, opacity=0.995,
                     clearcoat=0.6))

layers.append(K.mesh("board", "box", [0, 0, -0.06], [9, 12, 0.12], BOARD, rough=0.85))

CAM = ((0, -2.6, 15.6), (0, -0.1, 0)); FOV = 34
cap = K.project((0.1, CAPY, 0.09), CAM[0], CAM[1], FOV)
print("caption at", round(cap[0] / K.W, 3), round(cap[1] / K.H, 3))
layers.insert(0, {"id": "caption", "type": "text", "props": {
    "text": "Sketch to final", "font": "Inter", "weight": "800", "size": 50, "color": INK, "bg": TAPE,
    "bgOpacity": 0, "bgPad": 0, "bgRadius": 0, "x": round(cap[0] / K.W, 4), "y": round(cap[1] / K.H, 4),
    "maxWidth": 0.84, "align": "center", "lineHeight": 1.0, "reveal": "none", "exit": "none", "shadow": 0, "glow": 0}})

layers += [K.key_light((-5.0, 6.0, 9.0), (0, 0, 0), 4.1, "#f2f5ff"), K.fill_light(0.45, "#f3f6fb", "#efd9bb")]
layers.append(K.camera(CAM[0], CAM[1], FOV))
scene = {"name": "Tracing Paper proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": BOARD},
         "world": {"env": "studio", "envIntensity": 0.22, "exposure": 1.0, "floor": False, "shadowSoftness": 0.7,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.05, "saturation": 1.08, "temperature": 0.0, "vignette": 0.05, "grain": 0.015,
                   "bloom": 0, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
