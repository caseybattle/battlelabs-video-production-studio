"""Proof still for style 25 Crease (docs/style-library/LIBRARY.md): a folded paper village at tabletop height. A
pleated sky backdrop, pyramid hills, faceted trees, a house with a coral creased roof, a sheet mid-fold and a
folded tag carrying the caption. Every form is built from flat boxes and octahedra so each facet takes its own
tone from one low warm side key. Run: python build_crease.py"""
import math
import _proofkit as K

SLUG = "crease"
GROUND, MINT, APRICOT, SKY, BUTTER, INK = "#f4ede0", "#b9dcc4", "#f5c49a", "#bcd3f0", "#f4d77e", K.INK
MINT2, SKY2 = "#8fcaa3", "#9fbde6"
P = dict(rough=0.95)
layers = []

# ground and a pleated sky backdrop: alternating panels so each pleat takes a different tone
layers.append(K.mesh("ground", "box", [0, -0.05, 0], [30, 0.1, 30], GROUND, **P))
for i in range(-6, 7):
    layers.append(K.mesh(f"pleat{i}", "box", [i * 1.25, 5.0, -6.0], [1.3, 12, 0.04], "#a9c8ef", emissive="#a9c8ef", emissiveIntensity=0.28,
                         rot=[0, 12 if i % 2 else -12, 0], **P))
layers.append(K.mesh("sun", "icosahedron", [1.25, 3.7, -5.4], [0.8, 0.8, 0.3], BUTTER, rot=[0, 0, 12], **P))


def pyramid(id, x, z, w, h, col, ry=45):
    return K.mesh(id, "octahedron", [x, 0, z], [w, h, w], col, rot=[0, ry, 0], **P)


layers += [
    pyramid("hillA", -1.9, -3.4, 2.4, 3.1, MINT),
    pyramid("hillB", 2.0, -3.1, 2.2, 2.6, SKY2, 45),
    pyramid("hillC", 0.2, -3.4, 2.3, 3.6, APRICOT, 45),
    pyramid("hillD", -0.6, -2.4, 1.2, 1.1, MINT2, 20),
]


def tree(id, x, z, s, col):
    return [K.mesh(id + "t", "box", [x, 0.2 * s, z], [0.14 * s, 0.4 * s, 0.14 * s], "#e3c9a2", rot=[0, 45, 0], **P),
            K.mesh(id + "c", "octahedron", [x, 0.78 * s, z], [0.5 * s, 0.85 * s, 0.5 * s], col, rot=[0, 30, 0],
                   **P)]


layers += tree("treeA", -1.45, 0.1, 1.0, MINT) + tree("treeB", 1.5, -0.6, 0.85, MINT2) + \
    tree("treeC", -1.0, -1.2, 0.7, MINT2) + tree("treeD", 1.95, 1.1, 0.7, MINT)

# house: body, triangular gables (rotated squares half inside the body) and a coral creased roof
HX, HZ, BW, BH, BD = 0.25, -0.5, 1.4, 0.95, 1.05
G = "house"
layers += [
    K.group(G, [HX, 0, HZ], [0, -24, 0]),
    K.mesh("body", "box", [0, BH / 2, 0], [BW, BH, BD], APRICOT, parent=G, **P),
    K.mesh("gable", "box", [0, BH, 0], [BW / math.sqrt(2), BW / math.sqrt(2), BD - 0.02], APRICOT, parent=G,
           rot=[0, 0, 45], **P),
    K.mesh("roofL", "box", [-BW / 4 - 0.03, BH + BW / 4 + 0.05, 0], [BW / math.sqrt(2) + 0.18, 0.05, BD + 0.24],
           K.CORAL, parent=G, rot=[0, 0, 45], **P),
    K.mesh("roofR", "box", [BW / 4 + 0.03, BH + BW / 4 + 0.05, 0], [BW / math.sqrt(2) + 0.18, 0.05, BD + 0.24],
           K.CORAL, parent=G, rot=[0, 0, -45], **P),
    K.mesh("door", "box", [0.05, 0.3, BD / 2 + 0.01], [0.3, 0.6, 0.02], SKY2, parent=G, **P),
    K.mesh("win", "box", [-0.42, 0.62, BD / 2 + 0.01], [0.26, 0.26, 0.02], BUTTER, parent=G, **P),
]

