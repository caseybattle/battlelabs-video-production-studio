"""Proof still for style 21 Paper Sweep (docs/style-library/LIBRARY.md): a chunky app icon tile, mid quarter turn
and lift, above a painted plinth on a seamless apricot sweep. The floor fades into the sweep colour with distance
fog, so no horizon line shows. Run: python build_paper-sweep.py"""
import _proofkit as K

SLUG = "paper-sweep"
SWEEP, PLINTH = "#f6d2b4", "#fbf3ea"
layers = [K.chip("Meet the new tool", 0.155, size=58)]


def light(id, kind, pos, intensity, color, target=(0, 3, 0), shadow=False):
    return {"id": id, "type": "light", "props": {"kind": kind, "intensity": intensity, "color": color,
                                                 "position": K.r4(pos), "target": K.r4(target),
                                                 "castShadow": shadow}}


HERO = (0, 3.95, 0)
layers += [
    K.group("hero", HERO, [-8, 34, 5]),
    K.mesh("tile", "roundedBox", [0, 0, 0], [2.4, 2.4, 0.5], "#4f5bea", parent="hero", rough=0.5, clearcoat=0.25),
    K.mesh("bar1", "roundedBox", [-0.55, -0.2, 0.3], [0.34, 0.9, 0.16], "#ffffff", parent="hero", rough=0.45),
    K.mesh("bar2", "roundedBox", [0, 0.05, 0.3], [0.34, 1.4, 0.16], "#ffffff", parent="hero", rough=0.45),
    K.mesh("bar3", "roundedBox", [0.55, -0.35, 0.3], [0.34, 0.6, 0.16], "#ffffff", parent="hero", rough=0.45),
    K.mesh("dot", "sphere", [0.55, 0.3, 0.3], [0.2, 0.2, 0.12], "#ffc83d", parent="hero", rough=0.35),
    # plinth and floor
    K.mesh("plinth", "cylinder", [0, 1.25, 0], [1.25, 2.5, 1.25], PLINTH, rough=0.85),
    K.mesh("floor", "plane", [0, 0, -10], [80, 80, 1], SWEEP, rot=[-90, 0, 0], rough=0.95, cast=False),
]
TGT = (0, 3.0, 0)
layers += [
    K.key_light((-7.0, 9.0, 6.0), TGT, 3.6, "#fff6ea"),
    light("bounce", "directional", (8.0, 3.5, 5.0), 1.2, "#ffffff"),
    light("rim", "point", (1.2, 6.2, -3.0), 30, "#ffd9a8"),
    K.fill_light(0.5, "#fff4ea", SWEEP),
]
CAM = ((0, 3.55, 14.5), TGT); FOV = 28
layers.append(K.camera(CAM[0], CAM[1], FOV))
scene = {"name": "Paper Sweep proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": SWEEP},
         "world": {"env": "studio", "envIntensity": 0.2, "exposure": 1.0, "floor": False, "shadowSoftness": 0.9,
                   "softShadows": True, "fog": True, "fogColor": SWEEP, "fogNear": 18, "fogFar": 45,
                   "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.05, "saturation": 1.06, "temperature": 0.02, "vignette": 0.05, "grain": 0.012,
                   "bloom": 0, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
