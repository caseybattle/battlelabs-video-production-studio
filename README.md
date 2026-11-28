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
| [Node.js](https://nodejs.org) | 24 (20 or newer should work) | the app, HyperFrames, builds |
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

Not in this first release: the `--studio` looks pipeline and the engine sound kit. The app reports them as
unavailable; everything else works without them.

## What is where

| Folder | What |
| --- | --- |
| `docs/style-atlas-ours/` | the 37-style kit: pages, `_lib/` (three.js), `capture.py`, `KIT.md`, `STYLE-BRIEFS.md` |
| `docs/style-atlas-ours/clips/` | the rendered clips, stills, contact sheet and reel |
| `docs/style-atlas-ours/hyperframes/` | the HyperFrames reel template (`index.html`, `DESIGN.md`) |
| `docs/style-atlas-ours/blender/` | Blender rebuilds (`<style>.py`) and shared helpers |
| `docs/style-library/` | 37 written style prompts with proofs |
| `src/`, `desktop/`, `build.mjs` | Motion Foundry app source |

## Credit and licence

Free to use, including for paid work. Please credit **Battle Labs (battlelabs.co)** when you use the clips,
styles or reels.

- Code: MIT ([`LICENSE`](LICENSE)). Keep the copyright notice.
- Clips, reels, stills and style documents: CC BY 4.0 ([`LICENSE-MEDIA.md`](LICENSE-MEDIA.md)). Credit Battle Labs.
- three.js and the npm packages keep their own licences.

The styles were inspired by looks seen in public 3D style showcases; every scene, word, line of code and prompt in
this repository was written by Battle Labs. No third-party prompt text, artwork or brand is included.