# a sheet mid-fold: one half flat on the ground, the other hinged up 55 degrees about the crease
F = "fold"
layers += [
    K.group(F, [1.35, 0.01, 3.6], [0, -18, 0]),
    K.mesh("fold_a", "box", [-0.4, 0.01, 0], [0.8, 0.02, 0.8], SKY2, parent=F, **P),
    K.group("hinge", [0, 0.01, 0], [0, 0, 55], parent=F),
    K.mesh("fold_b", "box", [0.4, 0, 0], [0.8, 0.02, 0.8], SKY, parent="hinge", **P),
]

# folded caption tag: a tent card with ink type on its front face
TG = "tag"
layers += [
    K.group(TG, [-1.05, 0, 3.4], [0, 12, 0]),
    K.group("tagF", [0, 0, 0.3], [-20, 0, 0], parent=TG),
    K.mesh("tag_front", "box", [0, 0.48, 0], [1.9, 0.96, 0.025], "#fbf7ef", parent="tagF", **P),
    K.mesh("tag_text", "text3d", [0, 0.42, 0.02], [0.27, 0.27, 1], INK, parent="tagF", rough=0.8,
           text3d="Fold by fold", depth3d=0.01),
    K.group("tagB", [0, 0, -0.3], [20, 0, 0], parent=TG),
    K.mesh("tag_back", "box", [0, 0.48, 0], [1.9, 0.96, 0.025], "#ece4d4", parent="tagB", **P),
]

# a stepping-stone path of folded squares, and faceted bushes along the front
for i, (px, pz) in enumerate([(0.15, 1.2), (-0.15, 2.0), (0.2, 2.8), (-0.05, 3.7), (0.25, 4.6), (0.0, 5.5)]):
    layers.append(K.mesh(f"stone{i}", "box", [px, 0.02, pz], [0.5, 0.04, 0.42], BUTTER if i % 2 else APRICOT,
                         rot=[0, 18 * (1 if i % 2 else -1), 0], **P))
for i, (bx, bz, sc, col) in enumerate([(-1.9, 5.2, 0.45, MINT2), (-1.45, 5.7, 0.32, MINT), (2.0, 5.0, 0.5, MINT),
                                       (1.55, 5.6, 0.3, MINT2), (-2.1, 1.6, 0.4, MINT), (2.2, 1.9, 0.38, MINT2)]):
    layers.append(K.mesh(f"bush{i}", "octahedron", [bx, 0, bz], [sc * 1.3, sc * 1.2, sc * 1.3], col,
                         rot=[0, 20 + i * 17, 0], **P))
TGT = (0, 0.75, 0.4)
layers += [K.key_light((-9.0, 4.5, 4.0), (0, 0.8, 0.5), 4.2, "#ffe4bf"), K.fill_light(0.8, "#fffaf2", "#f4ede0")]
CAM = ((0, 7.4, 14.8), TGT); FOV = 30
layers.append(K.camera(CAM[0], CAM[1], FOV))
scene = {"name": "Crease proof", "width": K.W, "height": K.H, "fps": 30, "duration": 1.0,
         "background": {"type": "solid", "color": SKY},
         "world": {"env": "studio", "envIntensity": 0.25, "exposure": 1.0, "floor": False, "shadowSoftness": 0.6,
                   "softShadows": True, "fog": False, "sky": False, "unrealOutput": "plate"},
         "grade": {"contrast": 1.06, "saturation": 1.1, "temperature": 0.02, "vignette": 0.05, "grain": 0.012,
                   "bloom": 0, "sharpen": 0.15},
         "layers": layers}
if __name__ == "__main__":
    K.write_scene(scene, SLUG); K.render(SLUG, 0.5)
