# Battle Labs motion style kit (style atlas, ours)

37 short clip styles. Each one draws the picture a different way, not just with different props. The visual feel
was studied from public reference clips. Every scene, word, line of code and name here is our own.

- Pages: `<slug>.html` (three.js r160, local copy in `_lib/`, shared helpers in `_lib/clip.js`).
- Clips: `clips/<slug>.mp4`, 720 x 1280 portrait, 30 fps, 4 to 5 s, H.264.
- Render or re-render: `python capture.py <slug>` (full clip) or `python capture.py <slug> --still 2.5` (one frame).
  Other sizes: `--w 1080 --h 1920` (the pages read `w` and `h` from the URL).
- Briefs and rules for new styles: `STYLE-BRIEFS.md`.
- Every page is deterministic in time: `window.__mf = { duration, fps, ready, seek(t) }`.

## The 37 styles

| # | Slug | Look | How it is drawn |
|---|------|------|-----------------|
| 1 | tube-light | Neon sign on a plum brick wall | Tubes swept along letter outlines, bloom, flicker-on |
| 2 | topple | Domino chain on an oak table | Physics-style lean timing, shallow focus |
| 3 | graphite | Pencil sketch of a desk still life | Edge + hatching post shader, red pencil accent |
| 4 | pin-field | Pin art board forming a bolt, then ONE | 7,000 instanced steel pins, raking light |
| 5 | ink-pop | Comic rocket, SHIP IT burst | Toon ramp, thick outlines, halftone shade |
| 6 | oil-study | Windmill at golden hour, painted | Brush-stroke filter, canvas weave |
| 7 | bitmap | Two-colour dithered desk clock | Low-res render, Bayer dither, nearest upscale |
| 8 | radiograph | X-ray handset scan | Fresnel shells, scan ring reveals inner parts |
| 9 | facet | Low-poly floating island | Flat-shaded triangles, pastel sky |
| 10 | cubeworks | Voxel BUILD and a growing plant | Instanced bevelled cubes |
| 11 | drafting-blue | Blueprint house draws itself, then turns 3D | Line reveal, dimension lines, wireframe |
| 12 | maquette | White architect's model, orange tower | Matte white card, sun arc shadows |
| 13 | plasticine | Clay house, sun, coin stack | Lumpy clay, fingerprint texture, animated on twos |
| 14 | puff | Inflatable BIG IDEA letters | Glossy vinyl, seams, overshoot inflate |
| 15 | glasswork | Glasses filling with ruby, amber, green | Transmission glass, glow backdrop |
| 16 | fold-out | Pop-up book opens in lamplight | Card layers stand up, crisp paper edges |
| 17 | toy-box | Alphabet blocks stack SHIP IT | Painted wood, window-light shadows |
| 18 | letterpress | ONE LINE pressed into cotton paper | Deep emboss, moving low light, copper foil |
| 19 | silhouette-box | Paper-cut light box, BUILD 2026 | Backlit layered cut-outs, parallax |
| 20 | landmark-type | Giant concrete IDEA in a desert | Monument letters, drone fly-past |
| 21 | swarm | 40,000 particles form seed, cell, arrow, words | Additive points, curl drift |
| 22 | lamp-wall | Night LED screen, 3-2-1 then SHIP IT | Round lamps in louvred cabinets, wet reflections |
| 23 | flap-board | Split-flap board spells our process | Mechanical flap flips |
| 24 | marble-track | Wooden marble run with a bell | Followed marble, pennant stages |
| 25 | assembly-line | Toy factory stamps SHIP IT on boxes | True isometric camera |
| 26 | skyline-chart | Bar chart as a model city (SAMPLE data) | Towers grow, windows light floor by floor |
| 27 | node-map | Porcelain tokens and brass rods network | Glowing beads travel, tokens light up |
| 28 | circuit-town | Circuit board filmed as a city at night | Low skim, pulsing traces, miniature focus |
| 29 | hero-device | Generic phone turning with a rim light | Our own UI animation on screen |
| 30 | studio-shot | One product on a coloured seamless | Softbox, glossy floor, turntable |
| 31 | icon-object | Glossy app-tile icon floating | Chunky 3D tile, orbiting shapes |
| 32 | floating-panels | UI panels at different depths | Camera dollies through glowing panels |
| 33 | glass-stack | System as stacked glass sheets | Layers separate, aqua edge glow |
| 34 | exploded-parts | Product comes apart with callouts | Axis explode, fine ink lines, reassemble |
| 35 | tabletop-world | Tiny world on a floating tile | Rounded toy buildings, moving car |
| 36 | proscenium | Toy theatre, curtains open, spotlight | Velvet, painted flats, hard spot |
| 37 | gallery-hall | Museum hall with our own framed graphics | Green damask, gilt frames, spot pools |

