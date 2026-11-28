# Battle Labs motion style kit: build briefs

Our own three.js clip styles. Each one has a different **way of drawing the picture**, not just different props. The
visual feel was studied from public reference clips; every name, scene, word, line of code and prompt here is ours.
Do not copy any third-party prompt text, code, artwork, logos or brand names.

## Shared contract (every clip)

- One self-contained page `<slug>.html` in this folder, using the import map and `_lib/clip.js` exactly like
  `tube-light.html`, `topple.html`, `graphite.html` and `pin-field.html` (read all four first: they are the bar).
- Page exposes `window.__mf = { duration, fps, ready, seek(t) }` via `clip()`; every frame is a pure function of t.
- 720 x 1280 portrait, 4 to 5 seconds. Render with `python capture.py <slug>` (MP4 to `clips/`) and check stills
  with `python capture.py <slug> --still <seconds>`. Rendering is software WebGL: keep geometry and passes modest.
- Each style owns its palette and light. Do NOT default to cream backgrounds, coral chips or Inter captions.
- Words on screen: our own short lines about making things (IDEA, SHIP IT, ONE LINE, MADE WITH CODE, BUILD, 14
  LOOKS, BATTLE LABS is fine as text). No faces, eyes, people, hands, real brands, logos or real product names.
- Real motion every second: something must visibly change across the clip, plus a slow camera move.
- Before the full render: look at 2 stills (early and late). Fix framing (subject fills the frame, nothing important
  cropped), legibility, washed-out or muddy colour, broken geometry. Up to about 4 iterations per style.

## Batch A: drawing filters and geometry rules

1. **ink-pop** (ink and toon). Flat cel shading in two or three tones, thick black outlines, halftone dots in the
   shadows, saturated poster colours (teal ground, red, yellow, cream). A kettle or rocket or lightbulb bouncing with
   squash and stretch; a bold comic caption word pops in. Technique: toon ramp + inverted-hull or edge outline +
   screen-space halftone in shade.
2. **oil-study** (painted). The 3D scene reads as an oil painting: thick directional brush strokes, broken colour,
   warm raking light across impasto ridges. A windmill or lighthouse on a hill at golden hour, blades turning.
   Technique: render then a Kuwahara / brush-stroke filter plus canvas weave texture.
3. **bitmap** (dithered). One-bit look: two colours only (deep ink and warm paper, or green and black), ordered Bayer
   dithering for every tone, chunky pixels (render low-res then upscale nearest). A desk clock or a calendar with
   numbers ticking; big pixel lettering.
4. **radiograph** (x-ray). Objects become glowing translucent shells on a dark scanner bed: fresnel rim glow in
   ice-blue/cyan, inner parts visible through the shell, faint scan line passing over. A bottle, a phone or a battery
   with its inner parts revealed as the scan passes. Dark ground on purpose.
5. **facet** (low-poly). A miniature world of flat faceted shapes, hard flat shading, every triangle one tone, soft
   pastel-to-bright palette, sky gradient. A little island with faceted hills, trees, river and a sign with a word;
   camera floats around it.
6. **cubeworks** (voxel). Everything built from small cubes with tiny bevels on a display base: a seed sprouting into
   a plant, or a word assembling cube by cube. Bright clean palette, soft shadows. Instanced cubes.
7. **drafting-blue** (blueprint build). Deep blueprint blue paper with fine grid; a crisp white line drawing of an
   object (house or machine) draws itself line by line, then extrudes into a white wireframe 3D model that rotates.
   Dimension lines and our own handwritten-style labels.
8. **maquette** (white model). An architect's presentation model: everything matte white card and foam on a white
   base, soft daylight, deep ambient occlusion, one saturated accent object (orange). Buildings rise from the base;
   a little sun arcs and shadows sweep.

## Batch B: material worlds and print

9. **plasticine** (soft clay). Everything modelled in plasticine: chunky, slightly lumpy, fingerprint texture,
   matte with soft speculars, saturated toy colours. Stop-motion feel: animate on twos (pose changes every 2 frames)
   with tiny jitter. A stack of clay coins growing or a clay character-free scene (a little house, sun, cloud).
10. **puff** (inflated). Glossy inflatable vinyl objects with seams and valves, puffed rounded forms, saturated candy
   colours on a clean bright studio. A hot-air balloon or a word inflating and bobbing.
11. **glasswork** (glass and light). Real glassware on dark stone in front of a soft glow: transmission, refraction,
   caustic-like highlights, coloured liquids (red, amber, green) filling up. Dark ground on purpose. Keep the glass
   readable in software rendering (MeshPhysicalMaterial transmission is fine at modest counts).
