# video-studio

Battle Labs' studio layer on HyperFrames: a video is one short `spec.yaml` that names presets and asset ids; `build.mjs` compiles it into a HyperFrames project and renders it. HyperFrames is pinned at 0.9.69 in `package.json` (run it as `npx hyperframes` from this folder). Needs Node 22.12 or newer and ffmpeg on the PATH.

## Commands

```
npm install                                                   # once
node build.mjs <spec.yaml> --stage stills                     # one graded still per shot + contact.jpg
node build.mjs <spec.yaml> --stage preview                    # half-res graded MP4
node build.mjs <spec.yaml> --stage final                      # full-res graded MP4
node build.mjs <spec.yaml> --stage stills --look noir-gold    # try another look without editing the spec
node assets.mjs add <id> <file> --source "..." --licence "..." [--prompt "..."]   # register an asset (ffprobe fills duration/fps)
node assets.mjs list
node luts/gen-luts.mjs                                        # regenerate every .cube from its params
node build.mjs examples/bad/spec.yaml --stage stills          # must FAIL: checks the validator still rejects bad specs
node sfx/kit.mjs                                              # rebuild the SFX kit and re-measure every peak time
node qa.mjs <spec.yaml> [--look <id>]                         # run the spec's qa: checks -> out/<look>/REVIEW.md (exit 1 on any P0)
node examples/qa-bad/run.mjs                                  # must report "fails as expected" for every bad case
node examples/audio/make-media.mjs                            # regenerate the audio example's bed, VO and word timestamps
```

