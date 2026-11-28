"""Proof still for style 15 Broadsheet (docs/style-library/LIBRARY.md): an AI news page printed on newsprint, lying
folded on a pale table, with the coral pencil circle around the line that matters.

Picture: still_ai-news_t007_24s.png (server rack, no marks) printed into the page. Headline "Old encryption" is the
on-screen line from that still. No facts are invented: the body columns are labelled placeholder copy until a real,
sourced story is set. Fonts: Georgia stands in for Playfair Display and Merriweather (PIL cannot read the app's
woff2 fonts). The page is baked into tex/broadsheet_top.png and tex/broadsheet_bottom.png (split at the fold).

Run: python build_broadsheet.py
"""
import math, os, textwrap
from PIL import Image, ImageDraw, ImageFont, ImageChops
import _proofkit as K

SLUG = "broadsheet"
SRC = os.path.join(K.MASTERS, "still_ai-news_t007_24s.png")
NEWS, INKC, TABLE = "#ebe5d8", "#23211f", "#e3d3b8"
PX = 800                                                  # texture pixels per world unit (10 cm)
PW, PH = 3.0, 4.2                                         # page 30 x 42 cm
TW, TH = int(PW * PX), int(PH * PX)
FOLD = TH // 2
F = "C:/Windows/Fonts/"
PIC = (110, 760, 1610, 1604)                              # picture box in page pixels, above the fold
KEY_LINE_Y = None


def font(name, size):
    return ImageFont.truetype(F + name, size)


