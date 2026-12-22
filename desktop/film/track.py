"""Follow the phone's own movement: python track.py clip.mp4 cutoutdir out.json
Writes one {x, y, r} per frame: how far the room has moved in the picture (source pixels, radians) since frame 0."""
import cv2, json, numpy as np, os, sys
cap = cv2.VideoCapture(sys.argv[1]); W, H = int(cap.get(3)), int(cap.get(4)); k = 540 / W; clahe = cv2.createCLAHE(3, (8, 8)); p = None; tot = np.zeros(3); out = []; i = 0
while True:
    ok, im = cap.read()
    if not ok: break
    g = clahe.apply(cv2.resize(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), (540, int(H * k)))); m = np.full(g.shape, 255, np.uint8)
    f = os.path.join(sys.argv[2], "p%05d.webp" % i); c = cv2.imread(f, -1) if os.path.exists(f) else None
    if c is not None: m[cv2.dilate(cv2.resize(c[:, :, 3], g.shape[::-1]), np.ones((25, 25))) > 20] = 0
    else: m[int(g.shape[0] * .28):, 110:480] = 0; m[int(g.shape[0] * .62):] = 0
    d = np.zeros(3)
    if p is not None:
        q = cv2.goodFeaturesToTrack(p, 120, .01, 14, mask=m)
        if q is not None and len(q) > 5:
            n, st, _ = cv2.calcOpticalFlowPyrLK(p, g, q, None, winSize=(31, 31), maxLevel=4); good = st[:, 0] == 1
            if good.sum() > 5:
                M, inl = cv2.estimateAffinePartial2D(q[good], n[good], ransacReprojThreshold=2.5)
                if M is not None and inl.sum() > 5:
                    ctr = np.array([270, g.shape[0] / 2]); e = M @ np.append(ctr, 1) - ctr; d = np.array([e[0] / k, e[1] / k, np.arctan2(M[1, 0], M[0, 0])])
    if abs(d[0]) > W * .11 or abs(d[1]) > W * .11: d[:] = 0
    tot += d; out.append(dict(x=round(float(tot[0]), 2), y=round(float(tot[1]), 2), r=round(float(tot[2]), 5))); p = g; i += 1
json.dump(out, open(sys.argv[3], "w")); print("camera movement followed over", i, "frames")
