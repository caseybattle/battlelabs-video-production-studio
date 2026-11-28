# Changes in this copy of the engine

This is the Battle Labs video-studio engine as vendored into Motion Foundry on 2026-11-27, prepared for public release.
Each code change is marked `[MF patch N]` in the source and does nothing unless its environment variable is set or the
sound kit is missing.

| # | File | Change |
|---|---|---|
| 1 | `assets.mjs` `loadLedger` | `VS_ASSETS`: extra ledger files (`;` separated) merged over `assets.json` for a run; their paths are relative to the ledger file |
| 2 | `build.mjs` `compile` | `VS_FONTS_DIR`: when every `google` font of the look exists there as `<family-slug>-<weight>-<style>.woff2`, the faces are copied into the project and declared with `@font-face` instead of the Google Fonts link. HyperFrames itself still fetches fonts it does not bundle into `~/.cache/hyperframes/fonts` |
| 3 | `build.mjs` `main`, `mixAudio` | no `sfx/kit.json`, no real-sfx `mix.py`, or `VS_NO_SOUND=1`: sound cues are dropped with a warning and the export stays silent instead of the build failing |

For the public release:

- Machine paths became settings: `BLENDER_EXE` (default `blender` on the PATH), `REAL_SFX_DIR` (the real-sfx skill
  that holds `mix.py` and the loudness helpers; default `~/.claude/skills/real-sfx-full`) and `WORD_POP_HTML` (optional
  word list for `blender/scenes/wp_tiles.py`).
- `qa/audio.py` normalises ASR text itself instead of importing a third-party helper.
- `assets.json` holds only the files that ship here. Client, commercial-footage and private project entries were
  removed, together with the Blender scenes and media that belonged to them.
- `sfx/sources/` (raw downloads) is not included; the trimmed kit files in `sfx/files/` are. The three Pixabay entries
  of the kit have no files.
- Build output (`out/`, `blender/.work/`) and `node_modules/` are not included: run `npm install` here once.
