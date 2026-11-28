"""Shared helpers for the style-library proof builders (build_<slug>.py).

Scene helpers mirror build_sunpatch.py. Added: an explicit paper material (metalness 0, clearcoat 0, roughness 0.92,
white tint so the texture is not dimmed), a coral caption chip, a camera projector that matches the Three.js
preview camera, the render call, and the vibrancy measurement (p2 luma, median luma, mean chroma) of the artwork
region in the render against the same region of the source texture.
"""
import json, math, os, subprocess, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
MASTERS_REL = "../../../productions/sizzle-01-v2/assets/masters/"
MASTERS = os.path.join(ROOT, "productions", "sizzle-01-v2", "assets", "masters")
EXE = os.path.join(ROOT, "release", "Motion Foundry-win32-x64", "Motion Foundry.exe")
TEX = os.path.join(HERE, "tex")
CORAL, INK = "#e74c3c", "#1d1b18"
W, H = 1080, 1920


def r4(v):
    return [round(x, 4) for x in v]


def mesh(id, shape, pos, scale, color, parent=None, rot=None, tex=None, rough=0.92, cast=True, recv=True,
         opacity=1, clearcoat=0.0, metal=0.0, **extra):
    p = {"shape": shape, "position": r4(pos), "scale": r4(scale), "color": color, "metalness": metal,
         "roughness": rough, "clearcoat": clearcoat, "spin": [0, 0, 0], "float": 0, "castShadow": cast,
         "receiveShadow": recv}
    if rot: p["rotation"] = [round(v, 3) for v in rot]
    if parent: p["parent"] = parent
    if tex: p["texture"] = tex
    if opacity < 1: p["opacity"] = opacity
    p.update(extra)
    return {"id": id, "type": "mesh", "props": p}


def art(id, pos, scale, tex, parent=None, rot=None, **kw):
    """A printed surface: pure white tint (texture shows at full strength), matte, no clearcoat, no metal."""
    return mesh(id, "plane", pos, scale, "#ffffff", parent, rot, tex=tex, rough=0.93, cast=False, **kw)


def group(id, pos, rot=None, parent=None):
    p = {"position": r4(pos), "rotation": rot or [0, 0, 0], "spin": [0, 0, 0], "float": 0}
    if parent: p["parent"] = parent
    return {"id": id, "type": "group", "props": p}


def chip(text, y, size=56, x=0.5):
    """One short caption chip in coral. Static: no reveal or exit, so the still shows it whole."""
    return {"id": "caption", "type": "text", "props": {
        "text": text, "font": "Inter", "weight": "800", "size": size, "color": "#ffffff", "bg": CORAL,
        "bgOpacity": 1, "bgPad": 22, "bgRadius": 10, "x": x, "y": y, "maxWidth": 0.84, "align": "center",
        "lineHeight": 1.0, "reveal": "none", "exit": "none", "shadow": 0, "glow": 0}}


def key_light(pos, target, intensity, color="#fff4e6", kind="directional", **extra):
    p = {"kind": kind, "intensity": intensity, "color": color, "position": r4(pos), "target": r4(target),
         "castShadow": True}
    p.update(extra)
    return {"id": "key", "type": "light", "props": p}


def fill_light(intensity, sky="#fbf3e6", ground="#d9c9ae"):
    return {"id": "fill", "type": "light", "props": {"kind": "hemisphere", "intensity": intensity, "color": sky,
                                                      "groundColor": ground, "castShadow": False}}


def camera(pos, target, fov, focus=None, aperture=0.0, dof=False):
    p = {"position": r4(pos), "target": r4(target), "fov": fov, "dof": dof}
    if dof:
        p["focus"] = round(focus or dist(pos, target), 3); p["aperture"] = aperture
    return {"id": "camera", "type": "camera", "props": p}


def dist(a, b):
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))


