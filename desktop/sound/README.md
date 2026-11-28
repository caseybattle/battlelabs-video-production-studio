# Motion Foundry sound

Find, measure, make and place sound from inside the app. Nobody has listened to anything these tools return: they
report measurements and metadata, and say what a person should listen to.

## Commands

Run from the repo root. Each prints JSON; exit 0 ok, 1 failed, 2 bad arguments.

```
npx electron . --sound-kit [--source engine|uisfx|library] [--role hit] [--refresh] [--out kit.json]
npx electron . --sound-search "keyboard typing" [--license cc0] [--category sound_effect] [--duration shortest] [--page-size 20]
npx electron . --sound-fetch <openverse id or link> --out desktop/sound/library/openverse [--role click] [--max-mb 2]
npx electron . --sound-measure <file> [--start 3.4 --end 4.3] [--full]
npx electron . --sound-render riser/tension --out desktop/sound/library/rendered/riser-tension.wav [--seed n --dur s --apex s --pitch E5 --peak -1]
npx electron . --sound-compare <a.wav> --with <b.wav> [--query "words"]
npx electron . --sound-mix <cues.json> --out <base>
npx electron . --finish --plate <dir> [--layer <dir>] [--audio <wav>] --out <base>     (desktop/finish.mjs)
npx electron . --studio <spec.yaml> --stage stills|preview|final [--look id]            (looks/studio.mjs)
```

- `--finish` and `--studio` are pass-throughs: everything after the flag goes to the tool, which runs under the
  system `node` (set `MF_NODE` to choose another). A missing tool or a missing Node gives a one-line error.
- `--sound-fetch` with a full `https://` link: put the link **last**. Electron refuses to start (exit 127, no
  message) when any argument follows a URL. An id, or `openverse.org/audio/<id>` without `https://`, can sit anywhere.
- `--duration` is Openverse's length filter: `shortest` (under 30 s), `short` (30 s to 4 min), `medium`, `long`.
- The first `--sound-kit` measures all 936 uisfx files (about 80 s, one ffmpeg at a time); after that it reads
  `.kit-cache.json` and takes about 3 s.

## Files

| File | What |
| --- | --- |
| `kit.mjs` | the catalogue: engine kit + uisfx + `library/`, each with id, role, licence, file, measured peak time and loudness |
| `openverse.mjs` | `search`, `resolve`, `fetch` against `https://api.openverse.org/v1/audio/` (no key, User-Agent `motion-foundry/0.1`, one retry on HTTP 429) |
| `earshot.mjs` | `measure`, `render`, `compare`, `list`: wraps the earshot CLI in `~/earshot/.venv` (`EARSHOT_PY` overrides) |
| `cue.mjs` | `mix(cues.json, base)`: peaks on cue times, duck under the voice, mix + stems at a target LUFS and true-peak ceiling. The cue format is in its header |
| `dsp.mjs` | decode, WAV writer, peak and loudness measurement, filters (ffmpeg only, no npm packages) |
| `library/openverse/` | fetched clips, one folder each (`*.source.mp3` as downloaded, `*.wav` at 48 kHz), and `CREDITS.json` |
| `library/rendered/` | earshot renders and `RENDERS.json` (recipe, options, date) |
| `proof/` | the proof-shot remix `golden01_mix_r3.wav`, its stems, report and spectrograms, and `catalogue.json` |

Catalogue ids: engine sounds by name (`hit-deep`), `uisfx:<pack>/<cue>` (`uisfx:soft/select`), `library:<file name>`.
The three Pixabay entries of the engine kit (`whoosh-air`, `hit-bass`, `riser-build`) have no files in this copy and
are listed as `available: false`; a cue that names one fails with that reason.

## Licence rules

- Only `cc0`, `pdm`, `by` and `by-sa` are accepted, matched exactly (`by-nc`, `by-nd` and the rest are refused), in
  the search and again at download. `by` and `by-sa` are refused unless the record carries an attribution text;
  `CREDITS.json` keeps it with `attribution_required: true`, and it must go in the film's credits.
- A bare media link is refused: only an Openverse id or Openverse link has a licence record.
- Each download is capped (2 MB unless `--max-mb`), checked on the bytes received.
- `CREDITS.json` records title, creator, licence, licence URL, landing URL, Openverse id and the measurements.
  The licence is what Openverse reports. Before shipping a film, open the landing page and read it there.
- A WAV in `library/` that no `CREDITS.json` or `RENDERS.json` names is listed with licence `unknown`: do not ship it.
- earshot renders are our own output (earshot's code is MIT). uisfx audio is CC0 and synthesised.

## How the mixer places and levels

- One peak definition everywhere: the centre of the loudest 20 ms window. It is the definition behind the engine
  kit's `peak_s`; this module's measurement gives the same `peak_s` as `kit.json` on 37 of the 40 engine files
  present (`leaves-glass`, `vault-dial` and `cuffs-lock`, recordings with several near-equal hits, differ by 0.02 to
  0.08 s). A sound's peak lands on its cue time. A slice cut from a recording lands on its own hit.
- Bed and effects duck under the voice per cue: `duck_db: [in the voice band, outside it]`, default `[-30, -1.5]`
  between 220 Hz and 5.6 kHz, as the proof shot's first build did.
- Master: gain to the target (default -14 LUFS), look-ahead limiter, measured with ffmpeg's EBU R128 meter, ceiling
  lowered until the true peak is under the target (default -1 dBTP). Stems get the same gain curve and sum to the mix.
- Nothing is time-stretched. The mixer refuses to write over one of its inputs.
- A voice is a finished file: the mixer does not edit or process speech.

## What earshot can and cannot tell you

Installed as a local clone of earshot (clone at commit 7a7f7c5, 2026-11-20, earshot 1.0.0) with its own `.venv`
(1.4 GB) and model cache `.cache` (1.1 GB: `laion/larger_clap_general` and `MIT/ast-finetuned-audioset-10-10-0.4593`).
No MCP server is registered. The `mcp` extra is not installed (pip fails on it with a broken download on this PC);
nothing here needs it.

It can:
- measure exactly: LUFS, true peak, RMS, noise floor, attack and decay, peak time, brightness, energy per band
  (`--sound-measure`, no model loaded, about 2 s);
- render the code-made bank the engine kit was built from (`--sound-render`, no model; `riser/tension` rendered here
  is sample-for-sample the kit's `riser-tension.wav`);
- say how two files differ in measured terms and whether its listening model hears them as the same kind of sound
  (`--sound-compare`; loads the models, about a minute of CPU).

It cannot:
- judge taste: whether a sound is good, fits the picture or suits the story. A person decides that by listening;
- check a licence, where a sound came from, or whether a "recording" really is one (its real-or-synthesised verdict
  is evidence, not proof);
- understand speech (it can tell there is speech, not what is said);
- hear fine detail in a dense mix: its tags blur on mixed material, its tagger hears only up to 8 kHz, and very
  short clicks read poorly.

So: quote its numbers, never "sounds good".