def bake():
    global KEY_LINE_Y
    page = Image.new("RGB", (TW, TH), NEWS)
    d = ImageDraw.Draw(page)
    ink = INKC
    d.line([(110, 110), (TW - 110, 110)], fill=ink, width=6)
    d.text((110, 128), "TECHNOLOGY", font=font("georgiab.ttf", 44), fill=ink)
    d.text((TW - 110, 128), "Section B", font=font("georgiai.ttf", 44), fill=ink, anchor="ra")
    d.line([(110, 196), (TW - 110, 196)], fill=ink, width=2)
    d.text((104, 214), "Old encryption", font=font("georgiab.ttf", 250), fill=ink)
    d.text((110, 560), "Style proof page. Every line of copy below is a placeholder until the facts are",
           font=font("georgiai.ttf", 50), fill=ink)
    d.text((110, 625), "sourced, so nothing on this page should be read as news.", font=font("georgiai.ttf", 50),
           fill=ink)
    d.line([(110, 720), (TW - 110, 720)], fill=ink, width=2)
    # the picture: the real still, printed (multiplied into the newsprint) with a fine dot screen
    src = Image.open(SRC).convert("RGB")
    pw, ph = PIC[2] - PIC[0], PIC[3] - PIC[1]
    sh = int(src.width * ph / pw)
    pic = src.crop((0, (src.height - sh) // 2, src.width, (src.height + sh) // 2)).resize((pw, ph), Image.LANCZOS)
    pic = ImageChops.multiply(pic, Image.new("RGB", pic.size, NEWS))
    screen = Image.new("L", pic.size, 255)
    sd = ImageDraw.Draw(screen)
    for y in range(0, ph, 7):
        for x in range((y // 7 % 2) * 3, pw, 7):
            sd.ellipse([x, y, x + 2, y + 2], fill=228)
    pic = ImageChops.multiply(pic, Image.merge("RGB", [screen] * 3))
    page.paste(pic, PIC[:2])
    d.text((110, PIC[3] + 16), "A server rack, from the Battle Labs AI news sample.", font=font("georgiai.ttf", 36),
           fill=ink)
    # body columns
    body = font("georgia.ttf", 44)
    filler = ("Placeholder copy for a Battle Labs style proof. Real reporting replaces these lines once every fact "
              "in them is sourced. Nothing in this column is news, and no name, number or quote here is real. ")
    right = (PIC[2] + 60, PIC[1], TW - 110)
    y = right[1]
    for ln in textwrap.wrap(filler * 4, 19):
        if y > PIC[3] - 50: break
        d.text((right[0], y), ln, font=body, fill=ink); y += 62
    cols = [(110, 860), (920, 1670), (1730, TW - 110)]
    top = 1760
    for i, (x0, x1) in enumerate(cols):
        y = top
        for j, ln in enumerate(textwrap.wrap(filler * 5, 30)):
            if y > TH - 360: break
            if i == 0 and j == 8:
                KEY_LINE_Y = y
                d.text((x0, y), "This is the line that matters.", font=font("georgiab.ttf", 44), fill=ink)
            else:
                d.text((x0, y), ln, font=body, fill=ink)
            y += 62
        if i < 2: d.line([(x1 + 30, top), (x1 + 30, TH - 360)], fill=ink, width=2)
    os.makedirs(K.TEX, exist_ok=True)
    page.save(os.path.join(K.TEX, "broadsheet_page.png"))
    page.crop((0, 0, TW, FOLD)).save(os.path.join(K.TEX, "broadsheet_top.png"))
    page.crop((0, FOLD, TW, TH)).save(os.path.join(K.TEX, "broadsheet_bottom.png"))


bake()
A = 2.5                                                   # each half of the fold tips 2.5 degrees
HH = PH / 2
RIDGE = HH * math.sin(math.radians(A))        # fold ridge height; the outer edges touch the table
CT = (0, HH / 2 * math.cos(math.radians(A)), RIDGE / 2 + 0.004)
CB = (0, -CT[1], CT[2])
GPOS, GROT = (0.0, 0.0, 0.0), (-90.0, 0.0, -6.0)

# the pencil circle: a 2D coral ring placed over the key line (projected below)
layers = []
layers += [
    K.group("page", GPOS, list(GROT)),
    K.art("page_top", list(CT), [PW, HH, 1], "tex/broadsheet_top.png", parent="page", rot=[-A, 0, 0]),
    K.art("page_bottom", list(CB), [PW, HH, 1], "tex/broadsheet_bottom.png", parent="page", rot=[A, 0, 0]),
    K.mesh("section_b", "box", [0.32, -0.18, -0.004], [PW, PH, 0.004], "#e6dfd0", "page", rot=[0, 0, 3.5],
           rough=0.95),
    K.mesh("table", "plane", [0, -0.01, 0], [60, 60, 1], TABLE, rot=[-90, 0, 0], rough=0.92, cast=False),
]
TGT = (0.0, 0.0, -0.45)
layers += [K.key_light((TGT[0] - 4.5, 6.5, TGT[2] - 2.0), TGT, 3.3, "#fff6e8"), K.fill_light(0.16)]
CAM = ((0.5, 12.4, 6.0), TGT)
FOV = 24
layers.append(K.camera(CAM[0], CAM[1], FOV))


def page_px_to_world(x, y):
    """Texture pixel on the page to a world point (through the fold halves and the page group)."""
    if y < FOLD:
        p = (x / PX - PW / 2, (FOLD / 2 - y) / PX, 0); c, r = CT, (-A, 0, 0)
    else:
        p = (x / PX - PW / 2, (FOLD + FOLD / 2 - y) / PX, 0); c, r = CB, (A, 0, 0)
    return K.world(K.world(p, c, r), GPOS, GROT)


def px(x, y):
    return K.project(page_px_to_world(x, y), CAM[0], CAM[1], FOV)


# coral pencil ring around the key line
kx0, kx1, ky = 90, 880, KEY_LINE_Y + 26
(a0, b0), (a1, b1) = px(kx0, ky), px(kx1, ky)
ring = {"id": "pencil", "type": "shape", "props": {
    "kind": "ring", "color": K.CORAL, "stroke": "", "x": round((a0 + a1) / 2 / K.W, 4),
    "y": round((b0 + b1) / 2 / K.H, 4), "w": round(80 / K.W, 4), "h": round(abs(a1 - a0) * 1.08 / K.H, 4), "strokeWidth": 5,
    "rotation": round(math.degrees(math.atan2(b1 - b0, a1 - a0)), 2), "progress": 1, "opacity": 0.92,
    "reveal": "none", "exit": "none", "blend": "multiply"}}
layers.insert(0, ring)
layers.insert(0, K.chip("The line that matters", 0.17, size=52))

scene = {
    "name": "Broadsheet proof: AI news page", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
    "background": {"type": "solid", "color": TABLE},
    "world": {"env": "studio", "envIntensity": 0.1, "exposure": 1.0, "floor": False, "shadowSoftness": 0.6,
              "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate", "toneMapping": "aces"},
    "grade": {"contrast": 1.03, "saturation": 1.2, "temperature": 0.03, "vignette": 0.08, "grain": 0.02,
              "bloom": 0, "sharpen": 0.2},
    "layers": layers,
}

if __name__ == "__main__":
    K.write_scene(scene, SLUG)
    png = K.render(SLUG, 0.5)
    quad = [px(PIC[0], PIC[1]), px(PIC[0], PIC[3]), px(PIC[2], PIC[3]), px(PIC[2], PIC[1])]
    print("picture quad:", [tuple(round(v) for v in p) for p in quad])
    print("page corners:", [tuple(round(v) for v in px(*c)) for c in [(0, 0), (0, TH), (TW, TH), (TW, 0)]])
    print("vs the raw still:"); K.measure(png, quad, SRC, (0, 0, 1920, 1080))
    print("vs the baked picture:"); K.measure(png, quad, os.path.join(K.TEX, "broadsheet_page.png"), PIC)
