#!/usr/bin/env python3
"""Measure each sound's peak time with the real-sfx skill's own analyser, so the kit's numbers are the ones mix.py
places by (anchor "peak" = the loudest 20 ms window).

  python -I sfx/peaks.py FILE [FILE ...]   -> JSON {file: {duration, peak_time, peak_db, mean_db}}

Never from listening: this script is the only source of kit.json's peak_s.
"""
import json
import os
import sys
from pathlib import Path

SKILL = Path(os.environ.get('REAL_SFX_DIR', Path.home() / '.claude' / 'skills' / 'real-sfx-full')) / 'scripts'
sys.path.insert(0, str(SKILL))
from common import analyse_sound  # noqa: E402  (stdlib + ffmpeg only)

out = {}
for f in sys.argv[1:]:
    r = analyse_sound(f)
    if not r:
        sys.exit(f'peaks.py: cannot decode {f}')
    out[f] = {k: r[k] for k in ('duration', 'peak_time', 'peak_db', 'mean_db')}
print(json.dumps(out))
