# Battle Labs 3D Style Library for Motion Foundry

Version 2, 2026-11-27. 37 original styles. Every name, description and prompt here was written from scratch for
Battle Labs. Styles 01 to 19 (version 1): the public 3D style showcase that inspired this library was not opened while
writing them, none of its prompt text or style names are used, and the grouping below is our own (by what carries
the look, not by subject). Styles 20 to 37 (version 2): written from scratch from the one-line idea summaries in our
own words (kept in private notes); the page was not reopened and none of its names or prompt text are used.

Proof for style 01: `proofs/sunpatch-fourteen-looks.json` and `.png` (built by `proofs/build_sunpatch.py`).
The proof reuses One Wall's existing look prints unchanged as textures, so any titles visible in them come from that
film's approved asset set, not from this library.

## How to use this file

1. Pick a style by the job (table below), not by taste.
2. Paste its production prompt into Claude with your subject filled in. Each prompt is self-contained.
3. Build one still first (`--validate`, then `--still`), look at it, and only then animate or send to Unreal.

House rules carried by every prompt: 1080x1920 at 30 fps unless stated, 1 world unit = 10 cm, one motivated key
light, one reserved accent colour, real objects at real scale, no faces or hands, no third-party brand marks, no em
dashes in any on-screen copy, one caption group on screen at a time, eased keyframes, hard cuts by default.

House accent: coral `#e74c3c`. A film that already has a locked accent keeps its own (One Wall is locked to
`#d11d00`; see the shortlist).

Contrast ratio means key to fill on the main subject. The Three.js preview tone-maps and tends to be fill-heavy
(One Wall measured about 0.8:1 against a 3:1 target), so the ratios below are targets for Unreal. In the preview,
cut `envIntensity` and the hemisphere fill hard and judge by eye.

What the preview can and cannot do (read from `--schema` on 2026-11-27; shadow figures from
`src/js/02-render.js`). "Cannot" means the scene format has no control for it on shape layers. A GLB model may
carry its own maps; that was not tested here.

- Can: PBR colour, roughness, metalness, clearcoat, transmission, emissive, one colour texture per mesh, text3d,
  directional, spot, point and hemisphere lights, soft shadow maps, depth of field, bloom, grain, vignette, LUT, fog
  flags, 2D layers with blend modes (multiply, screen and so on), 2D particles, captions.
- Cannot: normal or displacement maps, subsurface scattering, cloth or fuzz shading, caustics, real refraction
  blur, area lights, contact-hardening shadows (softness is one constant blur), toon or print post filters, 3D
  particles, cloth or rigid-body simulation.
- Directional shadows only cover a box 18 units wide (1.8 m at house scale) around the light's target and 40 units
  deep. Keep shadow casters inside it.

Unreal notes are general guidance for the 5.x bridge (Lumen, Movie Render Queue). They are untested for these
styles and nothing here was rendered in Unreal. Verify on one calibration frame before a GPU session.

## Pick by job

| Job | First choice | Also good |
| --- | --- | --- |
| Game ads | 06 Glaze Grid | 09 Gumdrop, 14 Shopfront, 30 Bumper Table, 32 Layout |
| KDP puzzle books | 07 Bindery | 02 Skylight Table, 06 Glaze Grid, 20 Lightbox, 37 Tracing Paper, 22 Cyanotype |
| AI news | 15 Broadsheet | 16 Paper Feed, 10 Tipping Point, 04 Misprint, 24 Stamp Pad, 35 Contour |
| Microdramas | 03 Offstage | 13 Backlot, 31 Cutaway, 19 Beam (low-key) |
| Cartoons | 05 Felt Board | 12 Flip Deck, 25 Crease, 27 Purl, 33 Fridge Door |
| Agency promos | 01 Sunpatch | 11 Orrery, 08 Hard Enamel, 17 Thin Focus, 21 Paper Sweep, 26 Balsa, 28 Sorting Office, 18 Lamp Pool (low-key) |
| Process and how-it-works | 29 Cable Run | 36 String Chart, 28 Sorting Office, 26 Balsa, 37 Tracing Paper |
| Craft and Etsy products | 23 Sampler | 27 Purl, 20 Lightbox, 34 Lump Sugar |

Low-key styles (dark grounds, use on purpose only): 18 Lamp Pool and 19 Beam. Everything else is light.

---

# Group A. Light does the work

The set is plain. The shape of the light is the composition.

## 01 Sunpatch

- Pitch: morning sun through an unseen window lays a slanted pane of light on a cream wall, and the work sits in it.
- Use for: agency promos, portfolio walls, any film that shows many pieces of real work. Best lift for One Wall.
- World and materials: painted plaster wall, one painted timber ledge, prints on card with paper tape, each print
  lifted a few degrees at its free edge so it throws its own small shadow. Nothing else.
- Light: one directional sun, warm white `#ffdfae`, from upper left in front, cut by an off-camera window frame
  (two uprights, one glazing bar). Target 4:1 in Unreal. Shade stays warm cream, never grey.
- Camera: 85 mm feel (fov 24), 12 to 20 degrees oblique, slow lateral slide of 3 to 5 cm. The window is never shown.
- Motion rule: the light patch is fixed inside a shot. It moves only when the story says time or a setting changed,
  and then it is the event of the film.
- Type and captions: Inter 800, ink `#1d1b18`, one chip in the accent on the key word, placed inside a clean lit
  pane. No bar shadow may cross a caption or a hero piece.
- Palette: wall `#f4e3c6`, shade about `#cdbd9f`, paper `#fbf8f1`, ink `#1d1b18`. Reserved accent: coral `#e74c3c`.
- Unreal vs preview: in Unreal use a directional light with a real source angle so bar shadows soften with
  distance, Lumen for the warm bounce into the shade, a faint plaster normal, DOF at about f/2.8. The preview gives
  the shape and the hard-edged version only; shadow softness is constant and the wall has no texture.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Sunpatch" style. Subject: [WHAT IS ON THE WALL]. A cream plaster wall at z = 0 (#f4e3c6, roughness 0.95) with
