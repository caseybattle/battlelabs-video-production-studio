#!/usr/bin/env python3
"""Audio measurements for build.mjs and qa.mjs. Wraps installed tools; prints one JSON object.

  python -I qa/audio.py words  AUDIO OUT.json [--model base.en]      word timestamps (faster-whisper)
  python -I qa/audio.py asr    AUDIO SCRIPT_TEXT [--model base.en]   transcribe + compare with the script
  python -I qa/audio.py loud   AUDIO                                  ebur128 via real-sfx common.measure_loudness
  python -I qa/audio.py levels AUDIO [--ms 100]                       RMS per window via real-sfx common.window_levels
  python -I qa/audio.py sync   MIX CUES.json                          where each kit sound really landed (cross-correlation)

sync: CUES.json = [{"file": kit wav, "t": expected peak time on the film, "peak_s": the sound's own peak time}].
For each cue the kit file is cross-correlated with the mix in a +-0.4 s window around where it should start; the
measured landing = best start + peak_s. A weak match (normalised correlation under 0.3) is reported, never passed.
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

HOME = Path.home()
# loudness helpers (common.py) come from the real-sfx skill's scripts; set REAL_SFX_DIR if it lives elsewhere
sys.path.insert(0, str(Path(os.environ.get('REAL_SFX_DIR', HOME / '.claude/skills/real-sfx-full')) / 'scripts'))

_ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
_TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split()


def _num(n):
    if n < 20:
        return [_ONES[n]]
    if n < 100:
        return [_TENS[n // 10 - 2]] + ([_ONES[n % 10]] if n % 10 else [])
    return [_ONES[n // 100], 'hundred'] + (_num(n % 100) if n % 100 else [])


def norm_en(text):
    """Lowercase word list without punctuation; whole numbers 0-999 spelled out (so "7" and "seven" match)."""
    out = []
    for w in re.findall(r"[a-z0-9']+", text.lower().replace('-', ' ')):
        w = w.strip("'")
        if w.isdigit() and int(w) < 1000:
            out += _num(int(w))
        elif w:
            out.append(w)
    return out


def decode(path, rate=16000):
    import numpy as np
    p = subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-i', str(path), '-vn', '-ac', '1', '-ar', str(rate), '-f', 'f32le', '-'],
                       capture_output=True)
    return np.frombuffer(p.stdout, dtype=np.float32).copy()


def transcribe(path, model):
    import numpy as np
    from faster_whisper import WhisperModel
    m = WhisperModel(model, device='cpu', compute_type='int8')
    y = decode(path)
    pad = np.zeros(int(.6 * 16000), dtype=np.float32)       # pad 0.6 s each side: short lines are misheard without it
    segs, _ = m.transcribe(np.concatenate([pad, y, pad]), beam_size=5, language='en', word_timestamps=True)
    segs = list(segs)
    words = [{'w': w.word.strip(), 'start': round(max(0.0, w.start - .6), 3), 'end': round(max(0.0, w.end - .6), 3)}
             for s in segs for w in s.words]
    return ' '.join(s.text.strip() for s in segs), words


def main():
    a = sys.argv[1:]
    model = a[a.index('--model') + 1] if '--model' in a else os.environ.get('WHISPER_MODEL', 'base.en')
    cmd = a[0]
    if cmd == 'words':
        import numpy as np
        text, words = transcribe(a[1], model)
        # Whisper's word starts drift by 100 ms or more. Each word that starts a phrase (first word, or after 0.15 s of
        # gap) is snapped to the speech onset: the first 10 ms window within 0.25 s before its start that comes within
        # 30 dB of the file's loudest 10 ms window. Captions lead from these onsets.
        y = decode(a[1]); w = 160
        lv = 20 * np.log10(np.sqrt(np.mean(y[: len(y) // w * w].reshape(-1, w) ** 2, axis=1)) + 1e-9)
        floor = lv.max() - 30
        for i, wd in enumerate(words):
            wd['start_asr'] = wd['start']
            if i and wd['start'] - words[i - 1]['end'] < 0.15:
                continue
            lo = max(0, int((wd['start'] - 0.25) * 100)) if i == 0 else max(int(words[i - 1]['end'] * 100), int((wd['start'] - 0.25) * 100))
            hit = next((k for k in range(lo, min(len(lv), int(wd['end'] * 100))) if lv[k] >= floor), None)
            if hit is not None:
                wd['start'] = round(hit / 100, 3)
        Path(a[2]).write_text(json.dumps({'text': text, 'model': model, 'words': words}, indent=1), encoding='utf-8')
        print(json.dumps({'words': len(words), 'text': text}))
    elif cmd == 'asr':
        import difflib
        text, words = transcribe(a[1], model)
        want, got = norm_en(a[2]), norm_en(text)
        ops = [o for o in difflib.SequenceMatcher(None, want, got).get_opcodes() if o[0] != 'equal']
        diffs = [{'op': o, 'want': ' '.join(want[i1:i2]), 'got': ' '.join(got[j1:j2])} for o, i1, i2, j1, j2 in ops]
        print(json.dumps({'text': text, 'match': not diffs, 'diffs': diffs, 'words': words, 'model': model}))
    elif cmd == 'loud':
        from common import measure_loudness
        print(json.dumps(measure_loudness(a[1])))
    elif cmd == 'levels':
        from common import window_levels
        ms = int(a[a.index('--ms') + 1]) if '--ms' in a else 100
        print(json.dumps({'ms': ms, 'db': [round(x, 1) for x in window_levels(a[1], ms=ms)]}))
    elif cmd == 'sync':
        import numpy as np
        rate = 16000
        mix = decode(a[1], rate)
        out = []
        cues = json.loads(Path(a[2]).read_text(encoding='utf-8'))
        for c in cues:
            snd = decode(c['file'], rate)
            snd = snd[: int(rate * min(len(snd) / rate, c.get('len') or c['peak_s'] + 0.25))]   # the attack and peak carry the timing
            start0 = c['t'] - c['peak_s']
            # search +-0.4 s, but less than half-way to the next cue of the same sound: ticks 100 ms apart would
            # otherwise each lock onto whichever copy correlates best. ponytail: an error larger than that half-gap reads
            # as a smaller one; repeats that close cannot be told apart by correlation anyway.
            gap = min([abs(o['t'] - c['t']) for o in cues if o is not c and o['file'] == c['file']] + [1.0])
            win = min(0.4, 0.5 * gap)
            lo, hi = int((start0 - win) * rate), int((start0 + win) * rate)
            lo_c = max(0, lo)
            seg = mix[lo_c: hi + len(snd)]
            if len(seg) < len(snd) or not np.any(snd):
                out.append({**c, 'measured': None, 'corr': 0.0}); continue
            num = np.correlate(seg, snd, mode='valid')
            e = np.sqrt(np.convolve(seg * seg, np.ones(len(snd)), mode='valid')) * np.sqrt(np.sum(snd * snd)) + 1e-12
            ncc = num / e
            k = int(np.argmax(ncc))
            out.append({**c, 'measured': round((lo_c + k) / rate + c['peak_s'], 4), 'corr': round(float(ncc[k]), 3)})
        print(json.dumps(out))
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
