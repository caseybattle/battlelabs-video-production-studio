"""Word timings for a clip: python words.py audio.wav out.json   (free, runs on this computer)"""
import json, sys, wave
try:
    import numpy as np
    from faster_whisper import WhisperModel
except ImportError:
    sys.exit("Install the listener once: pip install faster-whisper")
w = wave.open(sys.argv[1])                              # 48 kHz 16-bit from the film tool; Whisper wants 16 kHz mono
x = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, w.getnchannels()).mean(1).astype(np.float32) / 32768
x = x[: len(x) // 3 * 3].reshape(-1, 3).mean(1)
segs, _ = WhisperModel("small.en", compute_type="int8").transcribe(x, word_timestamps=True, vad_filter=True)
out = [[round(float(w.start), 2), round(float(w.end), 2), w.word.strip()] for s in segs for w in s.words]
json.dump(out, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False)
print(len(out), "words")
