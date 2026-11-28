"""Proof still for style 33 Fridge Door (docs/style-library/LIBRARY.md): moulded magnetic letters spell ONE IDEA on
a glossy off-white door, two round magnets and a note card. Run: python build_fridge-door.py"""
import _proofkit as K

SLUG = "fridge-door"
DOOR = "#f5f3ee"
COLS = ["#5d8fd6", "#f2c94c", "#6cbf84", "#9c86cf"]
layers = [K.chip("Change one letter", 0.84, size=54)]

def word(txt, y, x0, size, start, accent=None):
    out = []
    for i, ch in enumerate(txt):
        col = K.CORAL if accent == i else COLS[(start + i) % 4]
        x = x0 + i * size * 0.78
        rz = [-4, 3, -2, 5, -3, 2][(start + i) % 6]
        out.append(K.mesh(f"l_{y}_{i}", "text3d", [x, y, 0.06], [size, size, 1], col, rot=[0, 0, rz],
                          rough=0.32, clearcoat=0.6, text3d=ch, depth3d=0.12))
    return out

layers += word("ONE", 0.9, -1.45, 1.45, 0)
layers += word("IDEA", -1.25, -2.0, 1.45, 1, accent=0)
layers += [
    K.mesh("mag1", "cylinder", [-1.4, 2.9, 0.05], [0.42, 0.1, 0.42], "#3d6fb8", rot=[90, 0, 0], rough=0.3, clearcoat=0.7),
    K.mesh("note", "box", [1.05, 2.75, 0.01], [1.5, 1.05, 0.004], "#fffaf0", rot=[0, 0, 6], rough=0.9),
    K.mesh("noteT", "text3d", [0.55, 2.75, 0.03], [0.26, 0.26, 1], "#3a3a3a", rot=[0, 0, 6], rough=0.8, text3d="ship it", depth3d=0.01),
    K.mesh("mag3", "cylinder", [-1.6, -3.35, 0.05], [0.36, 0.1, 0.36], "#f2c94c", rot=[90, 0, 0], rough=0.3, clearcoat=0.7),
    K.mesh("star", "text3d", [1.3, -3.5, 0.06], [0.9, 0.9, 1], "#6cbf84", rot=[0, 0, -8], rough=0.32, clearcoat=0.6, text3d="7", depth3d=0.12),
    K.mesh("mag2", "cylinder", [1.05, 3.15, 0.05], [0.3, 0.1, 0.3], "#e9b8b0", rot=[90, 0, 0], rough=0.3, clearcoat=0.7),
    K.mesh("door", "roundedBox", [0, 0, -0.1], [9, 14, 0.2], DOOR, rough=0.28, clearcoat=0.5),
    
]
TGT = (0, 0.3, 0)
layers += [K.key_light((-5.5, 4.5, 6.0), TGT, 3.6, "#fff6ea"), K.fill_light(0.45, "#f7f6f2", "#e8e2d6")]
CAM = ((0, 0.3, 13.0), TGT); FOV = 36
layers.append(K.camera(CAM[0], CAM[1], FOV))
scene = {"name": "Fridge Door proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": DOOR},
         "world": {"env": "studio", "envIntensity": 0.25, "exposure": 1.0, "floor": False, "shadowSoftness": 0.7,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.04, "saturation": 1.05, "temperature": 0.02, "vignette": 0.06, "grain": 0.015,
                   "bloom": 0, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
