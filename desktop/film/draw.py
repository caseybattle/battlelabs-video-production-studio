"""Redraw the person by hand, find their hand, or paint the room without them. Free, runs on this computer.
  python draw.py art    clip.mp4 cutdir fps '[[from,to],...]'     cartoon cels and pencil drawings (about 1 s a frame)
  python draw.py hands  clip.mp4 cutdir fps '[[from,to],...]'     21 hand points a frame (pip install mediapipe)
  python draw.py plate  clip.mp4 cutdir fps '[[at,at]]'           the empty room, painted by LaMa (208 MB model, once)"""
import json, os, sys, urllib.request
import cv2, numpy as np
mode, clip, out, fps, ranges = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), json.loads(sys.argv[5])
home = os.environ.get("MF_MODELS") or os.path.join(os.path.expanduser("~"), ".motion-foundry", "models")
def model(name, url):
    p = os.path.join(home, name)
    if not os.path.exists(p): os.makedirs(home, exist_ok=True); print("downloading " + name + " once", flush=True); urllib.request.urlretrieve(url, p + ".part"); os.replace(p + ".part", p)
    return p
cap = cv2.VideoCapture(clip); W, H, total = int(cap.get(3)), int(cap.get(4)), int(cap.get(7))
frames = sorted({i for a, b in ranges for i in range(max(0, int(a * fps) - 1), min(total, int(b * fps) + 2))}); last = [-9]
def grab(i):
    if i != last[0] + 1: cap.set(cv2.CAP_PROP_POS_FRAMES, i)
    last[0] = i; ok, im = cap.read(); return im if ok else None
cut = lambda i: cv2.imread(os.path.join(out, "p%05d.webp" % i), -1)
def ramp(v, st, cs):
    o = np.zeros(v.shape + (3,), np.float32); o[:] = cs[0]
    for t, c in zip(st, cs[1:]): k = np.clip((v - t) / .018 + .5, 0, 1)[..., None]; o = o * (1 - k) + np.array(c, np.float32) * k
    return o