12. **fold-out** (paper pop-up). A pop-up book on a table in lamplight: card layers stand up as the spread opens, flat
   printed paper colours, crisp paper edges, cast shadows between layers. A small scene with a phrase on a banner.
13. **toy-box** (toy blocks). Wooden alphabet blocks and toy shapes with painted rounded edges on a sunlit playroom
   floor; blocks tumble and stack to spell a word. Warm wood, chalky primary paints.
14. **letterpress** (embossed). Words and an icon pressed into thick cotton paper: deep emboss/deboss under a low
   raking light, one foil colour. Camera glides low across the surface; light slowly rotates so the relief changes.
15. **silhouette-box** (shadow box). A paper-cut light box: several layers of opaque silhouettes (city, trees,
   hills) one behind another in a deep frame, lit warm from behind, each layer a step brighter toward the back. A
   date or word in the sky layer; layers drift slightly (parallax).
16. **landmark-type** (monument type). Giant stone or concrete letters standing in a landscape (desert, plain) at
   golden hour, long shadows, tiny scale cues (a road, a few cars as simple boxes). Camera drone-flies past.

## Batch C: motion machines, data and light

17. **swarm** (particle swarm). Tens of thousands of glowing particles flowing in front of a matte surface and
   forming shapes: a seed, a cell, an arrow, then a word. Points with additive glow, curl-noise drift between shapes.
18. **lamp-wall** (LED wall). A giant outdoor screen made of round lamps in black louvred cabinets: each lamp a glowing
   dot, a pixel animation plays (a countdown 3-2-1 then a word). Night setting with the screen lighting the ground.
19. **flap-board** (split-flap). A departure-board style display: rows of black flaps with white characters flip
   mechanically (each flap rotates down) until they spell our lines. Metal housing, warm station light.
20. **marble-track** (marble run). A handmade wooden marble run on a walnut board: rails, ramps, a funnel, a bell,
   glass marbles rolling, bouncing, ringing. Each stage labelled on little pennants. Camera follows the lead marble.
21. **assembly-line** (factory line). A toy-grade production line on a clean studio floor: conveyor belt, chunky
   machines with big rounded housings and safety-orange parts, boxes moving through, a stamp prints a word on each.
22. **skyline-chart** (data skyline). A bar chart built as a model city of towers on a printed plinth; towers grow to
   their values, year labels on the base, one tower in vermilion. Use sample numbers, labelled SAMPLE.
23. **node-map** (node network). A physical model of a network: glossy porcelain tokens in brass rings on a painted
   wall, joined by thin brass rods; signals (small glowing beads) travel along the rods and tokens light up.
24. **circuit-town** (circuit city). A real circuit board filmed as a city at night: chips as buildings, capacitors
   as towers, gold traces as streets, tiny lights pulsing along traces. Camera skims low. Dark ground on purpose.

## Batch D: products, screens and spaces

25. **hero-device** (device hero). A sleek generic phone or tablet (no real brand) turning slowly on a dark or bright
   gradient, rim light sweeping across the edges, the screen showing our own simple UI animation.
26. **studio-shot** (studio product). A single product (a bottle, a speaker) on a coloured seamless with a big
   softbox, perfect reflections on a glossy floor, slow turntable, a gel-coloured rim light.
27. **icon-object** (hero icon). An app-icon-like object (rounded square tile with a symbol) as a chunky glossy 3D
   object floating and rotating, with soft shadow and a few smaller orbiting shapes.
28. **floating-panels** (floating screens). Several glowing UI panels (our own simple UI) floating in a soft gradient
   space at different depths, the camera dollying through them; panels slide and update.
29. **glass-stack** (layer stack). A system shown as a stack of thin glass sheets, each with its own diagram printed
   in white, floating one above another over a dark machined plinth; sheets separate to reveal the layers, aqua edge
   glow.
30. **exploded-parts** (exploded view). A product (e.g. a pen or a small speaker) on a pale seamless: it comes apart
   along its axis into its parts with numbered callouts in fine ink lines, then reassembles.
31. **tabletop-world** (tiny diorama). A whole little world on one floating tile like a designer's model: chunky
   rounded buildings, a toy car moving on a road, trees, a pond, soft sunny light, the tile slowly turning.
32. **proscenium** (spotlight stage). A toy theatre at night: crimson velvet curtains open, a worn timber stage,
   painted flats of cut-outs, a hard spotlight finds a sign with our line. Rich warm/dark palette.
33. **gallery-hall** (museum gallery). A dark gallery hall with green damask walls and gilt frames; a spotlight
   picks out framed works that are our own simple graphics (a number, a chess piece shape, a chart) as the camera
   glides along.
