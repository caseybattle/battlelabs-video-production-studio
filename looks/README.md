# looks: the reusable look system

"Make it one time and you don't have to keep making it." A look is authored once; every later video is one short
`spec.yaml` that names a look, blocks, camera moves and asset ids.

The engine is Battle Labs' video-studio (HyperFrames + GSAP), vendored at
`vendor-engines/video-studio-2026-11-27/video-studio/` with three small portability patches (see `MF-PATCHES.md`
there). `looks/studio.mjs` is the entry to it, and the app runs it with `--studio`.

## Set up (once)

Needs Node 22.12 or newer and ffmpeg on the PATH (HyperFrames 0.9.69 will not run on older Node).

```
npm install --prefix vendor-engines/video-studio-2026-11-27/video-studio
```

## Commands (run from the repo root)

```
node looks/studio.mjs --list                                                  # looks, blocks, moves
node looks/studio.mjs <spec.yaml> --stage stills                              # one graded still per shot + contact.jpg
node looks/studio.mjs <spec.yaml> --stage preview                             # half-res graded MP4
node looks/studio.mjs <spec.yaml> --stage final                               # full-res graded MP4
node looks/studio.mjs <spec.yaml> --stage stills --look noir-gold             # same spec, another look
node looks/studio.mjs <spec.yaml> --stage preview --no-sound                  # skip the sound mix
node looks/studio.mjs --plate <png|mp4> --id <asset-id> --ledger <dir>/assets.json   # register a plate for a spec
```

From the app: `npx electron . --studio <spec.yaml> --stage stills` (same arguments). Electron embeds an older Node, so
the app hands the job to the system `node`; set `MF_NODE` to use another Node 22.12+ executable.

Try it on the shipped examples:

```
node looks/studio.mjs vendor-engines/video-studio-2026-11-27/video-studio/examples/smoke/spec.yaml --stage stills
node looks/studio.mjs looks/studio/golden-plate/spec.yaml --stage stills
```

Output lands beside the spec in `out/<look>/` (`stills/`, `contact.jpg`, `preview.mp4`, `final.mp4`, `project/`).
Edit the spec, never the compiled project. The spec format, every block and its vars, the picture layers and the QA
checks are documented in the engine's own `README.md` and `CONTRACT.md`.

Available: 6 looks (`cream-reel`, `heat-synthwave`, `heat-broadcast`, `noir-gold`, `clean-explainer`,
`word-pop-candy`), 42 blocks, 16 camera moves and transitions.

## Settings

Only `looks/studio.config.json`:

| Key | Meaning |
|---|---|
| `engine` | folder of the vendored engine |
| `assets` | extra asset ledgers merged over the engine's `assets.json` for a run (`VS_ASSETS`) |
| `fontsDir` | optional local woff2 files that replace the look's Google Fonts link (`VS_FONTS_DIR`), named `<family-slug>-<weight>-<style>.woff2`. None ship here, so a first run fetches the looks' fonts (all SIL OFL) from Google Fonts and HyperFrames caches faces in `~/.cache/hyperframes/fonts`: a cold machine needs network once |
| `blender` | Blender executable for the engine's `blender/make.mjs` (`BLENDER_EXE`); empty means `blender` on the PATH |
| `sound` | `auto`: silent export when the sound mixer is absent; `off`: always silent |
| `node` | optional Node 22.12+ executable used when `studio.mjs` itself runs under an older Node |

A ledger named `assets.json` or `assets.local.json` beside a spec is merged automatically, so a production keeps its
own assets with paths relative to itself. Nothing in the engine's ledger has to be edited.

## Sound

The engine's sound kit (`sfx/kit.json` and `sfx/files/`) ships: code-made sounds and CC0 field recordings, each with
its source and licence in `kit.json`. The mixer that places them (real-sfx `mix.py`) is a separate tool and is not
included; without it, `sound: auto` renders silent exports with a warning. Set `REAL_SFX_DIR` to the folder that holds
`scripts/mix.py` if you have it. The app's own sound tools (`--sound-kit`, `--sound-mix`) read the same kit.

## How the three layers fit

| Layer | Where | What it is for | Command |
|---|---|---|---|
| 2D design | this folder + `vendor-engines/` | type, cards, captions, transitions, grade, from a `spec.yaml` and a named look | `node looks/studio.mjs <spec.yaml> --stage ...` |
| HTML capture | `desktop/htmlcap.js` | any hand-written HTML/GSAP composition to RGBA frames with real alpha, for compositing over a plate in `desktop/finish.mjs` | `npx electron . --html <comp.html> --out <dir>` |
| 3D plate | `desktop/blender/` | lit Cycles plates: real objects, one motivated light, lens behaviour | `npx electron . --blender <shot.json>` |

The join between 3D and 2D is the spec field `content.plate`: an image or video asset that the engine cover-fits as the
back layer of a shot (depth 0.2), under the look's blocks and burnt-in captions. So a Blender plate becomes the
background of a designed shot in two steps:

```
node looks/studio.mjs --plate my-film/plate.png --id my-plate --ledger my-film/assets.json
# then in my-film/spec.yaml:   content: { plate: my-plate, block: headline-build, vars: { say: "..." } }
node looks/studio.mjs my-film/spec.yaml --stage stills
```

A plate with a depth pass (`content.depth`, near = white) is split into far, mid and near layers and every camera move
parallaxes them. A video plate works the same way (register the MP4; clips shorter than the shot loop).

Framing rule for plates: on a 9:16 reel the engine keeps its word-box captions at about 55 to 64 percent of the height
and blocks between 14 and about 54 percent. The plate's subject should sit below about 65 percent or the captions land
on it. `studio/golden-plate` reframes its plate by 1.25x for that reason; a plate rendered for this use should be framed
that way in camera instead.

## Worked example

`looks/studio/golden-plate/spec.yaml`: cream-reel type, a chip row and word-box captions over two Blender plates of the
same desk before and after "one line changes". The captions come from `media/vo.words.json`. The original voice take is
not included; record your own reading of the script to `media/vo.wav` for a mixed preview or final, or add
`--no-sound`. Finished frames are in `studio/proof/`.

## What is not here

- Media for most engine examples: the `examples/layers/` Blender plates (make them with the engine's
  `blender/make.mjs`) and the `examples/audio/` media (`node examples/audio/make-media.mjs` makes them, using edge-tts
  and faster-whisper).
- The sound mixer (see Sound) and local font files (see Settings).
- QA (`qa.mjs`) needs python packages (faster-whisper, numpy) and the mixer's loudness helpers for its audio checks.