def art(im, p, i):
    im, p = cv2.resize(im, (1080, 1920)), cv2.resize(p, (1080, 1920)); a, f = p[:, :, 3], p[:, :, :3]; s = cv2.resize(f, (540, 960), interpolation=cv2.INTER_AREA)
    for _ in range(5): s = cv2.bilateralFilter(s, 9, 38, 9)
    h = cv2.cvtColor(s, cv2.COLOR_BGR2HSV).astype(np.float32); hs = (h[:, :, 1] > 72) & (h[:, :, 2] < 235) & ((h[:, :, 0] < 22) | (h[:, :, 0] > 165)); ah = cv2.resize(a, (540, 960)) > 128
    rows = np.where(ah.sum(1) > 12)[0]
    if not len(rows): return None
    T = float(rows[0]); RW = [np.where(ah[min(959, int(T) + q)])[0] for q in range(70, 190, 10)]; RW = [z for z in RW if len(z)]
    if not RW: return None
    wd = float(np.median([z[-1] - z[0] for z in RW])); CX = float(np.median([(z[-1] + z[0]) / 2 for z in RW])); YY, XX = np.mgrid[0:960, 0:540]; dx = np.abs(XX - CX)
    el = ((XX - CX) / (wd * .47)) ** 2 + ((YY - (T + .79 * wd)) / (wd * .80)) ** 2 < 1; band = (YY < T + 2.15 * wd) & (dx < wd * .62)
    gm = np.full((960, 540), cv2.GC_BGD, np.uint8); gm[band] = cv2.GC_PR_BGD; gm[band & (h[:, :, 1] > 50)] = cv2.GC_PR_FGD; gm[el] = cv2.GC_FGD; gm[~ah] = cv2.GC_BGD
    lo = cv2.resize(cv2.resize(f, (540, 960), interpolation=cv2.INTER_AREA), (270, 480), interpolation=cv2.INTER_AREA); g2 = gm[::2, ::2].copy()
    try: cv2.grabCut(lo, g2, None, np.zeros((1, 65)), np.zeros((1, 65)), 3, cv2.GC_INIT_WITH_MASK)
    except cv2.error: pass
    gs = cv2.resize(((g2 == 1) | (g2 == 3)).astype(np.uint8), (540, 960), interpolation=cv2.INTER_NEAREST) > 0
    skin = gs | ((YY > T + 2.3 * wd) & hs & (h[:, :, 1] > 90)); skin = cv2.GaussianBlur(cv2.morphologyEx(skin.astype(np.uint8) * 255, cv2.MORPH_CLOSE, np.ones((9, 9))), (0, 0), 2) / 255.
    v = cv2.GaussianBlur(h[:, :, 2], (0, 0), 1.6) / 255
    # five tones taken from this person's own skin, so nobody is drawn lighter or darker than they are
    def tones(mask, sat, mul):
        px = s[mask].reshape(-1, 3).astype(np.float32); lum = px.max(1) if len(px) else np.zeros(1); q = np.quantile(lum, [.06, .22, .5, .78, .95]); out = []
        for k in q: near = px[np.abs(lum - k) < 9]; out.append(near.mean(0) if len(near) else np.array([k, k, k]))
        mid = np.mean([c / max(1, c.mean()) for c in out], 0)          # one hue for the whole material, so it does not blotch
        return [(q[n] + q[n + 1]) / 2 / 255 for n in range(4)], [np.clip(((mid - 1) * sat + 1) * c.mean() * m, 0, 255) for c, m in zip(out, mul)]
    st, tone = tones(el & ah, 1.25, (.75, .92, 1.0, 1.04, 1.08)); st2, tone2 = tones(ah & ~gs & (YY > T + 1.7 * wd), .7, (.72, .9, 1.04, 1.12, 1.18))
    t = (ramp(v, st, tone) * skin[..., None] + ramp(v, st2, tone2) * (1 - skin[..., None])).clip(0, 255).astype(np.uint8); t = cv2.resize(t, (1080, 1920), interpolation=cv2.INTER_CUBIC)
    g = cv2.cvtColor(cv2.resize(cv2.bilateralFilter(cv2.resize(f, (540, 960)), 7, 30, 7), (1080, 1920), interpolation=cv2.INTER_CUBIC), cv2.COLOR_BGR2GRAY).astype(np.float32)
    d = cv2.GaussianBlur(g, (0, 0), 2.4) - .985 * cv2.GaussianBlur(g, (0, 0), 4.6); ln = cv2.GaussianBlur(np.clip((-d - .9) / 1.8, 0, 1), (0, 0), .9); ln = np.clip(ln * 1.5 - .2, 0, 1)
    b = (a > 128).astype(np.uint8); ol = cv2.GaussianBlur((cv2.dilate(b, np.ones((13, 13))) - cv2.erode(b, np.ones((7, 7)))).astype(np.float32), (0, 0), 1.4)
    k = np.clip(np.maximum(ln, ol), 0, 1)[..., None]; t = t * (1 - k) + np.array([18, 14, 16]) * k; A = np.maximum(a.astype(np.float32), ol * 255)
    cel = np.dstack([t, A]).clip(0, 255).astype(np.uint8)
    G = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32); d = cv2.GaussianBlur(G, (0, 0), 1.8) - .985 * cv2.GaussianBlur(G, (0, 0), 4.2); l = np.clip((-d - 1) / 3.2, 0, 1)
    sh = cv2.GaussianBlur(G, (0, 0), 5) / 255; Y, X = np.mgrid[0:1920, 0:1080]; n = cv2.GaussianBlur(np.random.default_rng(i // 4).random((1920, 1080)).astype(np.float32), (0, 0), 1)
    h1 = (np.sin((X + Y) * .62 + n * 3) > 0) & (sh < .52); h2 = (np.sin((X - Y) * .62 + n * 3) > 0) & (sh < .36); h3 = (np.sin((X * .3 + Y) * .7 + n * 3) > .1) & (sh < .22)
    ink = np.clip(l * .95 + h1 * .38 + h2 * .36 + h3 * .4, 0, 1) * (.7 + n * .6); ink = cv2.GaussianBlur(ink.astype(np.float32), (0, 0), .7)
    return cel, cv2.cvtColor((255 - ink.clip(0, 1) * 205).astype(np.uint8), cv2.COLOR_GRAY2BGR)
if mode == "art":
    for k in ("cel", "pencil"): os.makedirs(os.path.join(out, k), exist_ok=True)
    n = 0
    for i in frames:
        dst = [os.path.join(out, k, "p%05d.webp" % i) for k in ("cel", "pencil")]
        if all(map(os.path.exists, dst)): continue
        im, p = grab(i), cut(i)
        if im is None or p is None: continue
        r = art(im, p, i)
        if r is None: continue
        for q, d in zip(r, dst): cv2.imwrite(d, q, [cv2.IMWRITE_WEBP_QUALITY, 90])
        n += 1
        if n % 30 == 0: print("drew", n, "frames", flush=True)
elif mode == "hands":
    try:
        import mediapipe as mp; from mediapipe.tasks import python as P; from mediapipe.tasks.python import vision as V
    except ImportError: sys.exit("Install hand finding once: pip install mediapipe")
    m = model("hand_landmarker.task", "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task")
    L = V.HandLandmarker.create_from_options(V.HandLandmarkerOptions(base_options=P.BaseOptions(model_asset_path=m), num_hands=1, min_hand_detection_confidence=.3, min_hand_presence_confidence=.3, min_tracking_confidence=.3, running_mode=V.RunningMode.VIDEO))
    fp = os.path.join(out, "hands.json"); o = json.load(open(fp)) if os.path.exists(fp) else {}; k = max(1080 / W, 1920 / H)
    for i in frames:
        im = grab(i)
        if im is None: continue
        r = L.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=im[:, :, ::-1].copy()), int(i * 1000 / fps))
        if r.hand_landmarks: o[str(i)] = [[round((q.x * W - W / 2) * k + 540, 1), round((q.y * H - H / 2) * k + 960, 1)] for q in r.hand_landmarks[0]]
    json.dump(o, open(fp, "w")); print("hand found on", len(o), "frames")
elif mode == "plate":
    import onnxruntime as ort
    L = None
    for a, _ in ranges:
        i = min(total - 1, int(round(a * fps))); dst = os.path.join(out, "plate_%05d.jpg" % i)
        if os.path.exists(dst): continue
        im, p = grab(i), cut(i)
        if im is None or p is None: continue
        L = L or ort.InferenceSession(model("lama.onnx", "https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx"))
        m = cv2.dilate((p[:, :, 3] > 10).astype(np.uint8) * 255, np.ones((45, 45))); i5 = cv2.resize(im, (512, 512), interpolation=cv2.INTER_AREA); m5 = (cv2.resize(m, (512, 512)) > 20).astype(np.float32)
        z = L.run(None, dict(image=(i5[:, :, ::-1].astype(np.float32) / 255).transpose(2, 0, 1)[None], mask=m5[None, None]))[0][0].transpose(1, 2, 0)[:, :, ::-1]
        z = cv2.resize((z * (255 if z.max() < 2 else 1)).clip(0, 255).astype(np.uint8), (W, H), interpolation=cv2.INTER_CUBIC); w = cv2.GaussianBlur(m, (0, 0), 8).astype(np.float32)[..., None] / 255
        cv2.imwrite(dst, (im * (1 - w) + z * w).astype(np.uint8), [1, 95])
