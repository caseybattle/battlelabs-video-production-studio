# Side-edge check, per frame: how close does any block come to the left/right frame edge? Adapted from the Word Pop reel
# helper's edges2.py. In each row of a middle band of the frame, walk in from each frame edge until a pixel differs from
# that row's own edge pixel (the backdrop): bluer by > 15 (white cards on cream) or > 90 in summed RGB (anything with
# mass); the edge is the median over the band rows, so a stray pixel or a soft glow does not count.
#   python qa/edges.py <video> '<json [[shot_id, t0, t1], ...]>' [fps] -> JSON [{ id, px, pct, side, frame }] (closest per shot)
# Frames within 3 of a cut are skipped (transitions blur and push across the edge on purpose).
# ponytail: one fixed band (30-58% of the height, the middle of the reels stage); blocks living only above or below it
# are not measured. Widen the band if a reel puts heroes elsewhere.
import json, subprocess, sys
import numpy as np

video, shots = sys.argv[1], json.loads(sys.argv[2])
fps = float(sys.argv[3]) if len(sys.argv) > 3 else 30.0
W = 540
probe = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'json', video], capture_output=True, text=True).stdout)['streams'][0]
H = round(W * probe['height'] / probe['width'] / 2) * 2
y0, y1 = int(H * 0.30), int(H * 0.58)
# decode only the band, kept as uint8 (a whole film as int arrays ran to gigabytes on this 8 GB machine)
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', video, '-vf', f'scale={W}:{H},crop={W}:{y1 - y0}:0:{y0}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
B = W * (y1 - y0) * 3
fr = np.frombuffer(raw, np.uint8)[: (len(raw) // B) * B].reshape(-1, y1 - y0, W, 3)

def edge(row, side):
    ref = row[0] if side == 'l' else row[-1]
    d = ((row[:, 2] - ref[2]) > 15) | (np.abs(row - ref).sum(axis=1) > 90)
    idx = np.where(d)[0]
    if not len(idx): return W
    return int(idx[0]) if side == 'l' else int(W - 1 - idx[-1])

out = []
for sid, a, b in shots:
    best = (W, None, '')
    for n in range(int(round(a * fps)) + 3, min(len(fr), int(round(b * fps)) - 3)):
        f = fr[n].astype(np.int16)
        for side, name in (('l', 'left'), ('r', 'right')):
            v = int(np.median([edge(r, side) for r in f]))
            if v < best[0]: best = (v, n, name)
    out.append({'id': sid, 'px': best[0], 'pct': round(100 * best[0] / W, 2), 'side': best[2], 'frame': best[1]})
print(json.dumps(out))
