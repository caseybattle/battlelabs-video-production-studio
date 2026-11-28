"""Proof still for style 03 Offstage (docs/style-library/LIBRARY.md): the corner of a hotel hallway the night the
Housekeeping microdrama starts. Its title card hangs framed above a hall table; a warm wedge of light from an open
door off frame to the left crosses the wall, and the door jamb's shadow cuts it. One coral key fob on the table.

Texture: microdrama_housekeeping-title.png from the sizzle masters, mapped unchanged (941 x 1672) on a matte print
(no glass, no clearcoat). Room is light; the print keeps its own darks.

Run: python build_offstage.py
"""
import os
import _proofkit as K

SLUG = "offstage"
SRC = os.path.join(K.MASTERS, "microdrama_housekeeping-title.png")
WALL, FLOOR, SKIRT, TIMBER, FRAME = "#efe3cf", "#c9ad86", "#f4ece0", "#9a7550", "#2b2420"

PW = 5.0; PH = PW * 1672 / 941                           # 50 cm wide print, no stretch
PC = (0.2, 14.4, 0.15)                                    # print centre (on the wall, z = 0)
layers = [K.chip("Do not disturb", 0.80, size=54)]
layers += [
    K.art("print", [PC[0], PC[1], PC[2] + 0.02], [PW, PH, 1], K.MASTERS_REL + "microdrama_housekeeping-title.png"),
    K.mesh("frame", "box", [PC[0], PC[1], 0.08], [PW + 0.5, PH + 0.5, 0.16], FRAME, rough=0.55),
    # hall table: top, apron, two visible legs
    K.mesh("table_top", "box", [0.4, 7.9, 1.9], [9.0, 0.35, 3.6], TIMBER, rough=0.55),
    K.mesh("table_apron", "box", [0.4, 7.35, 1.95], [8.4, 0.8, 3.3], TIMBER, rough=0.6),
    K.mesh("leg_l", "box", [-3.6, 3.6, 3.4], [0.35, 7.2, 0.35], TIMBER, rough=0.6),
    K.mesh("leg_r", "box", [4.4, 3.6, 3.4], [0.35, 7.2, 0.35], TIMBER, rough=0.6),
    K.mesh("leg_bl", "box", [-3.6, 3.6, 0.5], [0.35, 7.2, 0.35], TIMBER, rough=0.6),
    # the coral key fob and its ring, lying on the table top
    K.mesh("fob", "roundedBox", [1.9, 8.13, 2.6], [0.45, 0.12, 0.95], K.CORAL, rot=[0, 24, 0], rough=0.6),
    K.mesh("fob_ring", "torus", [1.62, 8.11, 3.3], [0.32, 0.32, 0.32], "#b9b2a6", rot=[90, 0, 0], rough=0.4,
           metal=0.8),
    # room: back wall, side wall (the corner), skirting, timber floor
    K.mesh("wall", "plane", [0, 15, 0], [60, 30, 1], WALL, rough=0.95, cast=False),
    K.mesh("side_wall", "plane", [6.6, 15, 15], [30, 30, 1], WALL, rot=[0, -90, 0], rough=0.95, cast=False),
    K.mesh("skirting", "box", [0, 0.45, 0.06], [60, 0.9, 0.12], SKIRT, rough=0.7),
    K.mesh("skirting_side", "box", [6.54, 0.45, 15], [0.12, 0.9, 30], SKIRT, rough=0.7),
    K.mesh("floor", "plane", [0, 0, 15], [60, 30, 1], FLOOR, rot=[-90, 0, 0], rough=0.8, cast=False),
    # off-camera door leaf, half open: its edge throws the hard right-hand edge of the light wedge at x = 4 on
    # the wall (edge at x -7.5, z 6 seen from the lamp), so the corner falls into shadow
    K.mesh("door_leaf", "box", [-6.1, 12, 6.0], [3.2, 26, 0.25], WALL, recv=False),
]

SPOT = (-19.0, 13.5, 12.0)
AIM = (0.5, 13.0, 0.0)
layers += [K.key_light(SPOT, AIM, 1750, "#ffd9a6", kind="spot", angle=26), K.fill_light(0.5, "#fff4e4", "#cbb28f")]
CAM = ((1.4, 12.2, 36.0), (0.6, 9.6, 0.0))
FOV = 34
layers.append(K.camera(CAM[0], CAM[1], FOV))

scene = {
    "name": "Offstage proof: Housekeeping", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
    "background": {"type": "solid", "color": WALL},
    "world": {"env": "studio", "envIntensity": 0.05, "exposure": 1.0, "floor": False, "shadowSoftness": 0.35,
              "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
    "grade": {"contrast": 1.04, "saturation": 1.05, "temperature": 0.05, "vignette": 0.1, "grain": 0.02,
              "bloom": 0, "sharpen": 0.15},
    "layers": layers,
}

if __name__ == "__main__":
    K.write_scene(scene, SLUG)
    png = K.render(SLUG, 0.5)
    quad = K.plane_quad((PC[0], PC[1], PC[2] + 0.02), (PW, PH), (0, 0, 0), (0, 0, 0), CAM, FOV)
    print("quad:", [tuple(round(v) for v in p) for p in quad])
    K.measure(png, quad, SRC)
