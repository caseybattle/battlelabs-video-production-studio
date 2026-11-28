"""Draws the Motion Foundry icon: warm gradient tile, isometric cube (3D), keyframe diamond + motion trail (animation)."""
import math
from PIL import Image, ImageDraw, ImageFilter

S = 1024
SS = 4  # supersample for smooth edges
W = S * SS


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


# gradient tile
grad = Image.new("RGB", (W, W))
gd = ImageDraw.Draw(grad)
top, bot = (246, 132, 84), (214, 62, 54)
for y in range(W):
    gd.line([(0, y), (W, y)], fill=lerp(top, bot, y / W))
mask = Image.new("L", (W, W), 0)
pad = int(W * 0.06)
ImageDraw.Draw(mask).rounded_rectangle([pad, pad, W - pad, W - pad], radius=int(W * 0.2), fill=255)
icon = Image.new("RGBA", (W, W), (0, 0, 0, 0))
icon.paste(grad, (0, 0), mask)

d = ImageDraw.Draw(icon)
cx, cy, r = W * 0.45, W * 0.575, W * 0.235
c30 = math.cos(math.radians(30))
top_c = (cx, cy - r)
right = (cx + r * c30, cy - r / 2)
left = (cx - r * c30, cy - r / 2)
mid = (cx, cy)
rb = (cx + r * c30, cy + r / 2)
lb = (cx - r * c30, cy + r / 2)
bottom = (cx, cy + r)
# faces
d.polygon([top_c, right, mid, left], fill=(255, 255, 255, 255))
d.polygon([left, mid, bottom, lb], fill=(255, 238, 226, 255))
d.polygon([mid, right, rb, bottom], fill=(255, 214, 196, 255))
# motion trail (three speed lines) and keyframe diamond
kx, ky, kr = W * 0.75, W * 0.235, W * 0.08
for i, (off, alpha) in enumerate([(0.0, 230), (0.07, 150), (0.14, 80)]):
    y = ky + (i - 1) * kr * 0.55
    d.rounded_rectangle([kx - kr * 1.1 - W * (0.12 + off), y - W * 0.012, kx - kr * 1.15, y + W * 0.012], radius=W * 0.012, fill=(255, 255, 255, alpha))
d.polygon([(kx, ky - kr), (kx + kr, ky), (kx, ky + kr), (kx - kr, ky)], fill=(255, 255, 255, 255))
d.polygon([(kx, ky - kr * 0.45), (kx + kr * 0.45, ky), (kx, ky + kr * 0.45), (kx - kr * 0.45, ky)], fill=(226, 85, 60, 255))

# soft shadow under the tile content
shadow = icon.split()[3].filter(ImageFilter.GaussianBlur(W * 0.01))
final = Image.new("RGBA", (W, W), (0, 0, 0, 0))
final.alpha_composite(icon)
final = final.resize((S, S), Image.LANCZOS)
final.save("icon.png")
final.save("icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print("icon.png, icon.ico written")