Output goes beside the spec: `out/<look>/project/` (the compiled HyperFrames project; open it with `npx hyperframes preview out/<look>/project` to inspect), `out/<look>/stills/`, `contact.jpg`, `preview.mp4`, `final.mp4`, `timeline.json` (caption timing and resolved sound cues, for QA), `audio-<stage>/` (mix.py's cue sheet, SFX track and report), `REVIEW.md`. Edit the spec, never the compiled project.

## Picture layers

Paint order inside a shot, back to front: backdrop, plate, hero, overlays, blocks, `above_text` overlays; then transitions, then burnt-in captions (always on top).

- `content.plate`: image or video, cover-fitted, depth 0.2. `content.depth`: a depth image (near = white, as `blender/make.mjs --depth` writes) for a **still** plate; the build splits the plate into far / mid / near PNG layers (depths 0.2 / 0.45 / 0.7) at the depth's natural breaks (3-class Otsu), fills each layer's hole by a normalised blur so nearer layers can slide, and every camera move parallaxes them.
- `content.hero`: alpha clip (VP9 WebM, yuva420p) or image above the plate, contain-fitted, depth 0.6. A shot can be just a plate, a hero, a block, or any mix.
- `shots[].overlays: [{ asset, blend: screen|normal, opacity, above_text }]` (max 4): screen (default) for light on black (dust, bokeh, leaks, steam), normal for alpha clips.
- Looping: a clip shorter than its shot gets `<video loop>` (HyperFrames wraps media time; without it the last frame holds). A clip whose last frame doesn't match its first (PSNR < 40 dB) is first rebuilt as a ping-pong so the wrap never jumps.
- Examples: `examples/layers/{hero,overlay,depth,loop,wide}`; `examples/layers/bad-kinds` must fail (wrong asset kinds).

## Sound

- `shots[].sound: [id@offset]` or `id@offset@gain_db`: `id` is a `sfx/kit.json` sound; its **measured peak** lands `offset` s after the shot starts, `gain_db` (optional) trims it against its role level (a `loop` sound starts there and loops to the shot end). A cue whose sound would start before 0 s fails the build.
- `audio.music` and `audio.vo` are `assets.json` ids; `audio.vo.at_s` places the VO, `audio.vo.script` is what it says (QA checks the export against it), `audio.vo.words` (a word-timestamp JSON asset, `qa/audio.py words` writes one) burns in captions (`blocks/captions.mjs`, 0.3-0.5 s ahead of the words, inside the TikTok/Shorts/Reels clear band).
- The mix is real-sfx `mix.py` (`~/.claude/skills/real-sfx-full/scripts`, or `$REAL_SFX_DIR/scripts`; not included here, so without it exports are silent): peaks on cue times, music ducked under the VO (music trim -6 dB unless `audio.music.gain_db` sets it), master gained to `audio.loudness.lufs` (default -14) with the `true_peak` ceiling (default -1 dBTP) held after the AAC encode. Then muxed into `preview.mp4` / `final.mp4`.
- Kit: 16 sounds from earshot's sound bank (rendered by code), uisfx (CC0, also synthesised), CC0 field recordings from Freesound (`made: recorded`, each page listed in `kit.json`), a code-made room tone and the Word Pop sonic pop (`wordpop-pop`: the game's found-word sound, rendered offline). Three entries (`whoosh-air`, `hit-bass`, `riser-build`) are Pixabay files that may not be redistributed: they stay listed in `kit.json` but have no files in this copy, so a spec must not cue them. `peak_s` comes only from `sfx/peaks.py` (real-sfx's analyser, the same point mix.py anchors on).

## Reel kit (9:16 social reels)

Parts for coded social reels: cream stage, one accent, four type voices, word-by-word captions, zoom-through cuts, a mascot perched on the cards. Worked example: `looks/studio/golden-plate/spec.yaml` at the repo root (cream-reel over a Blender plate). All code is original; registry items named in block headers were technique references only.

- **Look `cream-reel`**: cream ground `#F4EBE1`, ink `#1F1A17`, accent vermilion `#CC2200`, peach glow blobs (`backdrop.blob_opacity` 0.72) and a peach top-right glow (`backdrop.corner_glow`), faint dot grid (`backdrop.dots`; all three drawn by `build.mjs`, gated on the look), light grain + paper texture (post pass), LUT `clean-neutral-01`. Fonts (all SIL OFL): `display` Inter 900 at `tracking` -0.045em (headlines, captions), `accent` Instrument Serif italic (accent words), `mono` JetBrains Mono (chips, code, kicker), `hand` Caveat 600 (notes). The look format takes extra font roles (`accent`, `mono`, `hand`; blocks fall back to display/body when a look lacks them) and per-font `style`, `tracking`, `fallback`, `google`. Instrument Serif and Caveat are not HyperFrames-bundled: a font with `google` gets a Google Fonts `<link>` in every composition (HyperFrames' lint accepts a family only when its own file declares it) and the HyperFrames compiler embeds the faces at render time (network on the first render, then cached in `~/.cache/hyperframes/fonts`).
- **Captions `word-box`** (selected by the look: `"captions": { "style": "word-box" }`; other looks keep the dark pill): 1-3 words a group, bold display face on the ground, the group fades in dark warm grey 0.3-0.5 s early, each word lands (grey -> ink, small spring) on its spoken onset (a key word switches to white text in the filled accent box in one frame: no colour crossfade, so it never passes through the box colour); a group breaks at sentence ends, pauses, commas/semicolons/colons and at every shot cut, so a caption never straddles two cards; key words sit in an accent rounded box with white text (pale box with accent text until spoken), neighbouring key words share a box. Key words: `audio.vo.keywords: [word, ...]` (case-insensitive, punctuation ignored); none given -> each group's longest word of 4+ letters. Band at ~55-64% of the height; on a `reels` or `shorts` film it centres on the frame (12% sides), otherwise (TikTok in the zone set) it keeps the left-of-centre box TikTok's lower band needs.
- **Extra blocks per shot**: `shots[].extras: [{ block, vars }]` (max 4) lay out in the same safe box as the content block, prefix `<shot>-e<k>`; use them for the mascot, chips, a hand note or a counter beside the main block.
- **Transition `blur-zoom`** (`exit: blur-zoom`): the stage (ground, glows, dots, plates) rushes forward under a growing blur and a light ground-colour wash; the next shot's stage opens pushed in and blurred and settles. The blocks ride the blur but not the push (their safe box takes the opposite z about the frame centre, so they never grow past the safe zone) and only dip to 0.65 opacity. The incoming shot's blocks start `lead_s` (0.45 s) into their entrance, so the hero is there on the cut. The out side eases `sine.in` (token `ease-in-sine`), not expo, so a large card has no 2-frame scale jump before the cut. Params `window_s 0.3, in_s 0.45, z_out 300, z_in 260, blur_px 14, wash 0.25, fade 0.65`; `lead_s` on the move (build.mjs honours `lead_s` on any transition).
- **Edge rule and camera**: `safeBox` never lets a block within 6% of the left or right edge (Shorts' own zone allows 4.4%). Kit blocks set `camSafe: true`: build.mjs lays them out in the part of the safe box that stays inside it through the shot's camera move (end scale about the frame centre, plus rise and drift), so a 1.08 dolly never carries them over the edge. Full-width heroes: use `drift-hold`; on `dolly-in-slow` they come out ~8% narrower.
- **Motion between beats**: every kit block keeps moving after its entrance (pictures push in, cards and rows float, pulses walk chips, values and tiles, the caret blinks, arrows nudge, the mascot sways), so no stretch over 0.5 s has only the camera moving. Helpers in `blocks/_lib/reel.mjs`: `drift`, `kenBurns`, `pulse`.
- **Perch**: `counter-pill`, `card-fan` (centre card), `terminal-card` (preview card, else the window), `strike-tag` (media card) and `receipt-card` take `perch` (asset), `perch_size` (160 px at 1080), `perch_corner` top-right|top-left, `perch_at` (0.5), `perch_hop` (-1 = none): a mascot sits on the card's top corner, pops in, sways, hops once. The block reserves room above the card for it.
- **Spec text glyphs**: spec text may not contain `< > { }`. In `terminal-card` lines/prompt and `strike-tag` text write `‹ ›` for `< >` and `⦃ ⦄` for `{ }`; they print as the real characters. Avoid `name.html` followed by a space (the path rule rejects it).
- **First frame**: a cream frame with only a headline fails qa hook-check (luma spread under 25, little motion). Open on something with mass: `media-card` with `enter: none` (full size from frame 0, the smoke's opening), product footage or the dark terminal.
- **Platform**: use `platform: reels` for Instagram/Facebook reels: a centred stage 6%-94% wide, 14% from the top, clear of the bottom 35% (the action rail and caption area sit below it). With a VO, a shot whose time holds a caption ends its box above the caption band (~54%); shots with no caption keep the full 14-65% band, so blocks sit lower and fill the frame. These are HyperFrames' Reels zone numbers, which qa safe-zone checks, so the stage top cannot go higher than 14% without failing QA. `shorts` (6% left after the clamp, 82% right edge) and `tiktok` still work.

| Block | Vars (default) |
|---|---|
| `media-card` | `media`* (asset, image or video clip at least the shot's length), `aspect` 9:16\|4:5\|1:1\|4:3\|16:9 (4:5), `width` share of the box (1 = ~88% of a reels frame), `enter` none\|rise (rise; none = full size from frame 0), `at` (0.05), `label` (dark corner tag, `*accent*`), `label_at` (0.3), perch vars. One large framed clip or picture in a white rounded card; replaces pre-rendered alpha webm cards `align` center\|top\|bottom (center) and `offset_y` (0, px at 1080, + = down) place the card in the box (2026-11-23). |
| `headline-build` | `say`* (`*accent words*`, `\|` = line break), `kicker` ('', bold ink caps), `backing` none\|card (none; card = white rounded card, for headlines over gameplay), `position` upper\|center\|lower (upper), `size` h1\|display\|h2 (h1), `at` (0.15), `pace` s/word (0.2) |
| `chip-row` | `chips`* ("a \| *b* \| c", max 4; a `*run*` sits in a small accent box), `layout` row\|stack, `position` (bottom; top-left, top, top-right, center, bottom-left, bottom, bottom-right), `at` (0.3), `gap_s` (0.14) |
| `counter-pill` | `value`*, `from` (0), `decimals` (0), `prefix`, `suffix`, `unit` (italic serif), `tag` (small pill), `confetti` (false), `position` (top), `at` (0.15), `roll_s` (0.9), perch vars `confetti_size` (1, scales the bits and their spread), `confetti_colors` ("#hex \| #hex"; default accent, a glow, ink, a glow). |
| `card-fan` | `img1`..`img7` (assets, image or video), `count` (5, when no images), `labels` ("a \| b"), `tilt` deg (16), `position` (center), `height` (1; share of the box height the fan may use, e.g. 0.74 leaves room for a headline extra), `enter` rise\|stack (rise; stack = opaque stack on frame 0 that fans out), `at` (0.2), perch vars. The fan is sized from its real extent (tilt overhang included) |
| `thumb-wall` | `t1`..`t8` (assets), `views` ("1.2K \| 980 \| ..."), `badge_icon` play\|none (play), `hero` (0 = none, 1-8), `hero_at` (2.3), `room` none\|top (top keeps a counter-pill's height free), `tiles` "8"\|"4" (8; "4" = a 2 x 2 wall of t1..t4, tiles large enough to read on a phone), `at` (0.15). Tiles always span the width `lift` (1.05: the scale each tile reaches as the pulse walks the wall, capped 1.3). |
| `terminal-card` | `prompt`*, `lines` ("code \| code", max 14), `title` (terminal), `path`, `cps` (70; the schedule is squeezed to end by 75% of the shot), `size` m\|l\|fill (m: code capped at 30 px per 1080; l 44 px; fill = largest that fits the box, up to 64 px, for 2-3 line terminals; the width left of a preview card still limits it), `at` (0.2), `preview` (false), `preview_title` (`*accent*`), `preview_media` (asset), `preview_tag`, `note` (handwritten note above the window, 12 px gap), `note_arrow` (down-right), perch vars. Code size fits width and height | The code and the outlined prompt row are fitted to end short of the preview card (gutter counted). `preview_place` right|below (right; below = the card sits under the window, overlapping its lower edge), `edit_line`/`edit_text`/`edit_at` (a highlight sweeps one code line and retypes it), `flash_at` (the preview flashes and pops).
| `strike-tag` | `old`*, `new`* (`*accent*`, `‹/›`), `media` (asset: tag rides a media card), `position` (center, when no media), `at` strike time (1.4), perch vars (media mode). **Minimum shot ~4.5 s** for 8-10 character tags: qa readcheck wants each tag on screen chars/15 + 1.5 s, so set `at` to about old-tag chars/15 + 1.3 and the shot to about `at` + 0.6 + new-tag chars/15 + 1.6 (the smoke: 9 + 8 chars, `at` 1.85, 4.7 s). In a shorter shot use `headline-build` or two shots |
| `hand-note` | `text`*, `arrow` down\|down-left\|down-right\|left\|right\|up\|none (down), `position` (top-left), `tilt` (-4), `at` (0.3) |
| `receipt-card` | `labels`* + `values`* ("a \| b", same count, max 5; values take `*accent*`), `title`, `badge`, `good` (row 1-5 shown green, 0 none), `position` (center), `at` (0.2), `pace` (0.15), perch vars `punch_at` (-1 = off) and `punch_scale` (1.35): the `good` value scales up and flashes with a glow at that time. |
| `mascot` | `sprite` (asset; default: built-in vector ink-monitor critter in the look's ink, surface and one accent dot; the red pixel flask was retired 2026-11-23), `corner` (top-right), `size` px at 1080 (84), `at` (0.2), `hops` (2), `react_at` (-1 = none), `flip` (false), `pixel` (true; false draws a painted sprite smoothly) `blink_at` (-1: a quick squash-blink), `tilt_at` (-1: a head tilt held ~0.5 s), `tilt_deg` (14). |

Numbers already handled elsewhere: a plain big count-up is `stat-count` (counter-pill shares its formatter). Counter-pill marks its rolling number `data-final`; `qa/texts.mjs` reads such a span as its landed value, so a roll is one readcheck piece, not one per frame. Every kit text size goes through a 28 px floor (HyperFrames `text_below_floor`); camera headroom comes from `camSafe` (above), not from per-block padding. Timing: qa readcheck wants each text on screen chars/15 + 1.5 s, so reel shots that carry text run ~3-3.6 s. The smoke's content is Word Pop's own art (`examples/reel-kit/media/`, ledger ids `kit-wp-*`); every number in it is true of the game.

## QA (`qa.mjs`)

A check that crashes (the text sampler's browser dying, a decoder error) is reported as a P0 `check <id> crashed` and QA exits 1: it is never turned into skips or a pile of findings. The spec's `qa:` list picks checks (no list = all). Notes read `P? t=m:ss.s · where · problem → change (check)`. P0 = cannot ship (policy, clipping, black frame 0, missing captions on speech, lint/runtime errors); P1 = a measured rule broken; P2 = advisory. A check that cannot run says `skipped: reason`.

| Check | What it does |
|---|---|
| `hf-check` (`overflow`, `contrast`, `lint`) | `hyperframes check --json`: lint, runtime, layout/overflow, motion, WCAG contrast, craft (`first_frame_empty`, `line_unread`, ...) |
| `safe-zone` | the same run's `outside_safe_zone` for `output.platform` (shorts / tiktok / reels; standard title-safe for meta-feed and youtube; Meta's Ads Manager overlay is not available offline) |
| `side-edge` | 9:16 only: per frame of the export, in the middle band (30-58% of the height), no content (cards, pictures, text) within 6% of the left or right edge; transition frames skipped (`qa/edges.py`, from the Word Pop helper's checker). Catches what safe-zone cannot see: a picture escaping its card, a dolly adding to a full-width card |
| `snapshots` | `hyperframes snapshot --review`: scene sheet, cut strips, phone sheet (for the reviewer) |
| `readcheck` | reading-time rule (chars/15 + 1.5 s) on text boxes read from the compiled project's DOM every frame (`qa/texts.mjs`) |
| `cue-sync` | each kit sound cross-correlated against mix.py's SFX track: peak vs spec cue, P1 above 2 frames; plus the SFX layer's lag in the export |
| `asr` | faster-whisper on the export vs `audio.vo.script` (numbers and punctuation normalised) |
| `captions` | caption appearance (DOM) vs speech onsets (0.3-0.5 s ±0.12), every heard word covered, VO placement drift |
| `loudness` | ebur128 integrated and true peak vs `audio.loudness` |
| `black-silence` | ffmpeg blackdetect; silent stretches over 1 s Also the SFX tail: where the build's SFX track (rendered from the cue list) sounds in the last 1.0 s and the export is silent (<= -70 dB) -> P1 (alias `sfx-tail`). |
| `pop-hunt` | frame-difference spikes away from cuts; entrance strips for the reviewer |
| `loop-match` | first vs last frame when `output.loop` |
| `presence` | end card not blank, every caption visibly appears in the export (logo matching: not implemented) |
| `hook-check` | motion and contrast in the first 0.5 s; hook text on screen by `proposition_by_s` (and 1.5 s); 7 words max |
| `brand-timing` | first brand, number of forms, brand screen % from `shots[].brand` |
| `text-cover` | text box area per frame, limit ~20% |
| `policy-gate` | P0: gameplay plates need `build` + `level` in assets.json; claim-like text needs `claims` ids; fake-UI text and ids |
| `benchmark` | ASL, SD and cuts per 10 s vs the measured award-film ranges (37-178 s films, not short app ads) |
| `vision` | prepares `qa/vision/` (4 fps frames, style frames, intensity graph, idea and conceit, `qa/judge-prompt.md`) for a model or human reviewer |

Helpers: `qa/audio.py` (python: faster-whisper, real-sfx loudness/levels, cross-correlation), `qa/texts.mjs` (DOM text boxes; holds the render lock like build.mjs).

## How the look reaches the pixels

The render is ungraded; `build.mjs` then runs one ffmpeg pass per output: `lut3d` (the look's show LUT) -> texture (halation = blurred screen blend in RGB, or paper = static luma noise) -> `vignette` -> temporal grain (`noise`, fixed seed). HyperFrames forbids CSS-filter grades, so this is the route.

## Folder map

| Path | What |
|---|---|
| `spec.schema.json` | the spec format (blueprint section 3). Presets/assets become enums at run time |
| `motion-tokens.json` | durations, stagger, named curves, named springs |
| `looks/*.json` | `word-pop-candy`, `noir-gold`, `clean-explainer`: palette, fonts (all SIL OFL, HyperFrames-bundled), type scale, LUT, grain, vignette, texture, motion refs |
| `luts/` | `gen-luts.mjs` and the `.cube` files it writes |
| `moves/` | camera moves and transitions (`dolly-in-slow`, `parallax-3layer`, `hard-cut`, `match-cut-shape`) |
| `blocks/` | content blocks (`title-card`, `letter-burst`, `kinetic-rise`, `end-card`: takes `mark` (image asset above the headline, `mark_size` 300 px at 1080) and stage times `head_at` 0.1, `sub_at` 0.4, `cta_at` 0.55, `sub_size` m\|l (l = the sub at h2 size); a mark floats after it lands) |
| `CONTRACT.md` | how to write a move or block; read before adding one |
| `assets.json`, `assets.mjs`, `assets/` | asset ledger, its helper, studio-owned asset files |
| `build.mjs` | validate -> compile -> lint -> render -> post |
| `examples/smoke/` | 6 s 9:16 three-shot tooling test |
| `examples/bad/` | a spec that must be rejected |
| `examples/layers/` | hero, overlay, depth, loop and 16:9 picture-layer tests (`bad-kinds` must be rejected); their Blender plates are not shipped, make them with `blender/make.mjs` first |
| `examples/audio/` | 8 s music bed + sfx cues + VO with captions; `make-media.mjs` makes its media |
| `examples/qa-bad/` | `run.mjs`: deliberately bad variants that prove each QA check fails |
| `sfx/` | `kit.json`, `files/`, `kit.mjs` (builds the kit), `peaks.py` (measures peaks) |
| `qa.mjs`, `qa/` | QA runner and its helpers, the fixed vision judge prompt |