Dark grounds on purpose (the look needs it): tube-light, radiograph, glasswork, swarm, lamp-wall, circuit-town,
proscenium, gallery-hall, and the night variants. The rest sit on light or colourful grounds.

## How the kit plugs into our tools

- **Any editor (works today).** Each `clips/<slug>.mp4` is a normal video file: drop it into ChatCut, Motion
  Foundry, HyperFrames or CapCut as b-roll, a hook shot or a section opener.
- **Motion Foundry.** The pages already speak Motion Foundry's HTML-layer contract (`window.__mf` seek by time).
  Open item: Motion Foundry's `--html` capture stalled on these module pages, so for now we render with
  `capture.py` and import the MP4. Fixing that capture path would let a style become a live layer.
- **HyperFrames (built and tested).** `hyperframes/` is a HyperFrames project that plays any three kit styles live,
  one per scene, behind editable Battle Labs typography, with 0.4 s crossfades (1080 x 1920, 12.6 s).
  - `node hyperframes/sync-styles.mjs` copies the style pages into `hyperframes/styles/` (HyperFrames only serves
    files inside its project). Re-run it after editing a style.
  - `npx hyperframes render hyperframes -o hyperframes/renders/demo.mp4 --workers 3` renders the defaults.
  - Swap styles and words per video without touching code:
    `--variables '{"style1":"studio-shot","head1":"YOUR PRODUCT","sub1":"lit like a studio","style2":"marble-track",...}'`
    (variables: `style1..3` = any slug from the table, `head1..3`, `sub1..3`).
  - How it works: each scene hosts its style page in an iframe and seeks `__mf.seek(t)` to the scene's local time on
    every HyperFrames frame (the runtime's `hf-seek` event, plus the GSAP timeline for preview). A small gate holds
    the render until every style has finished loading, so no frame captures a blank style.
  - Keep `--workers` at 3 or fewer: each worker loads three WebGL pages, and 5 workers hit a navigation timeout.
- **Blender (built).** `blender/<slug>.py` rebuilds the material styles in Cycles for photoreal finals:
  `python render_blender.py <slug>` writes `clips/blender/<slug>.mp4` (`--still 2.3` for one frame, `--w/--h`,
  `--samples`). Same scene, timing and camera move as the three.js page, which stays as the fast preview. Shared
  helpers are in `blender/_common.py`. Set `MF_BLENDER` to `blender.exe` if Blender is not on PATH.

  | Slug | What the Blender version adds | View transform |
  |------|-------------------------------|----------------|
  | studio-shot | Ivory glaze bottle, brass pump, gloss acrylic floor, softbox and coloured rims | AgX |
  | glasswork | Real refraction, three liquids pouring in, caustic glow on the floor | AgX Punchy |
  | puff | Glossy vinyl letters with seams, overshoot inflate, beach ball and float ring | Standard |
  | plasticine | Fingerprinted clay house, sun and coins, animated on twos | Khronos PBR Neutral |
  | hero-device | Generic phone with emissive UI (100%, SHIP IT) and a rim light | Khronos PBR Neutral |

  Timing on a 20-thread CPU: about 4 to 6 s per 720 x 1280 frame at 48 samples, so 7 to 12 minutes per clip.
  hero-device needs 64 samples for a clean screen. Frames are kept in `blender/.frames/` so a stopped render resumes.
- **Per-video edits.** Words and colours live near the top of each page (for example `WORDS`, palette
  constants). Change them and re-run `capture.py` to make a new clip in the same style.
