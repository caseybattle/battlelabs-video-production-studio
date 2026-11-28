"""Capture a three.js clip page to MP4. The page exposes window.__mf = {duration, fps, ready, seek(t)}; seek must
render the frame synchronously. Frames come from the canvas (toDataURL), so the page needs preserveDrawingBuffer.

  python capture.py <slug> [--w 720 --h 1280 --fps 30] [--still 1.5]

Serves this folder on localhost (ES modules do not load from file://), drives headless Chromium with Playwright,
writes clips/<slug>.mp4 (H.264, yuv420p) or clips/<slug>_still.png with --still <seconds>."""
import argparse, base64, functools, http.server, os, subprocess, threading, sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("slug"); ap.add_argument("--w", type=int, default=720); ap.add_argument("--h", type=int, default=1280)
ap.add_argument("--fps", type=int, default=30); ap.add_argument("--still", type=float, default=None)
a = ap.parse_args()

handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=HERE)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
handler = functools.partial(Quiet, directory=HERE)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{srv.server_address[1]}/{a.slug}.html?w={a.w}&h={a.h}"
os.makedirs(os.path.join(HERE, "clips"), exist_ok=True)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width": a.w, "height": a.h}, device_scale_factor=1)
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
    for attempt in range(4):  # module loading over the local server occasionally stalls; reload and try again
        try:
            pg.goto(url, wait_until="load", timeout=60000)
            pg.wait_for_function("window.__mf && window.__mf.ready", timeout=60000)
            break
        except Exception as e:
            print("load attempt", attempt + 1, "stalled:", str(e).splitlines()[0][:120])
    else:
        sys.exit("page never became ready; errors: %s" % errs[:5])
    pg.evaluate("window.__mf.ready")
    if errs: print("page errors:", errs[:5])
    dur = pg.evaluate("window.__mf.duration")
    grab = "(t) => { window.__mf.seek(t); return document.querySelector('canvas').toDataURL('image/png'); }"
    if a.still is not None:
        out = os.path.join(HERE, "clips", a.slug + "_still.png")
        open(out, "wb").write(base64.b64decode(pg.evaluate(grab, a.still).split(",")[1])); print(out); sys.exit()
    n = int(round(dur * a.fps))
    out = os.path.join(HERE, "clips", a.slug + ".mp4")
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(a.fps), "-i", "-",
                           "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
                           "-movflags", "+faststart", out], stdin=subprocess.PIPE)
    for i in range(n):
        ff.stdin.write(base64.b64decode(pg.evaluate(grab, i / a.fps).split(",")[1]))
    ff.stdin.close(); ff.wait(); b.close()
    if errs: print("page errors:", errs[:5])
    print(out, n, "frames")