> one painted ledge. The subject is real printed pieces at real size, taped to the wall or leaning on the ledge,
> arranged in a portrait block that fills 60 to 75 percent of the frame width and sits between 10 and 62 percent
> of the frame height. Light it with a single directional sun (#ffdfae) from upper left in front. Between the sun
> and the wall, outside the camera's view, place a window frame made of boxes: two uprights wider apart than the
> subject block and one glazing bar, turned about 25 degrees so the bar's shadow slants. No shadow line may cross
> a print or the caption; the uprights frame the block and the bar falls in empty wall. Keep fill low (a warm
> hemisphere, sky #fff0d6, ground #f0d6b4) so the shade is clearly darker but still cream. Camera: fov 24, 14
> degrees oblique, depth of field on, a 4 cm eased slide. One caption group at y 0.69 in Inter 800, ink #1d1b18,
> with the key word in a coral #e74c3c chip, sitting inside a lit pane. House rules: no faces or hands, no
> third-party marks, no em dashes in copy, nothing in frame that the script does not name, eased keys, hard cuts.
> Validate, render one still, and report what you see before animating.

## 02 Skylight Table

- Pitch: a top-down flat lay under a big soft skylight, like a publisher's proofing table.
- Use for: KDP puzzle books (covers, interior spreads, a solved page), print bundles, "what you get" shots.
- World and materials: pale birch or painted table, books and loose pages at real trim size, a pencil, an eraser
  crumb or two. Paper has thickness; pages fan slightly.
- Light: one very large soft source directly above and slightly to the top of frame. Target 2:1. Shadows are short,
  soft and fall toward the bottom of frame.
- Camera: straight down, 50 mm feel (fov 38), locked or a slow 3 percent push. One optional 5 degree tilt for the
  hero cover.
- Motion rule: things enter by being placed, slid or flipped, as a person would move them, but no hands are shown.
  A page turn means "there is more inside".
- Type and captions: Inter 800 caption on bare table, never on a cover. Page counts and prices only if real.
- Palette: table `#efe6d6`, paper `#fbf8f1`, pencil graphite `#3a3a3a`. Reserved accent: coral `#e74c3c`, used for
  one circled answer or one caption chip.
- Unreal vs preview: Unreal: rect light above, Lumen bounce between pages, paper normal and slight translucency on
  a lifted page. Preview: a high directional light with wide shadow softness stands in; page turns must be faked
  with rotating planes; no page curl.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Skylight Table" style. Subject: [BOOK OR PRINT SET, WITH REAL TRIM SIZES AND COVER FILES]. The camera looks
> straight down (fov 38) at a pale table (#efe6d6, roughness 0.8) that fills the frame. Lay the pieces out as a
> real proofing table: the hero book square to frame and large, covering at least half the frame area, with two
> or three supporting pieces overlapping its edges and bleeding off frame. Give every book boards, a spine and a
> page block with visible thickness. Light with one soft source from directly above, leaning a little toward the
> top of frame, so shadows are short and soft and fall toward the viewer; target key to fill about 2:1 and keep
> shadows warm. Motion: one piece slides or flips into its place with an eased move, as if set down, and then
> everything rests. Leave one clean band of bare table for a single caption (Inter 800, ink #1d1b18, key word in
> a coral #e74c3c chip). House rules: no faces or hands, no third-party marks, no em dashes in copy, no invented
> numbers, eased keys, hard cuts. Validate, render one still, and report what you see before animating.

## 03 Offstage

- Pitch: the drama happens outside the frame and only its shadow and light arrive on the wall.
- Use for: microdramas (tension with no people shown), teasers, "something is coming" beats in AI news.
- World and materials: one corner of a real room: wall, skirting, a strip of floor, one named prop (a door edge, a
  chair, a hallway table). Matte paint, timber, a little dust on the floor.
- Light: one warm source from a doorway or window off frame. Target 5:1. This is a light style, not a dark one:
  the wall stays pale and the shadows are mid-tone.
- Camera: 50 to 65 mm (fov 30 to 38), locked. The frame is a stage and the camera does not help.
- Motion rule: only light and shadow move. A wedge of light widens (a door opens), a prop's shadow lengthens (time
  passes), a shadow crosses (someone is there). The shadow shapes must be of objects, never of a person.
- Type and captions: one serif line, Playfair Display or Bodoni Moda italic, small and low, like a title card.
  Caption chips only if the piece is for Reels.
- Palette: wall `#efe3cf`, floor `#c9ad86`, shadow `#8f7f6a`. Reserved accent: coral `#e74c3c` on a single object
  (an envelope, a ribbon, a key fob).
- Unreal vs preview: Unreal: spot or rect light through real door geometry, Lumen for the bounce off the floor,
  light volumetrics for a faint beam. Preview: a spot light with shadow casters works; keep casters within the
  directional shadow range; no volumetric beam worth trusting.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Offstage" style. Story beat: [WHAT HAPPENS, IN ONE SENTENCE]. Show one corner of a real room at real scale: a
> pale wall (#efe3cf), a skirting board, a strip of timber floor (#c9ad86) and exactly one prop that the script
> names. The camera is locked (fov 34) and never moves. All of the action is told by light from outside the
> frame: a single warm source behind an off-camera door or window. Animate only the light and the shadow casters
> that sit out of view, for example a door-shaped box that swings so a wedge of light widens across the floor
> and climbs the wall, or an object whose shadow slides into frame. Shadows may be of furniture, doors, blinds
> and objects only, never of a person. Aim for key to fill about 5:1 while keeping the wall pale. Give one object
> the coral accent (#e74c3c) and nothing else. End on a held frame with one small serif title line low in frame
> (Playfair Display, ink #1d1b18). House rules: no faces, hands or human silhouettes, no third-party marks, no em
> dashes in copy, eased keys, hard cuts. Validate, render one still, and report what you see before animating.

---

# Group B. Workshop trades

Looks borrowed from a trade: printing, sewing, firing, binding, striking, confectionery. The craft has to hold up
at macro distance.

## 04 Misprint

- Pitch: the picture is built from flat ink layers on paper, printed one colour at a time and slightly out of
  register.
- Use for: AI news explainers, stat cards, opinionated carousels turned into motion, title sequences.
- World and materials: uncoated cream paper sheet pinned to a board, three or four spot inks that overprint
  (multiply) where they overlap, visible grain, a registration cross in the margin.
- Light: soft daylight from the left at a low angle so the paper tooth shows. Target 2:1.
- Camera: 65 mm (fov 30), square to the sheet for reading shots, 20 degrees oblique for texture shots.
- Motion rule: each ink layer arrives as its own pass, a few frames apart, and lands 1 to 2 mm off. The picture is
  understood only when the last colour lands, so the last colour carries the point.
- Type and captions: Archivo Black or Anton for headlines printed in ink on the sheet, Inter for small text. The
  caption can be part of the print.
- Palette: paper `#f6efe2`, ink blue `#2f5fd0`, ink yellow `#f2b632`, ink black `#22201d`. Reserved accent: coral
  `#e74c3c` as the final ink pass, used for the one fact that matters.
- Unreal vs preview: this style is preview-friendly: 2D image and shape layers with `blend: multiply` over a paper
  texture do most of it, and the 3D sheet only adds tilt and shadow. In Unreal, composite the ink layers in a
  material so they multiply on the paper, and add a paper normal.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps) in the Battle Labs "Misprint" style.
> Message: [ONE FACT OR HEADLINE, AND ITS SOURCE]. The frame is a sheet of uncoated cream paper (#f6efe2) with
> visible grain, filling the frame edge to edge. Build the picture from three flat spot-colour layers that
> overprint with multiply blending: blue #2f5fd0, yellow #f2b632 and black #22201d, drawn as bold simple shapes
> and heavy type (Archivo Black). Offset each layer from the others by a few pixels and a fraction of a degree
> so the register is visibly imperfect. Animate the print run: paper first, then each colour drops in as a
> separate pass about 6 frames apart with a tiny settle. Hold back the coral layer (#e74c3c) for last and use it
> only for the single number or word that carries the message, so the meaning arrives with the final pass. Add
> one small registration cross in a margin. Light grain, no glow, no gradients. House rules: no faces or hands,
> no third-party marks, no em dashes in copy, no invented numbers, eased keys, hard cuts. Validate, render one
> still, and report what you see before animating.

## 05 Felt Board

- Pitch: a classroom felt board where every character and prop is a cut piece of wool felt.
- Use for: cartoons, kids' puzzle books, gentle explainers, seasonal promos.
- World and materials: a felt-covered board in a timber frame, shapes cut from 3 mm wool felt with slightly uneven
  scissor edges, a few with a running stitch, buttons for dots. Characters are animals, objects or robots, with
  bead eyes only on non-human characters.
- Light: soft window light from the upper right, grazing enough to show the felt nap and the 3 mm edge shadow.
  Target 2.5:1.
- Camera: 50 mm (fov 36), square on. Small parallax slide of 2 cm to prove depth.
- Motion rule: pieces move on twos (12 poses per second) and never slide smoothly: they lift, hop and press back
  on, because that is how felt is moved. A piece that peels at a corner is about to leave.
- Type and captions: letters cut from felt for titles, Caveat or Permanent Marker on a paper tag for small text.
- Palette: board `#f1e4c8`, sage `#8fae8b`, sky `#8ec3e0`, butter `#f3d27a`, charcoal `#3b3836`. Reserved accent:
  coral `#e74c3c` for the hero piece.
- Unreal vs preview: Unreal: cloth or fuzz shading, a felt normal and height map, subsurface on thin pieces. The
  preview has none of these, so it reads as matte coloured card; use it for blocking and timing only.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs "Felt
> Board" style. Story: [CHARACTER, ACTION AND SETTING IN ONE SENTENCE]. The frame is a board covered in oat felt
> (#f1e4c8) inside a thin timber frame that bleeds off the edges. Everything in the picture is a flat shape cut
> from thick wool felt, 3 mm deep, with slightly wobbly cut edges, layered so upper pieces cast a small soft
> shadow on lower ones. Characters must be animals, objects or robots, built from five to nine pieces each.
> Colours: sage #8fae8b, sky #8ec3e0, butter #f3d27a, charcoal #3b3836, with coral #e74c3c kept for the hero
> piece alone. Light with one soft window source from the upper right at a grazing angle. Animate on twos with
> held poses: pieces lift a few millimetres, hop to the next position and press down; nothing glides. The title
> is cut from felt letters; any small text sits on a paper tag in Caveat. House rules: no human faces or hands,
> no third-party marks, no em dashes in copy, hard cuts. Validate, render one still, and report what you see
> before animating.

## 06 Glaze Grid

- Pitch: a puzzle made of glazed ceramic tiles set in a tray, so every letter or square has weight and shine.
- Use for: word and puzzle game ads, KDP puzzle book promos, "can you solve it" hooks.
- World and materials: square ceramic tiles 2 cm wide with a pillowed top, glossy glaze over a slightly uneven
  body, letters or numbers under the glaze, set in a shallow oak tray with visible gaps. One tile sits proud.
- Light: one soft key from the upper left so each tile carries a highlight on the same corner. Target 3:1.
- Camera: 65 mm macro (fov 30), 30 degrees above the board, slow push of 4 cm. Focus plane a few tiles deep.
- Motion rule: a tile presses down and clicks when chosen, and a solved word rises 3 mm together. Height is the
  score: what is up is right.
- Type and captions: letters on the tiles in Archivo Black or Poppins 700. Caption below the tray on bare oak.
- Palette: glaze cream `#f7efe0`, oak `#d9bf96`, letter ink `#2a2622`, soft blue glaze `#a9c9e8`. Reserved accent:
  coral `#e74c3c` glaze on the solved word only.
- Unreal vs preview: Unreal: clearcoat material with a subtle glaze-pooling roughness map, Lumen reflections of a
  soft window, DOF at about f/4. The preview gives clearcoat and highlights well; rounded boxes stand in for
  pillowed tiles; reflections come from the studio environment only.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Glaze Grid" style. Puzzle: [GRID SIZE, LETTERS, AND THE WORD OR ANSWER TO FIND]. Build the grid from glazed
> ceramic tiles, each a rounded box 2 cm wide and 8 mm tall with 1.5 mm gaps, sitting in a shallow oak tray
> (#d9bf96). Tile glaze is cream (#f7efe0), glossy (roughness about 0.15, clearcoat high), with the letter in
> dark ink (#2a2622, Archivo Black) on top. The tray fills at least 80 percent of the frame width. Light with
> one soft key from the upper left so every tile shows a highlight on the same corner, key to fill about 3:1.
> Camera: fov 30, about 30 degrees above the board, depth of field on, a 4 cm eased push. Motion: the tiles of
> the answer press down 1 mm one after another, then rise 3 mm together and turn coral (#e74c3c); no other tile
> is coral. Put one caption group on the bare oak below the grid (Inter 800, ink #1d1b18). If this advertises a
> real game, use its real board and words, not invented ones. House rules: no faces or hands, no third-party
> marks, no em dashes in copy, eased keys, hard cuts. Validate, render one still, and report what you see before
> animating.

## 07 Bindery

- Pitch: the book as a made object: cloth, board, thread, foil and the cut edge of the page block.
- Use for: KDP puzzle books and series launches, any print product where "it is real and well made" is the claim.
- World and materials: bookcloth with a visible weave, grey board edges, a page block with a faint deckle, a
  ribbon marker, foil-stamped title that catches light, a bone-white work surface.
- Light: one soft key low from the left, raking, so cloth weave and foil both answer. Target 3:1.
- Camera: 75 to 100 mm (fov 21 to 27), macro on edges and corners, then one full cover. Slow slides along the
  spine.
- Motion rule: the book is revealed the way a binder checks it: the spine first, the fore-edge, the cover opens a
  few degrees, the ribbon settles. Each move shows one more proof that it is real.
- Type and captions: the title is the foil on the cover. Captions in Inter 800 on bare surface; one serif line
  (DM Serif Display) for the series name.
- Palette: surface `#f3ede2`, cloth in the book's own colour, board `#b9b2a6`, page edge `#f1e7d2`. Reserved
  accent: coral `#e74c3c` for the ribbon marker.
- Unreal vs preview: Unreal: cloth weave normal with fuzz, anisotropic foil, a page-edge normal, Lumen bounce
  under the cover, DOF near f/2.8. Preview: flat colour with roughness only, so cloth and foil do not read; use
  it for framing, sizes and the open-cover move.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Bindery" style. Book: [TITLE, REAL TRIM SIZE, THICKNESS, COVER FILE]. Model the book as a made object: front
> and back boards 3 mm thick that overhang the page block by 3 mm, a spine, a cream page block (#f1e7d2) and a
> coral ribbon marker (#e74c3c) hanging 3 cm out of the foot. It rests on a bone-white surface (#f3ede2). Light
> with one soft key low from the left so it rakes across the cover, key to fill about 3:1. Shot plan in one
> scene: start macro on the spine and fore-edge (fov 24, the book bleeding off frame on a diagonal, focus plane
> about 2 cm deep), slide 5 cm along the edge, then cut to the full front cover filling 70 percent of the frame
> as the cover lifts open 8 degrees and settles. The cover art is the real file, mapped at real size with no
> stretch. One caption group on bare surface (Inter 800, ink #1d1b18); the series name may sit below in DM
> Serif Display. House rules: no faces or hands, no third-party marks, no em dashes in copy, no invented prices
> or page counts, eased keys, hard cuts. Validate, render one still, and report what you see before animating.

## 08 Hard Enamel

- Pitch: the logo or icon becomes a struck metal badge with pools of coloured enamel between raised lines.
- Use for: brand marks and end cards, agency promos, feature lists as a row of badges, milestone posts.
- World and materials: polished brass or nickel outlines 0.5 mm proud, flat glossy enamel fills, the badge resting
  on natural linen or a kraft backing card with two punched holes.
- Light: one small soft key from the upper left plus the highlight it makes sweeping the metal. Target 4:1.
- Camera: 100 mm macro (fov 21), nearly top-down, tilting 10 degrees so the highlight travels.
- Motion rule: the camera or the badge tilts just enough for the specular line to cross the mark once. The glint is
  the animation, and it lands on the word that matters.
- Type and captions: lettering is raised metal inside the badge. Captions on the linen in Inter 800.
- Palette: linen `#e9dfcc`, brass `#c9a45c`, enamel cream `#f6efe0`, enamel navy `#27364f` (small areas only).
  Reserved accent: coral `#e74c3c` enamel in one cell.
- Unreal vs preview: Unreal: real metal with Lumen reflections, clearcoat enamel, a linen normal, tight DOF. The
  preview handles metalness and clearcoat well, so this proofs nicely; raised lines need real geometry (text3d or
  thin boxes) because there are no normal maps.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs "Hard
> Enamel" style. Mark: [OUR OWN LOGO OR ICON FILE, AND THE WORDS ON IT]. Make the mark a metal badge 3 to 4 cm
> wide: a thin brass body (#c9a45c, metalness 1, roughness about 0.25) with raised outline walls and flat glossy
> enamel fills between them (cream #f6efe0, a little navy #27364f, clearcoat high). Exactly one enamel cell is
> coral (#e74c3c). The badge lies on natural linen (#e9dfcc) and fills 60 percent of the frame width. Light with
> one small soft key from the upper left, key to fill about 4:1. Camera: fov 21, almost top-down, depth of field
> on. Motion: over the shot the badge tilts 10 degrees and back so a single bright highlight sweeps across the
> metal once and crosses the main word at the moment the caption names it. One caption group on the linen below
> (Inter 800, ink #1d1b18). Use only marks we own. House rules: no faces or hands, no third-party marks, no em
> dashes in copy, eased keys, hard cuts. Validate, render one still, and report what you see before animating.

## 09 Gumdrop

- Pitch: game pieces as soft translucent sweets on a pale counter, glowing where light passes through them.
- Use for: casual and puzzle game ads, reward and streak moments, playful hooks.
- World and materials: gummy-like pieces 2 to 3 cm wide with rounded edges, sugar-frosted or glossy, sitting on a
  matte pastel counter. Light passes through and tints the shadow.
- Light: one key from behind and above (a three-quarter back light) so pieces glow at the edges, plus a white card
  bounce in front. Target 3:1.
- Camera: 65 mm macro (fov 30), low, 15 degrees above the counter, gentle push.
- Motion rule: pieces squash on landing and wobble twice before settling. Matches merge with a soft bulge. Bounce
  means success; a piece that does not bounce is wrong.
- Type and captions: Poppins 800 or Montserrat 900, rounded and friendly, in ink on the counter.
- Palette: counter `#f6ebe0`, mint `#9fe0c2`, lemon `#f7dd72`, grape `#b79be8`, sky `#8fd0f2`. Reserved accent:
  coral `#e74c3c` for the winning piece.
- Unreal vs preview: Unreal: subsurface or thin translucent materials with Lumen, coloured translucent shadows,
  DOF at about f/2.8. Preview: `transmission` with low roughness gives a glassy stand-in but no subsurface glow
  and no tinted shadows; squash is animatable with scale keys.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Gumdrop" style. Game moment: [THE MOVE OR MATCH TO SHOW, FROM THE REAL GAME]. The pieces are soft translucent
> sweets, 2.5 cm wide rounded shapes (rounded boxes, spheres and capsules), in mint #9fe0c2, lemon #f7dd72, grape
> #b79be8 and sky #8fd0f2, on a matte pale counter (#f6ebe0) that fills the frame. Use transmission and low
> roughness so they read as jelly. Light with one key from behind and above so edges glow, with a soft front
> fill, key to fill about 3:1. Camera: fov 30, low, 15 degrees above the counter, depth of field on, a slow
> eased push. Motion: pieces drop in and squash (scale y to 0.8, x and z to 1.1) then wobble twice and settle;
> the matching set bulges together and turns coral (#e74c3c), the only coral in frame. Arrange the pieces so
> they fill the lower two thirds and leave one clean band for a caption (Poppins 800, ink #1d1b18). House
> rules: no faces or hands, no third-party marks, no em dashes in copy, eased keys, hard cuts. Validate, render
> one still, and report what you see before animating.

---

# Group C. Motion with a cause

Desk instruments. Nothing moves unless something on screen made it move, and where it comes to rest is the point.

## 10 Tipping Point

- Pitch: a brass balance scale on a desk weighs two things, and the beam tells you which one wins.
- Use for: AI news comparisons (model against model, cost against benefit), before and after, pricing arguments.
- World and materials: a small laboratory balance: brass beam, two shallow pans on fine chains, a turned timber
  base. On the pans sit real stand-in objects (stacks of coins, a paper stack, labelled blocks).
- Light: one soft key from the left. Target 3:1. Pale wall behind, soft.
- Camera: 85 mm (fov 24), level with the beam, locked. The beam is the only horizon in frame.
- Motion rule: the beam moves only when a weight is added, overshoots a little and settles. The final angle is the
  conclusion; never animate the beam without a cause on screen.
- Type and captions: a small paper tag on each pan names the two sides (Inter 600). Caption chip names the winner.
- Palette: wall `#f1e6d2`, brass `#c9a45c`, timber `#b98d5e`, paper `#fbf8f1`. Reserved accent: coral `#e74c3c`
  for the weight that tips it.
- Unreal vs preview: Unreal: polished brass with Lumen reflections, fine chain geometry, shallow DOF. Preview:
  metal reads fine; chains are thin cylinders; settle motion needs hand keys (use `back` or `elastic` easing).
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Tipping Point" style. Comparison: [SIDE A] against [SIDE B], and the sourced fact that decides it: [FACT].
> Build a brass balance scale about 30 cm tall on a turned timber base: a central post, a beam that pivots at
> its centre, and two shallow pans hanging from thin rods. It stands on a pale desk in front of a soft cream
> wall (#f1e6d2) and fills 70 percent of the frame height. Each pan carries simple real objects that stand for
> its side, with a small paper tag naming it. Light with one soft key from the left, key to fill about 3:1.
> Camera: fov 24, level with the beam, locked, depth of field on. Motion: the scale starts level; objects are
> set on each pan in turn and the beam answers each one with a small tilt, an overshoot and a settle; the last
> object is coral (#e74c3c) and tips the beam for good. Nothing else is coral. One caption group names the
> result (Inter 800, ink #1d1b18). House rules: no faces or hands, no third-party marks, no em dashes in copy,
> no invented numbers, eased keys, hard cuts. Validate, render one still, and report what you see before
> animating.

## 11 Orrery

- Pitch: a tabletop clockwork model where everything a studio makes circles one small centre.
- Use for: agency promos ("one idea, many outputs"), service menus, ecosystem and workflow overviews.
- World and materials: a turned brass hub on a pale stone base, thin arms of different lengths, each ending in a
  small real object (a tiny book, a phone-shaped slab, a film frame, a speaker cone). Gears visible under the hub.
- Light: one soft key from the upper left, with the hub catching the brightest highlight. Target 3:1.
- Camera: 75 mm (fov 27), 25 degrees above, slow arc of no more than 15 degrees.
- Motion rule: arms turn at different steady speeds; when the voice names a service, its arm arrives at the front
  and the rest keep turning. Being nearest the lens means "this one now".
- Type and captions: tiny engraved labels on each arm (Inter 600, uppercase, spaced). Caption chip names the
  service at the front.
- Palette: base `#ece4d6`, brass `#c9a45c`, steel `#b9bcc0`, wall `#f3ead9`. Reserved accent: coral `#e74c3c` for
  the hub, the "one idea" at the centre.
- Unreal vs preview: Unreal: metal with Lumen reflections, DOF racking between arms, motion blur on fast arms.
  Preview: parented groups with `spin` do the mechanism directly, which makes this cheap to prototype; small
  models may need to be built from primitives or sourced as GLB.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Orrery" style. Centre idea: [ONE IDEA]. Things that orbit it: [FOUR TO SIX OUTPUTS OR SERVICES]. Build a
> tabletop mechanism about 40 cm wide on a pale stone base (#ece4d6): a coral hub (#e74c3c) at the centre, and
> one thin brass arm (#c9a45c) per output, each a different length and height, parented to a spinning null so
> the arms turn at different steady speeds. Each arm ends in a small recognisable object for that output, built
> at toy scale from simple solids, with a tiny label. Soft cream wall behind. Light with one soft key from the
> upper left, key to fill about 3:1. Camera: fov 27, 25 degrees above, depth of field on, a slow eased arc of
> 12 degrees. Time the spins so that each output reaches the front, nearest the lens and in focus, when its
> caption appears. Only the hub is coral. One caption group at a time (Inter 800, ink #1d1b18). House rules: no
> faces or hands, no third-party marks, no em dashes in copy, eased camera keys, hard cuts. Validate, render one
> still, and report what you see before animating.

## 12 Flip Deck

- Pitch: a thick stack of drawn cards flips past a metal stop, and the drawing comes alive like a flipbook.
- Use for: cartoon series promos, character introductions, "how it is animated" beats, before and after sequences.
- World and materials: a block of 60 to 100 cards on a small spindle or in a clamp, cream card stock with printed
  frames, a brass stop finger, a wooden base. Card edges show as a striped block.
- Light: soft key from the upper right, so the flipping cards flicker through highlight. Target 2.5:1.
- Camera: 65 mm (fov 30), slightly above, locked on the card face. One cut to a macro of the edges.
- Motion rule: cards fall at 12 per second, and the drawing only moves while the cards flip. When the deck stops,
  the picture stops: the stop frame is the punchline or the title.
- Type and captions: title lettering on the last card in Permanent Marker or Bebas Neue. Captions below the base.
- Palette: card `#f8f1e2`, base timber `#c79f6c`, brass `#c9a45c`, line ink `#2a2622`. Reserved accent: coral
  `#e74c3c` as the one spot colour in the drawing.
- Unreal vs preview: Unreal: individual card meshes with motion blur and real shadows between cards. Preview: an
  image sequence on one plane (the `video` layer accepts frame sequences) plus a few rotating card planes sells
  it; a true 80-card stack is heavy and unnecessary for a proof.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs "Flip
> Deck" style. Animation to show: [THE DRAWN SEQUENCE, AS AN IMAGE SEQUENCE OR A LIST OF FRAMES]. Build a
> mechanical flipbook on a wooden base (#c79f6c): a block of cream cards (#f8f1e2) 9 cm wide held on a spindle,
> a brass stop finger at the top, and the card edges visible as a thick striped block. The front card fills 65
> percent of the frame width. The drawings are simple ink line art (#2a2622) with one coral spot colour
> (#e74c3c); characters are animals, objects or robots. Light with one soft key from the upper right, key to
> fill about 2.5:1. Camera: fov 30, slightly above, locked. Motion: cards flip forward at 12 per second, each
> one rotating down past the stop, so the drawing animates on twos; the deck slows over the last five cards and
> stops on a title card, which holds. The picture must not move unless cards are flipping. One caption group
> below the base (Inter 800, ink #1d1b18). House rules: no human faces or hands, no third-party marks, no em
> dashes in copy, hard cuts. Validate, render one still, and report what you see before animating.

---

# Group D. A place you could stand in

Small real places with a front, a back and a reason to exist.

## 13 Backlot

- Pitch: a miniature film set seen honestly: painted flats, timber braces, a taped mark on the floor.
- Use for: microdramas (the location is the character), series title cards, "made by one studio" agency beats.
- World and materials: plywood flats painted as a room or street front, braced from behind with timber struts,
  sandbag-shaped weights, a canvas floor with tape marks, one practical-looking prop per scene.
- Light: one large soft key from the front left, as if from a single studio lamp. Target 3:1. The world stays pale:
  flats are painted in light tones.
- Camera: 35 to 50 mm (fov 38 to 50) for the set, then one move that travels past the edge of a flat to show the
  braces behind it.
- Motion rule: the camera crossing the edge of a flat is the reveal: front means story, back means how it was
  made. Use it once per film.
- Type and captions: stencil-style title on a flat (Oswald 700, uppercase) or a taped paper label; captions in
  Inter 800.
- Palette: canvas floor `#e8dcc6`, plywood `#d8b98a`, painted flats in two pale tones chosen per story, tape
  `#f8f1e4`. Reserved accent: coral `#e74c3c` for one door, one window frame or one tape mark.
- Unreal vs preview: Unreal: Lumen bounce between flats sells the scale, plus plywood and paint normals and a
  miniature-style shallow DOF. Preview: boxes and planes with colour textures block it well; the scale cue from
  DOF works; bounce light does not.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Backlot" style. Location and beat: [THE PLACE, AND WHAT THE AUDIENCE SHOULD FEEL]. Build a miniature film set
> about 1.2 m wide on a canvas floor (#e8dcc6): two or three flat plywood walls painted in pale tones to
> suggest the location, each only 2 cm thick, held up from behind by angled timber braces and small weights.
> Add one prop the script names, and tape marks on the floor. Exactly one element is coral (#e74c3c), for
> example a door. Light with one large soft key from the front left, key to fill about 3:1, keeping the whole
> set light in tone. Camera: start square on the set (fov 42) so it reads as a real place and fills the frame,
> then make one eased move sideways and around the end of a flat until the unpainted plywood back and its
> braces are in view. Use depth of field so it reads as a miniature. No people are on the set. End with the
> title on a taped paper label (Oswald 700, uppercase) and one caption group (Inter 800, ink #1d1b18). House
> rules: no faces, hands or figures, no third-party marks, no em dashes in copy, eased keys, hard cuts.
> Validate, render one still, and report what you see before animating.

## 14 Shopfront

- Pitch: a small shop window display seen from the pavement, with the product on risers behind the glass.
- Use for: game launches, book series, seasonal bundles, "new this week" posts.
- World and materials: a painted timber window frame, a pane of glass with faint reflections, a shallow display
  floor with stepped risers, hand-lettered price-style cards (words, not prices, unless real), a striped awning
  edge at the top of frame.
- Light: daylight from above the awning as the key, falling into the window. Target 3:1. Bright and cheerful.
- Camera: 50 mm (fov 36), straight on from the pavement, slow push toward the glass. A slight sideways drift makes
  the reflection slide.
- Motion rule: the reflection on the glass moves against the display as the camera drifts. That sliding layer is
  what says "window". Items inside do not move, except one card that flips to change the message.
- Type and captions: sign-painter lettering on the glass or cards (Satisfy for script, Bebas Neue for block).
- Palette: frame paint `#dfeee6` (pale mint), display floor `#f6efe2`, awning stripe `#f6efe2` and accent.
  Reserved accent: coral `#e74c3c` for the awning stripe and one card.
- Unreal vs preview: Unreal: real glass with Lumen reflections of a simple street card, soft sky light, DOF.
  Preview: transmission glass gives a weak version; fake the reflection with a low-opacity 2D image layer in
  `screen` blend that drifts with the camera.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Shopfront" style. On display: [THE PRODUCT OR SERIES, WITH REAL FILES AND SIZES]. Build a small shop window
> seen straight on from outside: a painted timber frame in pale mint (#dfeee6) that bleeds off the frame edges,
> a sheet of glass, and behind it a shallow display floor (#f6efe2) with two or three stepped risers. Stand the
> products on the risers at real size so the hero item is the largest thing in frame and the group fills the
> window. A coral and cream striped awning edge (#e74c3c) hangs across the top. Add one or two small display
> cards with short hand-lettered words. Light with bright daylight from above and in front, key to fill about
> 3:1. Camera: fov 36, a slow eased push of 6 cm with a 2 cm sideways drift; add a faint reflection layer on
> the glass that slides the opposite way. One card flips once to change its message. One caption group (Inter
> 800, ink #1d1b18) on the sill below the glass. House rules: no faces or hands, no third-party marks, no em
> dashes in copy, no invented prices, eased keys, hard cuts. Validate, render one still, and report what you
> see before animating.

---

# Group E. The words are the object

The copy itself is printed, typed or fed out as a physical thing.

## 15 Broadsheet

- Pitch: the story is a real newspaper page on a table, and the camera reads it like an editor would.
- Use for: AI news, weekly roundups, "what happened and why it matters" explainers.
- World and materials: newsprint with a soft grey-cream tone, a centre fold, coarse halftone dots in pictures, ink
  that is slightly soft at the edges, a second section folded underneath. Pictures show objects, charts and
  places only.
- Light: soft daylight from the upper left, low enough to lift the fold. Target 2.5:1.
- Camera: 85 mm macro (fov 24), drifting across columns, then pulling back to the whole page. Focus plane a few
  centimetres deep.
- Motion rule: the camera travels the page in reading order, and one hand-drawn pencil circle or underline draws
  itself onto the line that matters. The mark is the opinion; the page is the fact.
- Type and captions: headline in Playfair Display 800 or DM Serif Display, body in Merriweather, set in real
  columns. Caption chips only for Reels, placed in the page margin.
- Palette: newsprint `#ebe5d8`, ink `#23211f`, table `#e3d3b8`. Reserved accent: coral `#e74c3c` for the pencil
  mark only.
- Unreal vs preview: mostly a texture job, so both engines do it. Build the page as one high-resolution texture.
  Unreal adds paper normal, a real fold with soft self-shadow and better DOF. In the preview, draw the pencil
  circle as a 2D shape with an animated `progress` or a wipe reveal.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Broadsheet" style. Story: [HEADLINE, THREE SOURCED FACTS, AND THE ONE LINE THAT MATTERS]. Lay out a real
> newspaper page as a single large texture: a serif headline (Playfair Display 800), a standfirst, three or
> four columns of body text (Merriweather) that actually says the facts, and one halftone picture of an object
> or chart. Newsprint tone #ebe5d8, ink #23211f. Map it onto a sheet with a gentle centre fold, lying on a pale
> table (#e3d3b8), with a folded second section showing at one edge. Light with soft daylight from the upper
> left, key to fill about 2.5:1. Camera: start macro on the headline (fov 24, depth of field on, the page
> bleeding off frame), drift down the first column in reading order, then ease back to show the whole page
> filling the frame. As the camera reaches the key line, a coral pencil circle (#e74c3c) draws itself around
> it; that is the only coral in the film. Every fact printed must be real and sourced; no invented quotes,
> names or numbers. House rules: no faces or hands, no third-party marks or mastheads, no em dashes in copy,
> eased keys, hard cuts. Validate, render one still, and report what you see before animating.

## 16 Paper Feed

- Pitch: a small desk printer feeds out a strip of paper, and the script arrives on it line by line.
- Use for: AI news tickers, changelogs, "this film is a text file" agency beats, prompts and outputs.
- World and materials: a plain cream-enamel printer body with a slot (in-house model, no brand marks), an 8 cm
  wide paper roll with a soft curl, monospaced type printed in dark ink, a torn serrated edge.
- Light: soft key from the left, with the paper curl catching a gradient. Target 3:1.
- Camera: 65 mm macro (fov 30), following the leading edge of the paper as it grows, then holding as it curls.
- Motion rule: paper advances in line-height steps with a tiny pause per line. Reading speed is feed speed. A tear
  means "done".
- Type and captions: JetBrains Mono on the paper, because here it is the real thing. Captions in Inter 800 on the
  desk.
- Palette: desk `#efe4cf`, printer `#f3ead9`, paper `#fbf8f1`, ink `#2a2622`. Reserved accent: coral `#e74c3c`
  for one printed line.
- Unreal vs preview: Unreal: a curved paper mesh with a paper normal and slight translucency, DOF. Preview: the
  strip can be a plane with a tall texture whose scale and position are keyed in steps (use `hold` easing); the
  curl needs a few angled segments.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Paper Feed" style. Lines to print: [SIX TO TEN SHORT LINES, AND WHICH ONE IS THE KEY LINE]. On a pale desk
> (#efe4cf) sits a small plain printer body in cream enamel (#f3ead9), built from rounded boxes with a paper
> slot and no logos, labels or buttons with legends. From the slot comes a strip of paper 8 cm wide (#fbf8f1)
> printed in JetBrains Mono, dark ink #2a2622. The strip feeds toward the camera in steps of one text line
> with a short hold after each, lies along the desk and lifts into a soft curl at its free end. The key line
> prints in coral (#e74c3c); nothing else is coral. Light with one soft key from the left, key to fill about
> 3:1. Camera: fov 30, low and close, depth of field on, tracking the newest line so it is always sharp and
> large; the strip runs diagonally and bleeds off frame. After the last line the paper tears along a serrated
> edge and settles. One caption group on bare desk (Inter 800, ink #1d1b18). House rules: no faces or hands,
> no third-party marks, no em dashes in copy, eased or held keys, hard cuts. Validate, render one still, and
> report what you see before animating.

---

# Group F. The lens does the work

Ordinary sets made cinematic by where the camera stands and where the light is not.

## 17 Thin Focus

- Pitch: extreme close-up with a focus plane a few millimetres deep, where a pull of focus is the reveal.
- Use for: agency promos, product detail, any shot whose hero is small (a typed line, a print, a stitched edge).
- World and materials: whatever is already there, but it must survive macro: real thickness on paper, bevels on
  edges, texture on surfaces. If a surface has no detail, do not shoot it this close.
- Light: the scene's existing key, with a white card as fill. Target 3:1. Speculars become soft discs.
- Camera: 65 to 100 mm macro (fov 21 to 30), lens 5 to 15 cm from the subject, oblique 30 to 45 degrees so depth
  falls off across the frame. Pushes of 2 to 4 cm only.
- Motion rule: focus moves, the camera barely does. Focus goes from the thing that caused it to the thing that
  resulted (key to screen, tape to print, spine to title), so each pull is a small "because".
- Type and captions: one caption group on a soft out-of-focus area that is pale and even. Never over detail.
- Palette: inherits the film's palette. Reserved accent: the film's own accent, coral `#e74c3c` by default, placed
  on the in-focus subject.
- Unreal vs preview: Unreal: physical camera with a wide aperture and many DOF samples in Movie Render Queue for
  clean bokeh. Preview: `dof`, `focus` and `aperture` are animatable and good enough to judge the pull; bokeh
  shape and edge quality are rougher.
- Production prompt:

> Rebuild this Motion Foundry shot (scene JSON version 2, 1 unit = 10 cm) in the Battle Labs "Thin Focus" style
> without changing its set, light direction, palette or copy. Shot: [SCENE FILE AND WHAT THE HERO IS]. Move the
> camera to macro distance: fov between 21 and 30, lens 5 to 15 cm from the hero, 30 to 45 degrees oblique, so
> the hero fills at least 70 percent of the frame width and something nearer the lens goes soft in the
> foreground. Turn depth of field on with a wide aperture so the focus plane is only a few millimetres to a
> couple of centimetres deep. Animate focus, not position: start sharp on the cause (for example the keys, the
> tape, the spine) and pull to the result (the typed line, the print, the title) with an eased move that ends
> as the caption's key word appears. Limit camera travel to a 2 to 4 cm push. Make sure the caption sits over a
> pale, even, out-of-focus area and that no in-focus detail is behind it. Do not add props or lights. House
> rules: no faces or hands, no third-party marks, no em dashes in copy, eased keys, hard cuts. Validate, render
> stills at the start and end of the pull, and report what you see before animating.

## 18 Lamp Pool (LOW-KEY)

- Flag: low-key, dark ground. Casey's default is light. Use only when the film is about night, focus or secrecy,
  and say so in the brief.
- Pitch: one desk lamp makes a warm pool on a work surface and everything outside it falls away.
- Use for: late-night build stories, premium agency teasers, the darker register of the earlier keyboard and
  starburst film.
- World and materials: walnut or dark linoleum desk, a metal lamp shade (in-house model), a laptop or notebook,
  a brass object or two for speculars.
- Light: one warm practical (about 2700 K, `#ffc98a`) as the key. Target 8:1 or more. Keep some detail in shadow.
- Camera: 85 mm (fov 24), low, slow push. Speculars and screen glow do the sparkle.
- Motion rule: things matter when they enter the pool. Slide the subject into the light, or tilt the lamp; never
  fade things up.
- Type and captions: one serif line, small and low (Bodoni Moda italic), in warm cream. No chips.
- Palette: desk `#3a2a1f`, shadow `#15110e`, lamp light `#ffc98a`, cream type `#f3e6cf`. Reserved accent: gold
  `#c8a97e` (coral reads too hot under warm light).
- Unreal vs preview: Unreal: spot or rect light inside the shade, Lumen for bounce off the desk, light
  volumetrics, bloom on the bulb. Preview: a spot light with bloom works as a sketch; falloff and bounce are
  crude, and dark gradients band, so add grain.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs "Lamp
> Pool" style. This is a deliberate low-key scene. Subject: [THE OBJECT OR SCREEN THAT MATTERS]. A dark walnut
> desk (#3a2a1f) fills the lower two thirds of the frame; the background falls to near black (#15110e) but not
> pure black. A plain metal desk lamp with no markings stands at one side and is the only light: a warm spot
> (#ffc98a) aimed down so it makes one clear pool about 40 cm wide with soft edges. Aim for key to fill of 8:1
> or more while keeping a little detail in the shadows. The subject starts half outside the pool and slides
> into it with an eased move, so the reveal is caused by position, not by a fade. Add one small brass object
> at the pool's edge for a highlight. Camera: fov 24, low, depth of field on, a slow 4 cm push. One line of
> type, small and low: Bodoni Moda italic in cream #f3e6cf, with the accent word in gold #c8a97e. Light grain
> to stop banding, gentle bloom on the lamp only. House rules: no faces or hands, no third-party marks, no em
> dashes in copy, eased keys, hard cuts, no fade to black. Validate, render one still, and report what you see
> before animating.

## 19 Beam (LOW-KEY)

- Flag: low-key, dim room. Use on purpose only.
- Pitch: a slide projector throws the picture onto a pale wall across a dim room, and the image is light itself.
- Use for: microdrama title cards and recaps, "previously" beats, AI news retrospectives, case-study stills.
- World and materials: a dim room with a pale wall, a plain projector body on a stand (in-house model), dust in
  the beam, the projected image with soft corners and a slight keystone.
- Light: the projector is the key, and its bounce off the wall is the fill. Target 6:1. The wall keeps the frame
  from going black: at least a third of the frame is the bright image.
- Camera: 35 to 50 mm (fov 38 to 50), behind and beside the projector, locked. One cut to the wall square on.
- Motion rule: the image changes with a mechanical slide change: a beat of white light, a small sideways shove,
  the next picture. The click is the cut, so it replaces editing inside the scene.
- Type and captions: titles are inside the slides (Bebas Neue or Playfair Display). Captions, if any, in cream on
  the dark lower band.
- Palette: room `#2b2622`, wall in beam `#f6ecd8`, projector `#8c867c`. Reserved accent: coral `#e74c3c` inside
  the slide artwork only.
- Unreal vs preview: Unreal: a spot light with a light-function material projects the slide for real, with
  volumetric fog for the beam and Lumen bounce. Preview: put the slide as an emissive textured plane on the wall
  and fake the beam with a low-opacity cone; `volumetricFog` and `lightShafts` exist in the schema but were not
  tested for this.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs "Beam"
> style. This is a deliberate low-key scene. Slides to show: [THREE TO FIVE IMAGES OR TITLE CARDS WE OWN]. A
> dim room (#2b2622) with one pale wall. A plain projector body with no markings sits on a stand in the lower
> foreground, soft and out of focus. Its beam crosses the room and lands as a bright rectangle with soft
> corners and a slight keystone, covering at least a third of the frame; the slide artwork appears inside it
> as an emissive image, warm white point #f6ecd8. Let the lit rectangle spill a little light onto the nearby
> wall and floor so the room keeps shape, key to fill about 6:1. Show the beam as a faint cone with slow
> drifting dust. Camera: fov 42, locked, behind and to one side of the projector. Slide changes are
> mechanical: 3 frames of plain white light, a 1 cm sideways shove, then the next slide; time each change to a
> click in the sound. Coral (#e74c3c) may appear only inside the slide art. The slides contain no people.
> House rules: no faces or hands, no third-party marks, no em dashes in copy, hard cuts, no fade to black.
> Validate, render one still, and report what you see before animating.

---

# Version 2 additions (styles 20 to 37)

Written 2026-11-27, from scratch, for Battle Labs. The starting point was only the one-line idea summaries in our
own words, kept in private notes (for example "a tabletop mechanism whose motion IS the explanation"). The public
page was not reopened, and none of its style names, descriptions or prompt text are used. Every medium, name, rule
and prompt below is ours. They are filed under this library's own groups, plus one new group (G).

Proofs (2026-11-27): every style 20 to 37 has a preview still at `proofs/<slug>.png`, built by
`proofs/build_<slug>.py`, validated clean and checked by eye. Overview sheet: `proofs/v2-sheet.png`. Honest limits
of the preview, per style: Purl needs Unreal for wool fuzz; Lightbox does not truly glow (backlit sheets washed out
the colour); Lump Sugar reads as matte cubes (no translucency); Cutaway's room lights leak through walls; Bumper
Table leaves out the glass (it scrambled the preview); 3D text uses the renderer's fixed font, not Inter.

# Group A additions. Light does the work

## 20 Lightbox

- Pitch: everything sits on a glowing white light table, so light comes up through the work instead of falling on it.
- Use for: KDP interior pages, printables, transparency and "behind the scenes" shots, Etsy digital downloads.
- World and materials: a frosted acrylic light table filling the frame, film-thin printed sheets, tracing film,
  a loupe, two paper clips. Thin sheets glow; thick objects go dark against the glow.
- Light: the main source is the table itself (emissive, warm white `#fff8ec`). A low warm room key from upper right
  at about a quarter of the table's brightness gives the tops of objects shape. Target: subject edges read as
  clean dark lines on light, never murky.
- Camera: top-down or 20 degrees off top, fov 34, slow 3 percent push or locked.
- Motion rule: a sheet slides onto the table and its image "switches on" as light passes through it. That moment is
  the reveal.
- Type and captions: Inter 800 ink caption printed on a sheet of film lying on the table, so the caption glows too.
- Palette: table glow `#fff8ec`, frame aluminium `#c9c6bf`, ink `#1d1b18`. Reserved accent: coral `#e74c3c`.
- Unreal vs preview: Unreal: emissive surface plus a rect light under it, translucent sheets with a little
  scattering. Preview: an emissive plane plus a weak point light underneath; sheets use transmission 0.4 to 0.6 and
  low roughness; bloom low (0.2) so the glow does not wash out ink.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Lightbox" style. Subject: [THE PAGES OR PRINTS]. A frosted light table fills the frame (emissive #fff8ec,
> emissive intensity about 1.2, roughness 0.6) inside a thin brushed aluminium rim (#c9c6bf, metalness 0.8).
> Camera straight down or 20 degrees off top, fov 34. Lay the subject on the table as thin printed sheets with
> transmission 0.5 so their images glow, overlapping so the hero sheet covers about half the frame. Add a loupe
> and two clips as the only props. A low warm key (#ffe6c4) from upper right at about a quarter of the table's
> brightness; bloom 0.2. Motion: the hero sheet slides in on an eased 0.5 s move and settles. One caption group
> printed on a clear film strip on the table (Inter 800, ink #1d1b18, key word in a coral #e74c3c chip).
> House rules: no faces or hands, no third-party marks, no em dashes in copy, eased keys, hard cuts. Validate,
> render one still, and report what you see before animating.

## 21 Paper Sweep

- Pitch: one hero object on a seamless curve of coloured paper in a quiet photo studio, lit by one huge window-like
  softbox.
- Use for: product launches, app icons as physical objects, agency promos, one-object hooks.
- World and materials: a curved paper backdrop in a single pastel (default warm apricot `#f6d2b4`), one painted
  wooden plinth, the hero object at real scale. Nothing else on set.
- Light: one large soft key from 45 degrees left and above, a white bounce card right (fill about a third of the
  key), and a thin warm rim from behind on the hero's edge. Target 3:1.
- Camera: fov 28, eye level with the hero, a slow 6 degree orbit or a slow push. Never handheld.
- Motion rule: only the hero moves (a quarter turn, a lift, a lid opening). The set never moves.
- Type and captions: Inter 800 caption on the bare sweep above or below the plinth, ink on pastel.
- Palette: sweep `#f6d2b4` (or one other pastel per film), plinth `#fbf3ea`, ink `#1d1b18`. Reserved accent: coral
  `#e74c3c`, never the sweep colour.
- Unreal vs preview: Unreal: rect key with a large source, Lumen bounce tinting the hero's underside with the sweep
  colour. Preview: directional key with wide shadow softness, hemisphere with ground set to the sweep colour for the
  bounce tint.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Paper Sweep" style. Subject: [ONE HERO OBJECT]. A seamless curved paper backdrop (#f6d2b4, roughness 0.95)
> fills the frame with no visible edges, floor curving up into wall. A painted plinth (#fbf3ea) in the centre
> holds the hero at real scale, the hero filling about 55 percent of frame width. Key: one soft directional from
> 45 degrees left and above (wide shadow softness), fill from a white bounce on the right at about a third of the
> key, a thin warm rim (#ffd9a8) from behind. Hemisphere ground colour = sweep colour for the bounce tint.
> Camera fov 28 at hero height, a slow eased 6 degree orbit. Only the hero animates. One caption group on bare
> sweep (Inter 800, ink #1d1b18, key word in a coral #e74c3c chip). House rules: no faces or hands, no
> third-party marks, no em dashes in copy, eased keys, hard cuts. Validate, render one still, and report what
> you see before animating.

## 22 Cyanotype

- Pitch: the picture is a sun print: white shapes left on cyan-blue paper where objects blocked the light.
- Use for: "how it was made" stories, blueprints of a process, botanical or calm explainer moments, KDP covers.
- World and materials: a sheet of treated watercolour paper on a board, flat cut-outs and real small objects
  (leaves, a key, a ruler, letter stencils) lying on it, a sheet of glass pressing them down.
- Light: bright midday sun straight down, slightly warm. The paper is the colour story: Prussian cyan where exposed,
  paper white where covered.
- Camera: top-down, fov 36, locked; or a slow 4 percent push.
- Motion rule: the reveal is the lift. Objects are lifted off and the white print they leave behind is the
  message. Exposure can also be shown as the paper slowly deepening from pale to full cyan.
- Type and captions: the key word itself is printed as a white stencil shape in the cyan. Any second caption sits
  on the bare board edge in Inter 800 ink.
- Palette: cyan `#2a5fa0` deepening to `#1f4c86`, paper white `#f7f4ec`, board birch `#e6d8bf`. Reserved accent:
  coral `#e74c3c`, used once on the board, never on the print.
- Unreal vs preview: Unreal: paper normal and a faint edge bleed on the white shapes. Preview: the white shapes are
  a 2D layer (multiply off, normal blend) or a texture on the paper plane; animate the paper colour for exposure.
  The preview has no print filter, so the look lives in the textures, not in post.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Cyanotype" style. Subject: [THE SHAPES OR WORD TO PRINT]. Top-down camera, fov 36, over a birch board
> (#e6d8bf) holding a sheet of paper that fills about 80 percent of the frame. The paper starts pale (#bcd0e6)
> and deepens over 1.5 s to cyan #2a5fa0. On it lie flat cut-out shapes and one or two small real objects that
> spell the subject, under a sheet of clear glass (transmission 0.9, roughness 0.05). Light: a slightly warm
> directional straight down, crisp shadows. At the beat, lift the objects up and out of frame on eased moves to
> reveal white prints (#f7f4ec) of their shapes on the cyan, applied as a texture or 2D layer on the paper.
> One caption group on the board edge (Inter 800, ink #1d1b18, key word in a coral #e74c3c chip). House rules:
> no faces or hands, no third-party marks, no em dashes in copy, eased keys, hard cuts. Validate, render one
> still, and report what you see before animating.

# Group B additions. Workshop trades

## 23 Sampler

- Pitch: the image is cross-stitched on an embroidery hoop, every pixel a little X of thread.
- Use for: cross-stitch and craft products, Etsy pattern listings, cosy KDP covers, warm brand stories.
- World and materials: linen-weave fabric stretched in a wooden hoop, stitched area made of thread X's in raised
  relief, a needle parked in the fabric with a tail of thread, a small pair of scissors beside it.
- Light: soft warm window key from the left at a low angle so each stitch casts a tiny shadow. Target 3:1.
- Camera: starts at macro (one stitch fills the frame) and pulls back until the whole picture reads; fov 30.
- Motion rule: the picture fills in row by row as if being stitched, or the camera pull-back is the reveal.
- Type and captions: the key word stitched in the accent thread; other captions in Inter 800 on bare tabletop.
- Palette: linen `#efe5d2`, hoop beech `#d9b98c`, thread colours from the subject, ink `#1d1b18`. Reserved accent:
  coral `#e74c3c` thread, used for one word or one shape.
- Unreal vs preview: Unreal: a thread normal map and fuzz on the stitches. Preview: each stitch is two crossed thin
  boxes with roughness 0.9 (instanced from a grid); keep the count under a few thousand by stitching only the
  hero area and using a flat texture for distant fill.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Sampler" style. Subject: [THE PICTURE OR WORD TO STITCH, AS A SMALL PIXEL GRID]. A linen fabric disc
> (#efe5d2, roughness 0.95) in a beech hoop (#d9b98c) lies on a table, hoop filling about 75 percent of frame
> width. Build the subject as cross stitches: each cell is two thin crossed boxes raised slightly off the fabric,
> coloured from the grid, roughness 0.9. A needle sits in the fabric with a short thread tail. Warm key
> (#ffe2b8) from the left at a low angle so stitches cast small shadows; low fill. Camera fov 30, starting close
> enough that about 6 stitches fill the frame width and pulling back on an eased 1.5 s move until the whole hoop
> is in frame. Stitch the key word in coral #e74c3c thread. Caption on the bare table (Inter 800, ink #1d1b18).
> House rules: no faces or hands, no third-party marks, no em dashes in copy, eased keys, hard cuts. Validate,
> render one still, and report what you see before animating.

## 24 Stamp Pad

- Pitch: words and icons are rubber stamps pressed onto paper, and each press leaves a slightly imperfect inked
  mark.
- Use for: AI news "approved / shipped / new" beats, checklists, pricing, quick listicles.
- World and materials: a kraft or cream paper sheet, chunky wooden-handled rubber stamps, an ink pad in a tin, the
  printed impressions with uneven ink and a faint halo.
- Light: bright neutral overhead key slightly from the top of frame, soft. Target 2.5:1.
- Camera: top-down or 30 degrees oblique, fov 32, locked between presses.
- Motion rule: one press per beat, timed to a thump in the sound: the stamp drops, squashes 3 percent, lifts, and
  the mark is there. Never two stamps moving at once.
- Type and captions: the stamped words are the captions. Use a bold slab or grotesk in the stamps; Inter 800 for
  anything that is not stamped.
- Palette: paper `#f3ead9`, kraft `#d8bf98`, stamp ink navy `#26324a`, wood `#b98a5a`. Reserved accent: coral
  `#e74c3c` ink for one stamp only.
- Unreal vs preview: Unreal: decal impressions with a grainy alpha. Preview: each mark is a textured plane (ink
  texture with speckle) that appears on the contact frame; the stamp is a box handle plus a text3d face.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Stamp Pad" style. Subject: [THE WORDS OR ICONS, ONE PER BEAT]. A cream paper sheet (#f3ead9, roughness 0.9)
> fills the frame on a kraft desk (#d8bf98). Camera top-down or 30 degrees oblique, fov 32, locked. For each
> beat, a wooden-handled stamp (#b98a5a) drops from out of frame, squashes 3 percent on contact, and lifts away
> on eased keys; on the contact frame a textured ink mark appears (navy #26324a, speckled, slightly uneven
> coverage, rotated 1 to 4 degrees). Exactly one stamp moves at a time. One mark per film is in coral #e74c3c.
> An ink tin sits at the frame edge. Soft neutral key from slightly above top of frame. Non-stamped captions in
> Inter 800 ink #1d1b18. House rules: no faces or hands, no third-party marks, no em dashes in copy, eased keys,
> hard cuts. Validate, render one still, and report what you see before animating.

## 25 Crease

- Pitch: the whole world is folded from single sheets of paper with sharp creases, no glue, no cuts.
- Use for: cartoons, kids' explainers, KDP activity books, calm product stories.
- World and materials: folded paper forms (faceted animals, houses, trees, arrows) on a paper ground. Every form is
  flat-faceted with crisp ridges and valleys; paper is matte and slightly warm.
- Light: one low warm key from the side so every facet is a different tone. That tonal mosaic is the look. Target
  3:1.
- Camera: fov 30, low and close like a tabletop, slow slides along the scene.
- Motion rule: things change by folding: a flat square creases up into a shape, an arrow folds over to point. No
  squash, no bending curves.
- Type and captions: Inter 800 caption on a folded paper tag standing in the scene.
- Palette: paper ground `#f4ede0`, folds in three to five soft pastels (mint `#cfe3d4`, apricot `#f3cfae`, sky
  `#cddcef`), ink `#1d1b18`. Reserved accent: coral `#e74c3c` on one folded form.
- Unreal vs preview: works well in both. Use flat shading (faceted meshes, not smoothed normals) so each
  facet catches light separately. Fold animation is a hinge rotation of faces about crease lines.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Crease" style. Subject: [WHAT THE FOLDED WORLD SHOWS]. Every object is a faceted folded-paper form with flat
> shading and crisp edges, built from flat polygons (no smooth curves), matte (roughness 0.95), on a paper
> ground (#f4ede0). Use three to five soft pastels (#cfe3d4, #f3cfae, #cddcef) and one coral #e74c3c form for the
> point that matters. Light with one low warm key (#ffe4bf) from the side so neighbouring facets differ clearly
> in tone; low fill. Camera fov 30, low tabletop height, an eased slow slide. The key change happens as a fold:
> faces hinge about their crease line on eased keys. A folded paper tag carries the caption (Inter 800, ink
> #1d1b18). House rules: no faces or hands (folded animals have no eyes or mouths), no third-party marks, no em
> dashes in copy, eased keys, hard cuts. Validate, render one still, and report what you see before animating.

## 26 Balsa

- Pitch: the subject is a half-built balsa wood model kit: laser-cut parts, pin-pricked plans and a few parts still
  in the sheet.
- Use for: "we build things" agency promos, how-it-works, product architecture, game level reveals.
- World and materials: a cutting mat with a printed plan, balsa sheets with parts half pressed out, assembled
  balsa frames (ribs, spars), dressmaker pins, a craft knife. Wood is pale and fibrous.
- Light: a warm work lamp from upper right plus soft daylight fill, target 3:1, shadows of thin ribs crossing the
  plan.
- Camera: fov 32, 35 degrees oblique, slow push along the model.
- Motion rule: parts pop out of their sheet and slot into the frame in order. Assembly is the story.
- Type and captions: labels printed on the plan underneath (Inter 800); one caption tag pinned to the mat.
- Palette: balsa `#ead7b4`, cutting mat sage `#9fb8a4`, plan paper `#f7f3ea`, ink `#1d1b18`. Reserved accent:
  coral `#e74c3c` on one part or one pin head.
- Unreal vs preview: Unreal: wood grain texture plus a faint fibre normal on cut edges. Preview: one wood texture
  per part, roughness 0.85; parts are extruded shapes so cut edges show.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Balsa" style. Subject: [WHAT THE MODEL IS]. A sage cutting mat (#9fb8a4) with a printed plan sheet (#f7f3ea,
> fine ink lines) fills the frame. On it stands a half-assembled balsa model (#ead7b4, wood texture, roughness
> 0.85) made of thin ribs and spars, plus one balsa sheet with remaining parts half pressed out, a few dressmaker
> pins and a craft knife. Warm key (#ffdcae) from upper right so rib shadows cross the plan; soft daylight fill;
> target 3:1. Camera fov 32, 35 degrees oblique, an eased slow push. Motion: parts lift out of the sheet and slot
> into the model in order on eased keys. One part or pin head in coral #e74c3c. Caption on a tag pinned to the
> mat (Inter 800, ink #1d1b18). House rules: no faces or hands, no third-party marks, no em dashes in copy, eased
> keys, hard cuts. Validate, render one still, and report what you see before animating.

## 27 Purl

- Pitch: everything is hand-knitted in chunky wool: hills, buildings, icons and type, with visible stitches.
- Use for: cosy cartoons, seasonal promos, kids' books, craft and gift products.
- World and materials: knitted surfaces with a stockinette V pattern, plump soft forms, a ball of yarn with a loose
  strand trailing through the scene, two wooden needles.
- Light: soft warm key from the front left, high fill (2:1) so the wool stays plush and light.
- Camera: fov 34, gentle push or slow pan, slightly above.
- Motion rule: things appear by being "knitted in": a shape grows from bottom to top along the strand.
- Type and captions: knitted letters for the key word; other captions Inter 800 on a woven label.
- Palette: oatmeal `#ece2cf`, rose `#e8b9ad`, moss `#a9bf95`, sky `#bcd3e4`, ink `#1d1b18`. Reserved accent: coral
  `#e74c3c` yarn.
- Unreal vs preview: the look needs fuzz and a knit normal map, which only Unreal has (the preview cannot do cloth
  or fuzz shading). Preview: a tiling stockinette colour texture, roughness 1.0, rounded forms; judge layout only.
  Plan this one for Unreal.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Purl" style. Subject: [THE KNITTED SCENE]. Every surface is chunky knitted wool: rounded, plump forms with a
> tiling stockinette texture (roughness 1.0) in oatmeal #ece2cf, rose #e8b9ad, moss #a9bf95 and sky #bcd3e4. A
> yarn ball sits in the foreground and a loose strand runs through the scene to the hero. Soft warm key
> (#ffe6c8) from front left, high fill for about 2:1. Camera fov 34, slightly above, eased gentle push. The hero
> grows from bottom to top as if knitted in (scale the hero up from its base on eased keys). The key word is
> knitted in coral #e74c3c yarn; a woven label carries the caption (Inter 800, ink #1d1b18). House rules: no
> faces or hands, no third-party marks, no em dashes in copy, eased keys, hard cuts. Validate and render one
> still for layout; final texture needs the Unreal pass.

# Group C additions. Motion with a cause

## 28 Sorting Office

- Pitch: a wall of wooden pigeonholes, and cards slide into the right slots as the story sorts itself out.
- Use for: "we handle all of it" agency promos, workflow and automation explainers, categories, pricing tiers.
- World and materials: an oak pigeonhole cabinet with brass label holders, index cards and envelopes, a sloped
  wooden chute feeding cards in from above.
- Light: soft warm key from upper left, slight raking so slot edges cast shadows. Target 3:1.
- Camera: fov 30, square on or 10 degrees oblique, slow climb or slide across the cabinet.
- Motion rule: each card slides down the chute and into its slot; a filled slot's label lights up in the accent.
  The pattern of filled slots is the result.
- Type and captions: words on the cards and brass labels; one Inter 800 caption on a card held in the chute.
- Palette: oak `#c99a64`, brass `#c8a86a`, card `#fbf6ea`, ink `#1d1b18`. Reserved accent: coral `#e74c3c`.
- Unreal vs preview: fine in both; brass uses metalness 0.9 roughness 0.35. Keep the cabinet inside the 1.8 m shadow
  area or split it across shots.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Sorting Office" style. Subject: [THE ITEMS AND THEIR CATEGORIES]. An oak pigeonhole cabinet (#c99a64,
> roughness 0.6) fills the frame, a grid of square slots with small brass label holders (#c8a86a, metalness 0.9,
> roughness 0.35) carrying category names. A sloped wooden chute enters from the top. Warm key (#ffdfb0) from
> upper left, raking enough that slot edges cast shadows; target 3:1. Camera fov 30, nearly square on, an eased
> slow slide. Motion: cards (#fbf6ea) with item names slide down the chute and into their slots one at a time on
> eased keys; as each lands its label gets a coral #e74c3c tab. One caption on the card in the chute (Inter 800,
> ink #1d1b18). House rules: no faces or hands, no third-party marks, no em dashes in copy, eased keys, hard
> cuts. Validate, render one still, and report what you see before animating.

## 29 Cable Run

- Pitch: little gondolas ride a wire across a tabletop landscape, each one carrying one idea from start to finish.
- Use for: process explainers (idea to script to visuals to sound), journeys, "from A to B" stories.
- World and materials: two wooden towers with pulley wheels, a taut steel wire, small painted tin gondolas, a
  tabletop landscape below in cardboard and cork.
- Light: bright late-morning sun from the right, crisp shadows of the wire and gondolas on the landscape. 3.5:1.
- Camera: fov 28, side-on following a gondola along the wire, or a slow rise from the start tower.
- Motion rule: one gondola travels per beat; each carries a card naming its stage. Arrival at the far tower is the
  payoff.
- Type and captions: stage names on cards inside the gondolas; one Inter 800 caption on the far tower's sign.
- Palette: cork `#cfa77a`, card landscape `#e9dcc4`, sky wall `#e3eef4`, tin gondolas in soft enamel colours,
  ink `#1d1b18`. Reserved accent: coral `#e74c3c` on the hero gondola.
- Unreal vs preview: both fine. The wire is a thin cylinder (keep it 2 to 3 px wide on screen or it vanishes).
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Cable Run" style. Subject: [THE STAGES, IN ORDER]. Two wooden towers with pulley wheels stand at either side
> of a tabletop landscape of card (#e9dcc4) and cork (#cfa77a), against a pale sky wall (#e3eef4). A taut thin
> steel wire (metalness 0.9) runs between them. Small tin gondolas hang from it, each holding a card with one
> stage name; the hero gondola is coral #e74c3c. Bright directional sun (#fff1d8) from the right with crisp
> shadows of wire and gondolas on the landscape; target 3.5:1. Camera fov 28, side-on, tracking one gondola per
> beat along the wire on eased keys. The far tower carries the caption sign (Inter 800, ink #1d1b18). House
> rules: no faces or hands, no third-party marks, no em dashes in copy, eased keys, hard cuts. Validate, render
> one still, and report what you see before animating.

## 30 Bumper Table

- Pitch: a steel ball rattles around a bright tabletop arcade game, and every bumper it hits lights up a word.
- Use for: game ads, gaming explainers, high-energy hooks, score and stats reveals.
- World and materials: a tilted painted playfield under clear glass, round bumpers with lit caps, rubber rails,
  flippers at the bottom, a chrome ball. All original artwork on the playfield: shapes and our own words only.
- Light: bright and even, slightly warm, from above; the lit bumper caps are emissive accents. Keep it daylight
  bright, not a dark arcade. Target 2.5:1.
- Camera: fov 30, low over the flippers looking up the table, short punchy pushes on hits.
- Motion rule: the ball's path is the edit. Each bumper hit lands a beat and lights one word. A flipper hit starts
  each new section.
- Type and captions: words printed on bumper caps and playfield inserts; one Inter 800 caption on the backboard.
- Palette: playfield cream `#f6efe1`, candy colours (teal `#5bb8b0`, yellow `#f2c84b`, lilac `#b9a7d9`), chrome,
  ink `#1d1b18`. Reserved accent: coral `#e74c3c` on the jackpot bumper.
- Unreal vs preview: both fine; glass is transmission 0.95. Ball motion is hand-keyed along a path; no physics.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Bumper Table" style. Subject: [THE WORDS TO LIGHT, ONE PER HIT]. A tilted tabletop game playfield (#f6efe1)
> with original abstract artwork fills the frame under clear glass (transmission 0.95, roughness 0.05). Round
> bumpers in teal #5bb8b0, yellow #f2c84b and lilac #b9a7d9 carry the words on their caps; the jackpot bumper is
> coral #e74c3c. Flippers at the bottom, rubber rails, a chrome ball (metalness 1, roughness 0.1). Bright, warm,
> even light from above; target 2.5:1; this is a daylight scene. Camera fov 30, low over the flippers looking up
> the table, short eased pushes on each hit. Hand-key the ball along a path; on each hit the bumper cap's
> emissive flashes and its word reads. Backboard caption in Inter 800, ink #1d1b18. House rules: no faces or
> hands, no third-party marks or real game names, no em dashes in copy, eased keys, hard cuts. Validate, render
> one still, and report what you see before animating.

# Group D additions. A place you could stand in

## 31 Cutaway

- Pitch: a doll's-house building sliced open down the front, so we see every room at once, each room one part of
  the story.
- Use for: "everything under one roof" agency promos, team or service overviews, microdrama settings without
  people.
- World and materials: a painted wooden building cut in section, rooms furnished at 1:12 scale, visible wall
  thickness and floorboards at the cut face.
- Light: each room has its own small warm practical (a lamp, a window), plus a soft overall key from the front.
  Rooms alternate slightly warmer and cooler so they read apart. Target 2.5:1.
- Camera: fov 32, square on to the cut face, moving room to room with eased slides.
- Motion rule: one room is "on" at a time: its practical brightens and its small action plays (a printer feeds, a
  screen glows, a kettle steams). The others hold still.
- Type and captions: one Inter 800 caption on a small sign hanging in the active room.
- Palette: cut-face timber `#e5cfab`, walls in soft paints (sage `#d3dfcf`, peach `#f4d6c0`, butter `#f3e6b8`),
  ink `#1d1b18`. Reserved accent: coral `#e74c3c` on one object in the active room.
- Unreal vs preview: Unreal: point lights per room with Lumen bounce. Preview: point lights per room work; keep
  the whole building inside the 1.8 m shadow area or accept soft fill-only shading in far rooms.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Cutaway" style. Subject: [ONE STORY BEAT PER ROOM]. A doll's-house building cut open down its front fills
> the frame: three floors, two rooms each, with visible wall thickness and floorboards at the cut face (#e5cfab).
> Rooms are painted sage #d3dfcf, peach #f4d6c0 and butter #f3e6b8 and furnished at 1:12 scale with only what the
> script names. Each room has one small warm point light as its practical; a soft front key lights the whole.
> Camera fov 32, square on, slides room to room on eased keys. In the active room the practical brightens, one
> small action plays and one object is coral #e74c3c. A small hanging sign in that room carries the caption
> (Inter 800, ink #1d1b18). House rules: no people, faces or hands, no third-party marks, no em dashes in copy,
> eased keys, hard cuts. Validate, render one still, and report what you see before animating.

## 32 Layout

- Pitch: a model railway layout on a baseboard, and the camera rides the little train through a landscape where
  each station is a chapter.
- Use for: journeys, roadmaps, "a day in the studio", series openers.
- World and materials: a plywood baseboard with model scenery (static grass, lichen trees, a painted backscene),
  track, a small train, stations with name boards. The baseboard edge is allowed to show at the end.
- Light: bright soft daylight from above left, like a well-lit hobby room. Target 3:1.
- Camera: fov 40 at train height riding along the track, cutting to a high three-quarter view to show the whole
  layout at the end.
- Motion rule: the train moves; scenery does not. Arriving at a station lands a beat and the station board shows
  the word.
- Type and captions: station name boards carry the words (our own words only); one Inter 800 caption on the
  baseboard fascia.
- Palette: grass `#a9c48f`, ballast `#c9c0b0`, backscene sky `#dceaf2`, timber fascia `#e2c9a2`, ink `#1d1b18`.
  Reserved accent: coral `#e74c3c` on the locomotive.
- Unreal vs preview: Unreal gives believable scenery with foliage; the preview needs simple low shapes for trees.
  Train motion is keyed along the track path. Keep tiny detail away from the lens to avoid flicker.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Layout" style. Subject: [THE STATIONS, ONE PER CHAPTER]. A model railway baseboard with green grass
> (#a9c48f), simple rounded trees, ballast (#c9c0b0) under track, a painted sky backscene (#dceaf2) and a timber
> fascia (#e2c9a2). A small train with a coral #e74c3c locomotive runs a loop past stations whose name boards
> carry our own words. Bright soft daylight from above left; target 3:1. Camera fov 40 at train height riding
> along the track on eased keys, pausing at each station so its board reads; final shot cuts to a high
> three-quarter view of the whole layout. Caption on the fascia (Inter 800, ink #1d1b18). House rules: no
> people, faces or hands, no third-party marks or real railway names, no em dashes in copy, eased keys, hard
> cuts. Validate, render one still, and report what you see before animating.

# Group E additions. The words are the object

## 33 Fridge Door

- Pitch: chunky plastic magnetic letters on a pale fridge door spell the message, with a few magnets and notes
  around them.
- Use for: playful hooks, kids' and family products, "here's the wild part" reveals, word puzzles.
- World and materials: a glossy off-white door with a faint curve, thick moulded plastic letters in primary-soft
  colours, two plain round magnets, one handwritten-style note card.
- Light: soft daylight from the left, low glare, gentle soft shadows under each letter. Target 2.5:1.
- Camera: fov 30, square on, slow push or a small tilt.
- Motion rule: letters slide in from frame edges and snap into place with a small overshoot, or one letter is
  swapped to change the word. The swap is the joke.
- Type and captions: the magnetic letters are the caption. Keep it to three words or fewer on the door.
- Palette: door `#f5f3ee`, letters (blue `#5d8fd6`, yellow `#f2c94c`, green `#6cbf84`, purple `#9c86cf`), ink
  `#1d1b18`. Reserved accent: coral `#e74c3c` on the one letter or word that matters.
- Unreal vs preview: both fine; letters are text3d with bevel, clearcoat 0.6, roughness 0.35.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Fridge Door" style. Subject: [THE WORDS, THREE OR FEWER]. A glossy off-white fridge door (#f5f3ee, clearcoat
> 0.5) fills the frame. Spell the words in chunky moulded plastic letters (text3d, depth about 1 cm, bevelled,
> clearcoat 0.6, roughness 0.35) in blue #5d8fd6, yellow #f2c94c, green #6cbf84 and purple #9c86cf, with the key
> letter or word in coral #e74c3c. Two plain round magnets and one note card with our own words sit around them.
> Soft daylight from the left with gentle shadows under each letter; target 2.5:1. Camera fov 30, square on, an
> eased slow push. Letters slide in from frame edges and snap into place with a small overshoot. House rules: no
> faces or hands, no third-party marks, no em dashes in copy, eased keys, hard cuts. Validate, render one still,
> and report what you see before animating.

## 34 Lump Sugar

- Pitch: big words built from stacked sugar cubes on a café table, crisp and white with a little sparkle.
- Use for: sweet hooks, big-number reveals, food and lifestyle products, "one small change" stories.
- World and materials: sugar cubes as building blocks, a pale marble café table, a cup and saucer at the edge,
  a few loose granules.
- Light: bright window key from behind and to the side so the cubes glow at their edges (slight translucency) and
  cast blue-grey shadows forward. Target 3:1.
- Camera: fov 28, low over the table, slow orbit of 8 degrees.
- Motion rule: cubes drop in one by one from above with a tiny bounce, or one cube is pulled and the word topples.
- Type and captions: the sugar word is the caption; a second line only in Inter 800 on a small paper card.
- Palette: sugar `#fbfaf6`, marble `#eeeae3` with grey vein `#c9c4bb`, cup glaze `#dce7ee`, ink `#1d1b18`.
  Reserved accent: coral `#e74c3c` on one coloured cube or the card chip.
- Unreal vs preview: Unreal: subsurface on the cubes and a granular normal. Preview: transmission 0.2, roughness
  0.7, a speckle texture; edge glow is approximated with a warm rim light.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Lump Sugar" style. Subject: [THE WORD OR NUMBER]. Build the subject from stacked sugar cubes (each about 1.6 cm,
> #fbfaf6, speckle texture, roughness 0.7, transmission 0.2) standing on a pale marble table (#eeeae3, grey veins
> #c9c4bb, roughness 0.3). A cup and saucer (#dce7ee) sit at the frame edge, a few loose granules nearby. Key:
> bright window light from behind and to one side so cubes glow at their edges, plus a warm rim; shadows fall
> forward cool blue-grey; target 3:1. Camera fov 28, low over the table, an eased 8 degree orbit. Cubes drop in
> one at a time with a small bounce. One cube is coral #e74c3c. Secondary caption on a small card (Inter 800,
> ink #1d1b18). House rules: no faces or hands, no third-party marks, no em dashes in copy, eased keys, hard
> cuts. Validate, render one still, and report what you see before animating.

# Group G (new). Charts you can touch

Data and systems built as hand-made objects on a desk, so the numbers have weight.

## 35 Contour

- Pitch: a chart becomes a terrain model built from stacked layers of laser-cut card, each layer one step up.
- Use for: growth stories, market size, AI news trends, before and after comparisons.
- World and materials: layers of cream and pastel card stacked with small gaps showing their edges, a grid printed
  on the base board, small pins with flags marking peaks.
- Light: low raking key from the side so every layer edge casts a crisp step shadow. Target 3.5:1.
- Camera: fov 30, 40 degrees oblique, slow orbit that ends looking along the tallest ridge.
- Motion rule: layers rise into place one at a time from the base, so the "mountain" grows as the number grows.
- Type and captions: flag labels on pins; one Inter 800 caption on the base board margin.
- Palette: card layers graded from cream `#f5eedf` to sage `#b9cdb4` to deeper teal `#7fa9a4`, base `#ede5d4`, ink
  `#1d1b18`. Reserved accent: coral `#e74c3c` flag on the peak that matters.
- Unreal vs preview: both fine. Layers are extruded shapes; keep the model inside the 1.8 m shadow area.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Contour" style. Subject: [THE DATA, AS VALUES OVER A GRID]. A base board (#ede5d4) with a fine printed grid.
> Build the data as a terrain of stacked laser-cut card layers (each 3 mm, small gaps between, matte), coloured
> from cream #f5eedf at the bottom through sage #b9cdb4 to teal #7fa9a4 at the top, so the shape follows the
> data. Pins with paper flags mark key points; the main one is coral #e74c3c. Low raking key (#ffe5c2) from the
> side so each layer edge throws a step shadow; target 3.5:1. Camera fov 30, 40 degrees oblique, an eased slow
> orbit. Layers rise into place one at a time on eased keys. Caption on the board margin (Inter 800, ink
> #1d1b18). House rules: no faces or hands, no third-party marks, no invented numbers, no em dashes in copy,
> eased keys, hard cuts. Validate, render one still, and report what you see before animating.

## 36 String Chart

- Pitch: a pinboard where coloured string pulled between pins draws the connections, like a planner's map of how
  things link.
- Use for: "how it all connects" explainers, workflows, automation maps, AI tool stacks.
- World and materials: a cork board in a light frame, round coloured pins, waxed cotton string, small cards pinned
  as nodes. Daylight-bright, organised, never a dark conspiracy wall.
- Light: soft daylight key from upper left, pins casting small round shadows, string casting thin lines. 2.5:1.
- Camera: fov 32, square on, slow pans from node to node and a final pull-out to see the whole map.
- Motion rule: string draws itself from pin to pin as each link is named. The finished pattern is the payoff.
- Type and captions: node names on the pinned cards; one Inter 800 caption card in the top or bottom band.
- Palette: cork `#d8b48a`, frame `#f1e9dc`, cards `#fbf8f1`, string teal `#4c9a96` and mustard `#d8a93c`, ink
  `#1d1b18`. Reserved accent: coral `#e74c3c` string for the one link that matters.
- Unreal vs preview: both fine. String is a thin cylinder per segment whose length is keyed from 0 to full.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "String Chart" style. Subject: [THE NODES AND THE LINKS BETWEEN THEM]. A cork board (#d8b48a, roughness 0.95)
> in a light frame (#f1e9dc) fills the frame. Node cards (#fbf8f1) with names are pinned with round coloured
> pins. Links are taut string between pins, teal #4c9a96 and mustard #d8a93c, with the one key link in coral
> #e74c3c; each string is a thin cylinder whose length grows from one pin to the next on eased keys as the
> link is named. Soft daylight key from upper left, small pin shadows; target 2.5:1. Camera fov 32, square on,
> eased pans node to node and a final pull-out to the whole map. One caption card in the top or bottom band
> (Inter 800, ink #1d1b18). House rules: no faces or hands, no third-party marks, no em dashes in copy, eased
> keys, hard cuts. Validate, render one still, and report what you see before animating.

## 37 Tracing Paper

- Pitch: an idea is built up sheet by sheet: translucent drafting vellum lowered onto a drawing, each sheet adding
  one layer of lines.
- Use for: design process stories, "from sketch to final" reveals, architecture of a system, KDP cover builds.
- World and materials: a drafting board with a base drawing, sheets of matte translucent vellum, drafting tape on
  the corners, a mechanical pencil and a set square.
- Light: soft cool daylight from above left with a warm bounce from the board. Target 2.5:1. Each added sheet slightly
  softens what is beneath it.
- Camera: top-down or 15 degrees off top, fov 34, locked or slow push.
- Motion rule: one sheet per beat lowers onto the stack and is taped down; its lines add the next layer. The last
  sheet completes the image in colour.
- Type and captions: hand-lettered-style labels drawn on the sheets in our own words; one Inter 800 caption on tape.
- Palette: board `#efe8da`, vellum `#f6f4ef` at partial opacity, graphite `#3a3a3a`, blue pencil `#5f86b8`, ink
  `#1d1b18`. Reserved accent: coral `#e74c3c` for the final colour layer's key shape.
- Unreal vs preview: Unreal: translucent sheets with mild scattering. Preview: planes with transmission 0.6 and
  roughness 0.9, line art as textures; stacked sheets can also be 2D layers with multiply blend.
- Production prompt:

> Build a Motion Foundry scene (scene JSON version 2, 1080x1920, 30 fps, 1 unit = 10 cm) in the Battle Labs
> "Tracing Paper" style. Subject: [THE IMAGE, SPLIT INTO 3 TO 5 LINE LAYERS]. Top-down camera, fov 34, over a
> drafting board (#efe8da) with the first layer drawn on it in graphite #3a3a3a. Each following layer is a sheet
> of matte vellum (#f6f4ef, transmission 0.6, roughness 0.9) carrying the next lines as a texture (blue pencil
> #5f86b8 or graphite). One sheet per beat lowers onto the stack on an eased move and two pieces of drafting tape
> appear on its corners. The final sheet adds colour, with the key shape in coral #e74c3c. A mechanical pencil
> and set square lie at the edge. Soft cool daylight from above left, warm bounce from the board; target 2.5:1.
> One caption on a strip of tape (Inter 800, ink #1d1b18). House rules: no faces or hands, no third-party marks,
> no em dashes in copy, eased keys, hard cuts. Validate, render one still, and report what you see before
> animating.

---

# Shortlist: the three styles that would lift One Wall now

Ranked. These are recommendations only. Nothing in `productions/sizzle-01-v2/` was edited.

Read this first: One Wall locks one key direction, one grade and one relight (shots 18 and 19) for all 21 shots.
Styles 01 and the material half of 07 change the light or the set, so they are film-wide decisions that need
Casey's approval and fresh key frames. Adopting them in shots 05 and 15 alone would break continuity. Style 17 is
the only one that can be applied to two shots safely today. One Wall keeps its locked red `#d11d00`; the library's
coral `#e74c3c` is for new films. Casey should confirm which is the house accent going forward.

## 1. Sunpatch (style 01)

Why: DESIGN.md's own measurement says the preview is fill-dominated (about 0.8:1 against a 3:1 target), and
STUDY.md says the best frames worked because one light with real falloff did the composition. Sunpatch gives the
cream wall a light shape without making anything dark, keeps the key direction of `KEY_A`, and adds no props (the
window is never in frame). It also makes the relight in 18 and 19 much easier to read, because a shaped patch that
slides is more visible than a soft key that warms.

- Shot 05 (laptop, "one idea"): keep the set and copy. Add the off-camera window frame on the `KEY_A` direction
  so a lit pane falls across the desk and the laptop deck, with one glazing-bar shadow running diagonally through
  the band below the caption (about y 0.74 to 1.0), which in k05 is blank desk. The laptop framing can stay as it
  is (it already runs from about y 0.09 to 0.62). Keep the screen itself just inside shade from an upright so the
  screen and its red typed line are the brightest saturated thing in frame. Lower the fill (preview: hemisphere
  about 0.55, environment about 0.3) so the shade is one clear step down. Caption stays at y 0.69 inside a lit
  pane of desk, clear of the bar shadow. The light does not move in this shot.
- Shot 15 (print wall, "Fourteen looks"): this is the proof scene. Re-hang the 14 prints as rows of 3, 4, 4, 3 so
  the block is portrait (about 66 percent of frame width and 52 percent of frame height, against about 78 and 33
  in k15). Place the two window uprights just outside the block so their shadows frame it, and the glazing bar
  below the caption so no shadow crosses a print. Lift each print 2 to 6 degrees at its free edge and add one
  strip of paper tape, so each throws a small shadow of its own. Keep the 5 cm slide. Caption stays at y 0.69.
- Cost and risk: every shot's stills would need re-approval; the 18 and 19 relight would be re-timed as the patch
  sliding and warming; in Unreal the bar shadows need a real sun source angle or they look cut out.

## 2. Thin Focus (style 17)

Why: it needs no change to set, light, palette or copy, so the agent rebuilding 05 and 15 can use it today, and it
attacks the same fault both key frames show: a small hero with an empty half frame.

- Shot 05: move the lens to about 8 to 10 cm above the desk and 35 degrees to the right of the screen normal
  (fov 26 to 28), close enough that the typed red line spans about 70 percent of frame width. Frame so the laptop
  ends above y 0.63 and the band from y 0.65 to 0.73 is soft, out-of-focus desk, because DESIGN.md does not allow
  a caption on the hero; the soft desk in front of the laptop then fills the lower frame with a focus gradient
  instead of flat tone. Start with focus on the front row of keys and pull to the typed line as it completes,
  ending as "idea." appears. Keep the 3 cm push. (Letting the palm rest run under the caption would fill the
  frame better, but that breaks the caption rule and would need Casey's sign-off.)
- Shot 15: stay wide enough that all 14 are countable (the script needs the count to be checkable), but go 20
  degrees oblique instead of the current near-flat view, with the focus plane starting on the nearest column and
  travelling across the block during the 1.2 s, arriving at full sharpness on "Fourteen". Shot 16 already owns
  the true macro, so 15 should be the wide half of that pair, not a second macro.
- Cost and risk: low. The preview's DOF is good enough to judge the pull. In a 1.2 s shot the pull must be short
  (about 0.6 s) or it reads as a mistake.

## 3. Bindery (style 07), as a material pass

Why: STUDY.md's first lesson is that the eye believes real materials. In the preview key frames the prints, books
and desk are flat colour. Bindery's rules (thickness, edges, weave, raking light) are what Unreal should add.
Honest note: this helps shot 15 and the books shot far more than shot 05.

- Shot 05: small gain. Give the desk a light oak grain with a satin finish, the laptop deck a fine bead-blasted
  roughness, and the screen a glass layer that carries one soft reflection of the window side. No layout change.
- Shot 15: give each look print real stock: about 0.4 mm thickness with a visible white cut edge, a faint paper
  tooth, a slight curl away from the wall, and paper tape with a torn end. With a raking key these edges catch
  light and the grid stops reading as flat textures on a plane.
- Cost and risk: this is Unreal material work (normal maps and fuzz do not exist in the preview), so it cannot be
  checked before the GPU session. Keep it to one calibration frame first.

# Proof

`proofs/sunpatch-fourteen-looks.json`, still at `proofs/sunpatch-fourteen-looks.png` (rendered with `--still`
at 0.6 s, validated clean, two passes). It uses One Wall's locked red `#d11d00` for the caption chip because it
restages a One Wall shot. Honest read: the light shape and the fuller frame work and it still reads as a light,
cream film; the materials are preview-flat, the bar shadows are harder than real sun would give, lit to shade on
the wall measures only about 2:1 on screen, and the lower fifth of the frame (ledge and lion card) is weak.
