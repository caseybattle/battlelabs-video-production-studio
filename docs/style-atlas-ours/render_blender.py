"""Render one of the kit's Blender rebuilds (blender/<slug>.py) to clips/blender/<slug>.mp4.

  python render_blender.py <slug> [--w 720 --h 1280 --fps 30 --samples 48] [--still 2.5]

Finds Blender from the MF_BLENDER environment variable, then `blender` on PATH, then the usual install folders.
Frames go to blender/.frames/<slug>/ (resumable: existing frames are skipped), then ffmpeg encodes them.
"""
import argparse, glob, os, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument('slug'); ap.add_argument('--w', type=int, default=720); ap.add_argument('--h', type=int, default=1280)
ap.add_argument('--fps', type=int, default=30); ap.add_argument('--samples', type=int, default=48)
ap.add_argument('--still', type=float, default=None); ap.add_argument('--fresh', action='store_true')
a = ap.parse_args()

exe = os.environ.get('MF_BLENDER')
cands = [exe, shutil.which('blender'), '/Applications/Blender.app/Contents/MacOS/Blender']
cands += sorted(glob.glob('C:/Program Files/Blender Foundation/Blender*/blender.exe'), reverse=True)
cands += sorted(glob.glob(os.path.expanduser('~/tools/blender-*/blender.exe')), reverse=True)
for cand in cands:
    if cand and os.path.exists(cand):
        exe = cand; break
else:
    sys.exit('Blender not found. Install Blender 4.2 or newer and set MF_BLENDER to blender.exe')

script = os.path.join(HERE, 'blender', a.slug + '.py')
if not os.path.exists(script):
    sys.exit('no Blender rebuild for ' + a.slug + ' (expected ' + script + ')')
tag = '%dx%d' % (a.w, a.h)
frames = os.path.join(HERE, 'blender', '.frames', a.slug + '_' + tag)
if a.fresh and os.path.isdir(frames): shutil.rmtree(frames)
os.makedirs(frames, exist_ok=True)
cmd = [exe, '-b', '--factory-startup', '-noaudio', '-P', script, '--', '--out', frames,
       '--w', str(a.w), '--h', str(a.h), '--fps', str(a.fps), '--samples', str(a.samples)]
if a.still is not None: cmd += ['--still', str(a.still)]
env = dict(os.environ, PYTHONPATH=os.path.join(HERE, 'blender'))
r = subprocess.run(cmd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors='replace')
lines = [l for l in r.stdout.splitlines() if l.startswith('[bl]') or 'Error' in l or 'Traceback' in l]
print('\n'.join(lines[-12:]))
if '[bl] finished' not in r.stdout:
    print(r.stdout[-3000:]); sys.exit('Blender did not finish')

out_dir = os.path.join(HERE, 'clips', 'blender'); os.makedirs(out_dir, exist_ok=True)
if a.still is not None:
    src = os.path.join(frames, 'still_%05.2f.png' % a.still)
    dst = os.path.join(out_dir, '%s_still.png' % a.slug); shutil.copyfile(src, dst); print(dst)
else:
    dst = os.path.join(out_dir, a.slug + '.mp4')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(a.fps), '-i', os.path.join(frames, 'f_%05d.png'),
                    '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', dst], check=True)
    print(dst)
