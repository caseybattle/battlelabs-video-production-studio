"""Proof still for style 05 Felt Board (docs/style-library/LIBRARY.md): the Risky Remy raccoon from the cartoon
stills, mounted as a cut-out on a classroom felt board with felt sky, sun and hills.

Texture: still_cartoon_t026_20s.png from the sizzle masters. Its flat background (9, 10, 15) is keyed out by a flood
fill from the border (tolerance 6, so the black outline stays), cropped to the raccoon and saved to tex/ with alpha.
The preview only honours texture alpha on a transparent material, so the raccoon plane uses opacity 0.995 and casts
no shadow; its felt drop shadow is a second plane cut from the same mask. Felt nap is a generated grain map.

Run: python build_felt-board.py
"""
import os, random
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import _proofkit as K

SLUG = "felt-board"
SRC = os.path.join(K.MASTERS, "still_cartoon_t026_20s.png")
OAT, SAGE, SKY, BUTTER, CHAR, TIMBER = "#f1e4c8", "#8fae8b", "#8ec3e0", "#f3d27a", "#3b3836", "#b48a5a"
os.makedirs(K.TEX, exist_ok=True)
RAC, RAC_SH, NAP = (os.path.join(K.TEX, n) for n in ("felt_raccoon.png", "felt_raccoon_shadow.png", "felt_nap.png"))


def bake():
    im = Image.open(SRC).convert("RGB").crop((1000, 0, 1920, 1080))     # right half: the raccoon, not the copy
    key = im.copy()
    for x, y in [(0, 0), (im.width - 1, 0), (0, im.height - 1), (im.width - 1, im.height - 1), (460, 0)]:
        ImageDraw.floodfill(key, (x, y), (255, 0, 255), thresh=6)
    r, g, b = key.split()
    bg = ImageChops.multiply(r.point(lambda v: 255 if v == 255 else 0), b.point(lambda v: 255 if v == 255 else 0))
    bg = ImageChops.multiply(bg, g.point(lambda v: 255 if v == 0 else 0))
    alpha = ImageChops.invert(bg).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    box = alpha.getbbox()
    rgba = im.copy(); rgba.putalpha(alpha)
    rgba = rgba.crop(box); rgba.save(RAC)
    sh = Image.new("RGBA", rgba.size, (40, 34, 26, 0))
    sh.putalpha(rgba.split()[3].filter(ImageFilter.GaussianBlur(10)).point(lambda v: int(v * 0.42)))
    sh.save(RAC_SH)
    random.seed(5)
    nap = Image.effect_noise((512, 512), 38).filter(ImageFilter.GaussianBlur(0.7)).point(lambda v: 228 + v * 27 // 255)
    Image.merge("RGB", [nap] * 3).save(NAP)
    return box


BOX = bake()
RW = 3.3; RH = RW * (BOX[3] - BOX[1]) / (BOX[2] - BOX[0])   # raccoon width 33 cm
RC = (0.15, -0.55)
FELT = dict(tex="tex/felt_nap.png", textureRepeat=3, rough=1.0)
D = 0.03                                                    # 3 mm felt

layers = [K.chip("One rule beats them all", 0.135, size=54)]
layers += [
    # raccoon cut-out and its soft felt shadow (front-most 3D pieces)
    K.art("raccoon", [RC[0], RC[1], 5 * D + 0.006], [RW, RH, 1], "tex/felt_raccoon.png", opacity=0.995),
    K.mesh("raccoon_shadow", "plane", [RC[0] + 0.07, RC[1] - 0.09, 5 * D + 0.002], [RW, RH, 1], "#ffffff",
           tex="tex/felt_raccoon_shadow.png", rough=1.0, cast=False, opacity=0.995),
    # front hill hides the cropped feet
    K.mesh("hill_front", "cylinder", [-0.4, -5.75, 6 * D], [7.6, D, 7.6], SAGE, rot=[90, 0, 0], **FELT),
    K.mesh("hill_back", "cylinder", [2.6, -4.6, 2 * D], [6.4, D, 6.4], "#7fa07b", rot=[90, 0, 0], **FELT),
    K.mesh("sun", "cylinder", [1.25, 2.35, 3 * D], [1.45, D, 1.45], BUTTER, rot=[90, 0, 0], **FELT),
    K.mesh("sky", "roundedBox", [0, 0.9, D], [5.4, 7.6, D], SKY, **FELT),
    # felt buttons as flowers on the front hill
    K.mesh("btn1", "cylinder", [-1.7, -2.95, 7 * D], [0.22, 0.05, 0.22], SKY, rot=[90, 0, 0], rough=0.5),
    K.mesh("btn2", "cylinder", [1.75, -3.3, 7 * D], [0.22, 0.05, 0.22], BUTTER, rot=[90, 0, 0], rough=0.5),
    K.mesh("board", "plane", [0, 0, 0], [12, 16, 1], OAT, cast=False, **FELT),
    # timber frame bleeding off the edges
    K.mesh("frame_l", "box", [-2.45, 0, 0.08], [0.3, 12, 0.16], TIMBER, rough=0.6),
    K.mesh("frame_r", "box", [2.45, 0, 0.08], [0.3, 12, 0.16], TIMBER, rough=0.6),
    K.mesh("frame_b", "box", [0, -4.62, 0.08], [6, 0.3, 0.16], TIMBER, rough=0.6),
]

TGT = (0.0, 0.0, 0.0)
layers += [K.key_light((3.6, 5.2, 4.6), TGT, 4.3, "#fff3e0"), K.fill_light(0.2)]
CAM = ((0.0, 0.0, 14.0), TGT)
FOV = 36
layers.append(K.camera(CAM[0], CAM[1], FOV))

scene = {
    "name": "Felt Board proof: Risky Remy", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
    "background": {"type": "solid", "color": OAT},
    "world": {"env": "studio", "envIntensity": 0.08, "exposure": 1.0, "floor": False, "shadowSoftness": 0.6,
              "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
    "grade": {"contrast": 1.03, "saturation": 1.05, "temperature": 0.03, "vignette": 0.08, "grain": 0.02,
              "bloom": 0, "sharpen": 0.15},
    "layers": layers,
}

if __name__ == "__main__":
    K.write_scene(scene, SLUG)
    png = K.render(SLUG, 0.5)
    quad = K.plane_quad((RC[0], RC[1], 5 * D + 0.006), (RW, RH), (0, 0, 0), (0, 0, 0), CAM, FOV)
    print("quad:", [tuple(round(v) for v in p) for p in quad])
    # measure only the raccoon's own pixels (mask from the keyed alpha), upper 80% (the feet sit behind the hill)
    rac = Image.open(RAC)
    xs = [p[0] for p in quad]; ys = [p[1] for p in quad]
    fr = Image.open(png).convert("RGB").crop((round(min(xs)), round(min(ys)), round(max(xs)), round(max(ys))))
    fr = fr.resize(rac.size, Image.BICUBIC)
    m = rac.split()[3].point(lambda v: 255 if v > 250 else 0)
    cut = (0, 0, rac.width, int(rac.height * 0.8))
    def masked(img):
        px = [p for p, a in zip(img.crop(cut).getdata(), m.crop(cut).getdata()) if a]
        out = Image.new("RGB", (len(px), 1)); out.putdata(px); return K.stats(out)
    print("measure:", {"frame": masked(fr), "source": masked(rac.convert("RGB"))})
