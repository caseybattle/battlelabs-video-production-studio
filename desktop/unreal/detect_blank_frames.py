"""Finds Unreal frames where on-screen detail drops out (e.g. a laptop screen or print rendered blank because its
texture had not streamed in), by comparing every Unreal frame with the matching Motion Foundry preview frame.

  python detect_blank_frames.py --ue "<...>/unreal/ow3_s{nn}/render" --preview "<...>/hero/s{nn}.mp4" --shots 1-21 [--json out.json]

Per frame, both images are reduced to grey 270x480 and split into 10x18 tiles; a tile's detail is its mean gradient
magnitude. A tile is flagged when BOTH hold:
  * the Unreal tile has under 45% of the detail that the same Unreal tile shows at its best within +-20 frames
    and under half its usual (75th percentile) detail over the shot: content dropped out, and
  * the Unreal/preview detail ratio is under 45% of that tile's median ratio over the shot (the preview says the
    detail should be there now; the per-tile median absorbs steady differences such as depth of field and lighting).
2D-only preview content (captions, mascot) never appears in Unreal, so it fails the first test and is ignored.
A frame counts when a flagged tile's preview detail is in the top half for that frame. Read-only; needs ffmpeg.
"""
import argparse, json, os, subprocess, sys
import numpy as np
from PIL import Image

W, H, TX, TY = 270, 480, 10, 18


def grads(g):
    gx = np.abs(np.diff(g, axis=1))[:-1, :]
    gy = np.abs(np.diff(g, axis=0))[:, :-1]
    d = gx + gy
    h, w = d.shape
    return d[: h - h % TY, : w - w % TX].reshape(TY, (h - h % TY) // TY, TX, (w - w % TX) // TX).mean(axis=(1, 3))


def ue_frames(folder):
    names = sorted(n for n in os.listdir(folder) if n.startswith("mf.") and n.endswith(".png"))
    out = []
    for n in names:
        im = Image.open(os.path.join(folder, n)).convert("L").resize((W, H), Image.BILINEAR)
        out.append(grads(np.asarray(im, dtype=np.float32) / 255.0))
    return np.stack(out)


def preview_frames(mp4):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", mp4, "-vf", "scale=%d:%d" % (W, H), "-f", "rawvideo",
                          "-pix_fmt", "gray", "-"], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.float32) / 255.0
    return np.stack([grads(f) for f in a])


def detect(ue, pv, win=20, drop=0.45, rdrop=0.45):
    n = min(len(ue), len(pv))
    ue, pv = ue[:n], pv[:n]
    eps = 1e-4
    ratio = ue / (pv + eps)
    med = np.median(ratio, axis=0)
    p75 = np.percentile(ue, 75, axis=0)
    bad = []
    for f in range(n):
        lo, hi = max(0, f - win), min(n, f + win + 1)
        best = ue[lo:hi].max(axis=0)
        flag = (ue[f] < drop * best) & (ue[f] < 0.5 * p75) & (ratio[f] < rdrop * med) & (pv[f] > np.median(pv[f])) & (best > 0.01)
        if flag.any():
            bad.append((f, int(flag.sum())))
    return bad, n


def ranges(frames):
    out = []
    for f in frames:
        if out and f == out[-1][1] + 1:
            out[-1][1] = f
        else:
            out.append([f, f])
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ue", required=True)
    ap.add_argument("--preview", required=True)
    ap.add_argument("--shots", default="1-21")
    ap.add_argument("--min-tiles", type=int, default=2)
    ap.add_argument("--json")
    a = ap.parse_args()
    lo, hi = (int(x) for x in a.shots.split("-"))
    report = {}
    for i in range(lo, hi + 1):
        nn = "%02d" % i
        ued, mp4 = a.ue.replace("{nn}", nn), a.preview.replace("{nn}", nn)
        if not (os.path.isdir(ued) and os.path.exists(mp4)):
            print("s%s: missing input" % nn)
            continue
        bad, n = detect(ue_frames(ued), preview_frames(mp4))
        frames = [f for f, k in bad if k >= a.min_tiles]
        report["s" + nn] = {"frames": n, "flagged": ranges(frames), "tiles": {f: k for f, k in bad if k >= a.min_tiles}}
        print("s%s (%d frames): %s" % (nn, n, ", ".join("%d-%d" % tuple(r) if r[0] != r[1] else str(r[0]) for r in ranges(frames)) or "clean"))
        sys.stdout.flush()
    if a.json:
        json.dump(report, open(a.json, "w"), indent=1)


if __name__ == "__main__":
    main()