# ---- geometry: Three.js Euler XYZ (matrix = Rx * Ry * Rz), degrees ------------------------------------------------
def rot(p, r):
    x, y, z = p
    rx, ry, rz = (math.radians(a) for a in r)
    x, y = x * math.cos(rz) - y * math.sin(rz), x * math.sin(rz) + y * math.cos(rz)
    x, z = x * math.cos(ry) + z * math.sin(ry), -x * math.sin(ry) + z * math.cos(ry)
    y, z = y * math.cos(rx) - z * math.sin(rx), y * math.sin(rx) + z * math.cos(rx)
    return (x, y, z)


def world(p, gpos=(0, 0, 0), grot=(0, 0, 0)):
    q = rot(p, grot)
    return tuple(a + b for a, b in zip(q, gpos))


def project(pt, cam_pos, cam_tgt, fov):
    f = [t - c for t, c in zip(cam_tgt, cam_pos)]; n = math.sqrt(sum(v * v for v in f)); f = [v / n for v in f]
    up = (0, 1, 0)
    r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]]
    n = math.sqrt(sum(v * v for v in r)); r = [v / n for v in r]
    u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
    d = [p - c for p, c in zip(pt, cam_pos)]
    x, y, z = (sum(a * b for a, b in zip(d, v)) for v in (r, u, f))
    t = math.tan(math.radians(fov) / 2)
    return ((x / (z * t * W / H) + 1) / 2 * W, (1 - y / (z * t)) / 2 * H)


def plane_quad(center, size, gpos, grot, cam, fov):
    """Pixel corners (UL, LL, LR, UR) of a plane of size (w, h) at local centre, inside a group."""
    cx, cy, cz = center; w, h = size
    pts = [(cx - w / 2, cy + h / 2, cz), (cx - w / 2, cy - h / 2, cz), (cx + w / 2, cy - h / 2, cz),
           (cx + w / 2, cy + h / 2, cz)]
    return [project(world(p, gpos, grot), cam[0], cam[1], fov) for p in pts]


# ---- render + measure -----------------------------------------------------------------------------------------
def write_scene(scene, slug):
    path = os.path.join(HERE, slug + ".json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(scene, f, indent=1)
    return path


def render(slug, at):
    js = os.path.join(HERE, slug + ".json"); png = os.path.join(HERE, slug + ".png")
    v = subprocess.run([EXE, "--validate", js], capture_output=True, text=True)
    print("validate:", (v.stdout + v.stderr).strip()[:600])
    s = subprocess.run([EXE, "--still", js, "--out", png, "--at", str(at)], capture_output=True, text=True)
    print("still:", (s.stdout + s.stderr).strip()[:400])
    return png


def stats(im):
    px = list(im.convert("RGB").getdata())
    lum = sorted(0.2126 * r + 0.7152 * g + 0.0722 * b for r, g, b in px)
    chroma = sum(max(p) - min(p) for p in px) / len(px)
    return {"p2": round(lum[int(len(lum) * 0.02)], 1), "median": round(lum[len(lum) // 2], 1),
            "chroma": round(chroma, 1)}


def measure(png, quad, src, src_box=None, inset=0.05, size=(400, 520)):
    """Rectify the art quad from the render, inset it, and compare with the same region of the source."""
    im = Image.open(png).convert("RGB")
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = quad
    rect = im.transform(size, Image.QUAD, (x0, y0, x1, y1, x2, y2, x3, y3), Image.BICUBIC)
    a, b = int(size[0] * inset), int(size[1] * inset)
    rect = rect.crop((a, b, size[0] - a, size[1] - b))
    s = Image.open(src).convert("RGB")
    if src_box: s = s.crop(src_box)
    sa, sb = int(s.width * inset), int(s.height * inset)
    s = s.crop((sa, sb, s.width - sa, s.height - sb)).resize(rect.size, Image.BICUBIC)
    out = {"frame": stats(rect), "source": stats(s)}
    print("measure:", json.dumps(out))
    return out, rect


if __name__ == "__main__":
    sys.exit("helper module; run a build_<slug>.py")
