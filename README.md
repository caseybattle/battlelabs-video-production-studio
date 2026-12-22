# Battle Labs Video Production Studio

A free kit for making motion graphics and 3D video with code, built by [Battle Labs](https://battlelabs.co).

- **37 motion styles**, each drawn a genuinely different way: neon, pencil sketch, dithered pixels, x-ray, voxel,
  clay, split-flap, particle swarm, oil paint, blueprint, LED wall and more. Every style is a small three.js page
  that renders a 4 to 5 second portrait clip.
- **A HyperFrames template** that plays any three of those styles live behind your own words, so one command
  makes a finished 12 second reel.
- **Blender rebuilds** of the material styles (glass, inflatable, clay, studio product, phone) for photoreal finals.
- **Motion Foundry**, the desktop app the kit came from: scenes, 3D, HTML/GSAP layers, Blender and Unreal plates,
  sound tools and finishing.

![All 37 styles](docs/style-atlas-ours/clips/_style-kit-sheet.png)

Watch the labelled reel of every style: [`_style-kit-reel_phone.mp4`](docs/style-atlas-ours/clips/_style-kit-reel_phone.mp4).

## What you need

| Tool | Tested with | For |
| --- | --- | --- |
| [Node.js](https://nodejs.org) | 24 (22.12 or newer for the looks engine; 20 or newer for the rest) | the app, HyperFrames, builds |
| [Python](https://python.org) | 3.14 (3.11 or newer should work) | clip capture, Blender runner |
| [ffmpeg](https://ffmpeg.org) | 4.3, on PATH | encoding every video |
| [Blender](https://blender.org) | 5.3 (optional; 4.2 or newer should work) | the photoreal rebuilds |

Tested on Windows 11. HyperFrames is fetched by `npx` on first use (tested with version 0.9.104).

## Set up (once)

```
git clone https://github.com/caseybattle/battlelabs-video-production-studio.git
cd battlelabs-video-production-studio
npm install
pip install -r requirements.txt
python -m playwright install chromium
```

## Cut real footage like a film

Motion Foundry edits phone clips from a shot list: named camera moves (dolly zoom, rack focus, crane, parallax and 21
more), eleven film looks, lenses, light, transitions, captions and a sound mix. It can also put a person in
five virtual sets (storm, orbit, inferno, desert, neon city) with matching light and weather, run 50 full-frame reel
effects, and set titles in chrome, gold, glass, ice, lava, neon and six more materials. `film.mjs live` shows the cut
changing in the app window while an agent works. Claude, Codex or you write
`film.json`; the tool checks it, draws a storyboard, and renders each shot separately so a change only re-renders that
shot.

```
npm run build
node desktop/film.mjs init clip.mp4
node desktop/film.mjs cut film.json
node desktop/film.mjs storyboard film.json
node desktop/film.mjs render film.json
```

The full guide, for people and agents: [AGENTS.md](AGENTS.md).

## 1. Render any of the 37 styles

```
python docs/style-atlas-ours/capture.py tube-light
python docs/style-atlas-ours/capture.py tube-light --still 2.5
python docs/style-atlas-ours/capture.py tube-light --w 1080 --h 1920
```

The clip lands in `docs/style-atlas-ours/clips/`. Every style, what it looks like and how it is drawn is listed in
[`docs/style-atlas-ours/KIT.md`](docs/style-atlas-ours/KIT.md). To make a new clip in a style, change the words and
colours near the top of its `.html` page and run the command again. Open a page with `?play` in a local server to
watch it live.

## 2. Make a reel with HyperFrames

```
cd docs/style-atlas-ours/hyperframes
node sync-styles.mjs
npx hyperframes@0.9.104 render -o renders/demo.mp4 --workers 3
```

Pick your own styles and words with variables (any slug from KIT.md):

```
npx hyperframes@0.9.104 render -o renders/mine.mp4 --workers 3 --variables "{\"style1\":\"studio-shot\",\"head1\":\"YOUR PRODUCT\",\"sub1\":\"lit like a studio\",\"style2\":\"marble-track\",\"head2\":\"EVERY STEP\",\"sub2\":\"rolls into the next\",\"style3\":\"puff\",\"head3\":\"BIG IDEAS\",\"sub3\":\"your-site.com\"}"
```

Keep `--workers` at 3 or fewer: each worker runs three WebGL pages at once. Two finished examples are in
[`hyperframes/samples/`](docs/style-atlas-ours/hyperframes/samples/).

## 3. Photoreal versions in Blender

```
python docs/style-atlas-ours/render_blender.py studio-shot --still 2.3
python docs/style-atlas-ours/render_blender.py studio-shot
```

Renders with Cycles on the CPU and writes `docs/style-atlas-ours/clips/blender/<style>.mp4`. If Blender is not on
your PATH, point `MF_BLENDER` at it (for example `C:\Program Files\Blender Foundation\Blender 4.5\blender.exe`).

Five styles have Blender versions: `studio-shot`, `glasswork`, `puff`, `plasticine` and `hero-device`. A clip takes
roughly 7 to 12 minutes on a modern CPU; stopped renders resume where they left off. The scenes use Arial, Arial
Black, Georgia and Times from `C:\Windows\Fonts`; on Mac or Linux point `MF_FONT_DIR` at a folder with those files
(otherwise Blender's built-in font is used). Finished examples are in
[`clips/blender/`](docs/style-atlas-ours/clips/blender/).

## 4. The Motion Foundry app

```
npm run build
npm start
```

`npm run build` bundles `src/` into the desktop page and copies the libraries it needs from `node_modules`.
The app also runs headless from the command line (render, stills, contact sheets, HTML layers, Blender plates,
sound search and mixing); every flag is listed at the top of [`desktop/main.js`](desktop/main.js). Sound tools are
described in [`desktop/sound/README.md`](desktop/sound/README.md), the field guide is `docs/field-guide.html`, and
the 37 written style prompts for Claude are in [`docs/style-library/LIBRARY.md`](docs/style-library/LIBRARY.md).

## 5. Looks: a video from one spec file

The video-studio engine (HyperFrames + GSAP) turns a short `spec.yaml` (look, blocks, camera moves, asset ids) into
graded stills, a preview and a final MP4. Six looks, 42 blocks and 16 camera moves ship with it.

```
npm install --prefix vendor-engines/video-studio-2026-11-27/video-studio
node looks/studio.mjs --list
node looks/studio.mjs looks/studio/golden-plate/spec.yaml --stage stills
npx electron . --studio looks/studio/golden-plate/spec.yaml --stage stills
```

It needs Node 22.12 or newer. The engine's sound kit (code-made sounds and CC0 field recordings) ships in
`vendor-engines/.../sfx/` and the app's `--sound-kit` lists it; the mixer that places cues in a render (real-sfx
`mix.py`) is a separate tool, so without it exports are silent. Details in [`looks/README.md`](looks/README.md).

## What is where

| Folder | What |
| --- | --- |
| `docs/style-atlas-ours/` | the 37-style kit: pages, `_lib/` (three.js), `capture.py`, `KIT.md`, `STYLE-BRIEFS.md` |
| `docs/style-atlas-ours/clips/` | the rendered clips, stills, contact sheet and reel |
| `docs/style-atlas-ours/hyperframes/` | the HyperFrames reel template (`index.html`, `DESIGN.md`) |
| `docs/style-atlas-ours/blender/` | Blender rebuilds (`<style>.py`) and shared helpers |
| `docs/style-library/` | 37 written style prompts with proofs |
| `src/`, `desktop/`, `build.mjs` | Motion Foundry app source |
| `looks/` | `studio.mjs` (entry to the engine), settings, the golden-plate worked example |
| `vendor-engines/video-studio-2026-11-27/video-studio/` | the video-studio engine: looks, blocks, moves, LUTs, sound kit, Blender recipes, QA |

## Credit and licence

Free to use, including for paid work. Please credit **Battle Labs (battlelabs.co)** when you use the clips,
styles or reels.

- Code: MIT ([`LICENSE`](LICENSE)). Keep the copyright notice.
- Clips, reels, stills and style documents: CC BY 4.0 ([`LICENSE-MEDIA.md`](LICENSE-MEDIA.md)). Credit Battle Labs.
- three.js, the npm packages and the CC0 sounds in the engine's sound kit keep their own licences.

The styles were inspired by looks seen in public 3D style showcases; every scene, word, line of code and prompt in
this repository was written by Battle Labs. No third-party prompt text, artwork or brand is included.
