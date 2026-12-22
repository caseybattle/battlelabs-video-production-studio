"""Cut a person out of footage: python cutout.py clip.mp4 outdir fps '[[from,to],...]'
Free, runs on this computer. Robust Video Matting, about 0.3 s a frame on two CPU cores. MF_CUTOUT=best uses the
larger model for wispy hair. Finished frames are kept, so a longer range only costs the new part."""
import json, os, subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
try:
    import cv2, numpy as np, onnxruntime as ort
except ImportError:
    sys.exit("Install the cutout tools once: pip install onnxruntime opencv-python-headless numpy")
clip, out, fps, ranges = sys.argv[1], sys.argv[2], float(sys.argv[3]), json.loads(sys.argv[4])
best = os.environ.get("MF_CUTOUT") == "best"
name = "rvm_resnet50_fp32.onnx" if best else "rvm_mobilenetv3_fp32.onnx"
home = os.environ.get("MF_MODELS") or os.path.join(os.path.expanduser("~"), ".motion-foundry", "models")
model = os.path.join(home, name)
if not os.path.exists(model):
    os.makedirs(home, exist_ok=True); print("downloading the cutout model once", flush=True)
    urllib.request.urlretrieve("https://github.com/PeterL1n/RobustVideoMatting/releases/download/v1.0.0/" + name, model + ".part"); os.replace(model + ".part", model)
os.makedirs(out, exist_ok=True)
meta = os.path.join(out, "cut.json")
old = json.load(open(meta)) if os.path.exists(meta) else {"ranges": []}
fr = sorted([int(max(0, a * fps - 1)), int(b * fps + 2)] for a, b in ranges)
todo = []
for a, b in fr:                                         # merge what overlaps
    if todo and a <= todo[-1][1] + 1: todo[-1][1] = max(todo[-1][1], b)
    else: todo.append([a, b])
s = ort.InferenceSession(model); pool = ThreadPoolExecutor(2)
cap = cv2.VideoCapture(clip); W, H, total = int(cap.get(3)), int(cap.get(4)), int(cap.get(7))
ratio = np.array([min(1.0, 576 / max(W, H))], np.float32); t0 = time.time(); done = 0; heads = []; show = None
want = sum(min(b, total) - a for a, b in todo)
path = lambda i: os.path.join(out, "p%05d.webp" % i)
for a, b in todo:
    b = min(b, total)
    if all(os.path.exists(path(i)) for i in range(a, b)):
        done += b - a; continue
    r = [np.zeros((1, 1, 1, 1), np.float32)] * 4; warm = None; jobs = []
    cap.set(cv2.CAP_PROP_POS_FRAMES, a)
    for i in range(a, b):
        ok, im = cap.read()
        if not ok: break
        x = (im[:, :, ::-1].astype(np.float32) / 255).transpose(2, 0, 1)[None]
        go = lambda r: s.run(None, dict(src=x, r1i=r[0], r2i=r[1], r3i=r[2], r4i=r[3], downsample_ratio=ratio))
        if warm is None:
            for _ in range(4): r = go(r)[2:]            # settle, so the first frames are clean
            warm = True
        q = go(r); r = q[2:]
        al = (q[1][0, 0] * 255).clip(0, 255).astype(np.uint8); fg = (q[0][0].transpose(1, 2, 0)[:, :, ::-1] * 255).clip(0, 255).astype(np.uint8)
        jobs.append(pool.submit(cv2.imwrite, path(i), np.dstack([fg, al]), [cv2.IMWRITE_WEBP_QUALITY, 92]))
        if len(jobs) > 12: jobs.pop(0).result()
        done += 1
        if done % 30 == 0: print("cutout %d of %d frames, %.2f s each" % (done, want, (time.time() - t0) / done), flush=True)
    for j in jobs: j.result()
for a, b in todo:
    for i in np.linspace(a, min(b, total) - 1, 6).astype(int):
        im = cv2.imread(path(i), -1)
        if im is None: continue
        m = im[:, :, 3] > 128; rows = np.where(m.sum(1) > W * 0.02)[0]
        if not len(rows): continue
        top = rows[0]; band = m[top:top + int(H * 0.2)].any(0); xs = np.where(band)[0]
        heads.append(((xs[0] + xs[-1]) / 2 / W, min(0.9, (top + H * 0.09) / H)))
        k = im[:, :, 3:] / 255.0; pic = (im[:, :, :3] * k + np.array([200, 0, 200]) * (1 - k)).astype(np.uint8); pic = cv2.resize(pic, (int(420 * W / H), 420))
        show = pic if show is None else (np.hstack([show, pic]) if show.shape[1] < 3000 else show)
if show is not None: cv2.imwrite(os.path.join(out, "check.jpg"), show)
hp = os.path.join(out, "heads.json"); H = json.load(open(hp)) if os.path.exists(hp) else {}
for a, b in todo:                                        # where the head is on every frame, for effects that point at it
    for i in range(a, min(b, total)):
        if str(i) in H: continue
        im = cv2.imread(path(i), cv2.IMREAD_REDUCED_GRAYSCALE_8 if False else -1)
        if im is None: continue
        m = im[::8, ::8, 3] > 128; h, w = m.shape; rows = np.where(m.sum(1) > w * 0.03)[0]
        if not len(rows): continue
        top = rows[0]; xs = np.where(m[top + h // 40:top + h // 5].any(0))[0]
        H[str(i)] = [round(float((xs[0] + xs[-1]) / 2 / w), 4) if len(xs) else .5, round(float(top / h), 4)]
json.dump(H, open(hp, "w"))
have = sorted([r for r in old["ranges"]] + [[a / fps, min(b, total) / fps] for a, b in todo])
sub = np.median(np.array(heads), 0).round(3).tolist() if heads else None
json.dump({"ranges": have, "subject": sub, "stamp": str(int(time.time()))}, open(meta, "w"))
if sub is None: sys.exit("No person was found in those seconds.")
