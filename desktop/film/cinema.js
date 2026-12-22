/* The film vocabulary: looks, lenses, light, camera moves for footage, camera moves and light rigs for 3D.
   Plain data and pure functions. build.mjs puts this file in front of the app; desktop/film.mjs loads the same file
   in Node, so the app and the command line can never disagree about what a move or a look means. */
const CINEMA = (() => {
  const GRADE_EXTRA = {
    lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], shadowTint: '#808080', highlightTint: '#808080', splitTone: 0, film: 0,
    halation: 0, streak: 0, streakColor: '#5aa0ff', distortion: 0, edgeBlur: 0, weave: 0, flicker: 0, grainSize: 1,
    letterbox: 0, leak: 0, leakColor: '#ff7a2a', haze: 0, hazeColor: '#c9d6e2', blinds: 0,
  };
  // One look per film. Values are grade fields; a shot may trim them.
  const LOOKS = {
    neutral:       { about: 'Clean, true colour. Interviews, product, tutorials.', g: { contrast: 1.03, saturation: 1.0, vignette: 0.06, grain: 0.012, film: 0.25 } },
    blockbuster:   { about: 'Teal shadows, warm skin. Action, launches, trailers.', g: { contrast: 1.16, saturation: 1.02, film: 0.7, splitTone: 0.5, shadowTint: '#1f7894', highlightTint: '#c9925c', gain: [0.97, 0.975, 0.98], vignette: 0.32, grain: 0.03, grainSize: 1.6, halation: 0.12 } },
    'golden-hour': { about: 'Low warm sun, soft highlights. Hope, family, travel.', g: { brightness: 1.03, contrast: 1.0, saturation: 1.04, temperature: 0.45, film: 0.6, splitTone: 0.3, shadowTint: '#7a5a63', highlightTint: '#eab56c', vignette: 0.14, grain: 0.025, grainSize: 1.6, halation: 0.25 } },
    noir:          { about: 'Hard black and white. Threat, mystery, confession.', g: { saturation: 0, contrast: 1.38, brightness: 0.84, film: 0.8, vignette: 0.5, grain: 0.055, grainSize: 1.8, halation: 0.1 } },
    'warm-print':  { about: 'Projected film print: creamy whites, rich mids. Drama, story.', g: { contrast: 1.05, saturation: 0.98, temperature: 0.18, film: 0.9, lift: [0.018, 0.012, 0.008], gain: [1.0, 0.985, 0.95], vignette: 0.16, grain: 0.04, grainSize: 1.7, halation: 0.22, weave: 0.25 } },
    bleach:        { about: 'Silver and drained. War, grit, exhaustion.', g: { saturation: 0.45, contrast: 1.22, film: 0.7, vignette: 0.24, grain: 0.05, grainSize: 1.6, lift: [-0.01, -0.005, 0.0] } },
    'night-city':  { about: 'Cool shadows, magenta light. Tech, music, late night.', g: { brightness: 0.88, contrast: 1.16, saturation: 1.04, film: 0.6, splitTone: 0.42, shadowTint: '#2a4a9c', highlightTint: '#a87f9c', vignette: 0.28, grain: 0.035, grainSize: 1.6, halation: 0.3, streak: 0.12 } },
    'day-for-night': { about: 'Daylight footage graded to moonlight.', g: { brightness: 0.58, contrast: 1.12, saturation: 0.5, temperature: -0.75, film: 0.5, splitTone: 0.5, shadowTint: '#2c4670', highlightTint: '#8fb0d8', vignette: 0.4, grain: 0.04, grainSize: 1.6 } },
    'vintage-16mm': { about: 'Home-movie stock: faded blacks, soft edges, movement in the gate.', g: { contrast: 0.94, saturation: 0.86, temperature: 0.32, film: 0.8, lift: [0.045, 0.032, 0.03], vignette: 0.34, grain: 0.085, grainSize: 2.4, halation: 0.3, weave: 0.8, flicker: 0.35, edgeBlur: 0.35 } },
    'cold-thriller': { about: 'Green-blue, restrained. Investigation, dread, data.', g: { contrast: 1.1, saturation: 0.72, temperature: -0.3, film: 0.6, splitTone: 0.35, shadowTint: '#2f5a5e', highlightTint: '#a9b8a0', vignette: 0.28, grain: 0.035, grainSize: 1.6 } },
    commercial:    { about: 'Bright, crisp, saturated. Ads, food, apps.', g: { brightness: 1.05, contrast: 1.05, saturation: 1.12, film: 0.35, sharpen: 0.12, vignette: 0, grain: 0, halation: 0.06 } },
  };
  // What the glass does to the picture. `depth` is background blur in px at 1080 and needs a cutout.
  const LENSES = {
    none:       { about: 'No lens character.', g: {} },
    '24mm':     { about: 'Wide. Place first, person second.', g: { distortion: 0.05 }, depth: 0 },
    '35mm':     { about: 'Natural. Walking, documentary.', g: { distortion: 0.018 }, depth: 3 },
    '50mm':     { about: 'Neutral portrait.', g: { edgeBlur: 0.08 }, depth: 7 },
    '85mm':     { about: 'Close-up lens. Background falls away.', g: { distortion: -0.012, edgeBlur: 0.12 }, depth: 14 },
    anamorphic: { about: 'Widescreen cinema glass: blue streaks, soft edges.', g: { distortion: 0.035, edgeBlur: 0.3, streak: 0.4, chromatic: 0.12 }, depth: 9 },
    vintage:    { about: 'Old glass: glow and swirl at the edges.', g: { edgeBlur: 0.5, halation: 0.35, chromatic: 0.25, contrast: 0.97 }, depth: 9 },
  };
  // Light added in the finish. `room` is how bright the background stays and needs a cutout; the subject is not relit.
  const LIGHTS = {
    none:   { about: 'As shot.', g: {} },
    low_key: { about: 'The room falls dark and the subject stays lit.', g: {}, room: 0.4 },
    dusk:   { about: 'The room drops a stop behind the subject.', g: {}, room: 0.68 },
    haze:   { about: 'Atmosphere, lifts the distance.', g: { haze: 0.35 } },
    sun:    { about: 'Warm flare breathing in from one edge.', g: { leak: 0.35, leakColor: '#ff9a3c' } },
    blinds: { about: 'Window blind shadows.', g: { blinds: 0.5 } },
    neon:   { about: 'Magenta spill from one edge.', g: { leak: 0.35, leakColor: '#ff3a9a' } },
    moon:   { about: 'Cold haze.', g: { haze: 0.22, hazeColor: '#8fb0e0' } },
  };
  /* Places to put the subject in. Needs a cutout. front = weather over the top; subject = how the place lights a person. */
  const SETS = {
    storm:   { about: 'Black sea under a rolling storm. Lightning on `hits`.', pitch: 9, front: [['rain', 1]], subject: { gain: 1.2, lightColor: '#aebfd0', shadeColor: '#5a6875', lightDir: 62, lightContrast: 0.14, rimColor: '#cfe0ff', rim: 0.55 }, hit: { gain: 2.5, rim: 1.7, len: 0.28 }, sfx: 'hit-bass' },
    orbit:   { about: 'A viewing bay above a living planet.', pitch: 5, front: [], subject: { gain: 1.2, lightColor: '#e3ddd2', shadeColor: '#42557c', lightDir: 28, lightContrast: 0.16, rimColor: '#ffe3b8', rim: 0.95 } },
    inferno: { about: 'A wall of fire. Explosions on `hits`.', pitch: 9, front: [['embers', 1.25]], subject: { gain: 1.3, lightColor: '#e8935a', shadeColor: '#7c3f2c', lightDir: 70, lightContrast: 0.18, rimColor: '#ff8a2e', rim: 1.05 }, hit: { gain: 2.4, rim: 2, len: 0.7 }, sfx: 'hit-deep' },
    desert:  { about: 'Dunes at sunset under a ringed planet.', pitch: 7, front: [['dust', 0.8]], subject: { gain: 1.1, lightColor: '#f0b688', shadeColor: '#8a6468', lightDir: 155, lightContrast: 0.08, rimColor: '#ffc27a', rim: 1.0 } },
    city:    { about: 'A neon street in the rain at night.', pitch: 9, front: [['rain', 0.7]], subject: { gain: 1.35, lightColor: '#a9a0d8', shadeColor: '#4d5f8c', lightDir: 170, lightContrast: 0.16, rimColor: '#ff4f9c', rim: 0.9 } },
  };
  // Lettering materials for shot.text[].style. Pick the one the words mean; never the same one twice in a row.
  const LETTERING = {
    chrome: 'Polished metal. Power, cars, tech.', gold: 'Epic film title. Money, legend.', glass: 'Clear liquid glass that bends the picture behind it. Premium, calm.', balloon: 'Inflated and glossy. Fun, launches.', ice: 'Cracked and frosted. Cold, pause.', lava: 'Rock with fire in the cracks. Danger, heat.',
    neon: 'Tube light that flickers on. Night, music.', holo: 'Rainbow foil. Dream, future.', slime: 'Dripping goo. Gross, playful.', brush: 'Dry paint stroke. Raw, human.', candy: 'Striped and shiny. Sweet, holiday.', comic: 'Thick, dotted, punchy. Impact words.',
  };
  /* Full-frame reel effects for shot.fx. len = the length it was timed for; words = what `text` fills, in order. */
  const fx = (about, len, words = [], o = {}) => ({ about, len, words, ...o });
  const EFFECTS = {
    cursor: fx('A design cursor draws a selection box around the face.', 2.2, ['name tag']), prompt: fx('A chat box types your line.', 2.2, ['line', 'placeholder', 'chip']), zoom_through: fx('Radial zoom blast into the next shot.', 0.65, [], { cut: false }), kinetic: fx('Two huge words, one behind the head and one in front.', 1.65, ['back word', 'front word']), camcorder: fx('Home video viewfinder with a zoom bar.', 2.2, [], { cut: false }),
    punch: fx('Black and white, three hits closer.', 1.35, ['word 1', 'word 2', 'word 3'], { cut: false }), clones: fx('A crowd of copies fans out behind.', 1.5), orbit_cards: fx('Cards of the film orbit the person in 3D.', 2), code: fx('The person turns into lines of code.', 1.5), slice: fx('A blade cuts the picture in two.', 1, [], { cut: false }), layers: fx('The shot comes apart into floating layers.', 2, ['word']), doodle: fx('Hand-drawn outlines and an arrow.', 1.5, ['note']),
    sticker: fx('Paper cutout with ransom-note words.', 2, ['1', '2', '3', '4', 'big word', 'star'], { page: true }), magazine: fx('A magazine cover.', 1.5, ['masthead', 'issue', 'date', 'left line', 'left small', 'right line', 'right small', 'badge top', 'badge'], { page: true }), markup: fx('Red pen notes on black and white.', 1.5, ['label', 'underline note']), keycaps: fx('Keyboard keys rain past in 3D.', 1.5), banknote: fx('An engraved banknote portrait.', 1.5, ['bank', 'number', 'bottom line'], { page: true }), arcade: fx('A 16-bit game with score and combo.', 2, ['player', 'label'], { page: true }),
    poster: fx('A Swiss design poster.', 1, ['number', 'line 1', 'line 2', 'line 3'], { page: true }), timeline: fx('Pulls back to show the edit timeline.', 2, ['file name'], { page: true }), impact: fx('One inked comic impact frame.', 0.5, ['word'], { page: true }), newspaper: fx('Front page spins in.', 1.5, ['paper', 'headline', 'sub', 'photo line', 'edition', 'edition 2', 'story'], { page: true }), tear: fx('That page rips in half. Follow newspaper with it.', 0.5, ['paper', 'headline', 'sub', 'photo line', 'edition', 'edition 2', 'story'], { page: true }), contact_sheet: fx('Twenty frames, one picked.', 1.5, ['title', 'label'], { page: true }), collapse: fx('The contact sheet falls into the person.', 1, [], { cut: false }),
    old_film: fx('Scratched sepia film with sprocket holes.', 3, [], { cut: false }), countdown: fx('A number races down inside a ring.', 2.35, ['from']), dial: fx('A dial climbs through five settings.', 2.7, ['1', '2', '3', '4', '5']), texts: fx('Message bubbles pop in.', 1.5, ['sent', 'reply'], { cut: false }), blizzard: fx('Snow piles up on the shoulders.', 1.5), flood: fx('The room fills with water and fish.', 1.5), portal: fx('A ring of sparks opens onto a night city.', 4), penthouse: fx('A rooftop pool over the city.', 1.6),
    green_screen: fx('A film set, then crew and curtain get crossed out.', 2.5), infinite_phone: fx('A phone inside a phone, forever.', 1.35), neon_sign: fx('A neon word on brick lights the person.', 1.35, ['word']), spotlight: fx('One beam from above, dust in the light.', 2),
    moon: fx('On the moon in a glass helmet, Earth behind.', 2.75, ['tag', 'tag 2', 'flag']), rewind: fx('Tape rewinds through the film.', 1.95, ['label'], { cut: false }), freeze: fx('Everything frosts over and stops.', 1.9), shatter: fx('The frozen picture breaks into glass. Follow freeze with it.', 0.8), wall: fx('A wall of clips and a number that counts up.', 2.95, ['number']),
    sketch: fx('A pencil draws over the shot.', 2.65, [], { art: true }), cartoon: fx('The person becomes a cartoon.', 2.35, [], { art: true }), comic_page: fx('Four comic panels with speech bubbles.', 1.5, ['big word', 'line 1', 'line 2', 'reply'], { art: true, page: true }), tiny: fx('Shrinks into a coffee mug.', 4, ['mug line 1', 'mug line 2']),
    hand_scan: fx('A scanner finds the hand.', 1.4, [], { hands: true }), world: fx('The Earth drops into the open hand.', 4.6, [], { hands: true }), time_stop: fx('A raised hand stops the world.', 4.5, [], { hands: true, plate: true }), invisible: fx('A cloak makes the person vanish.', 3.8, [], { plate: true }),
  };
  // Zoom relative to the full picture. The subject point is placed at (0.5, eye).
  const FRAMING = { WS: 1, MS: 1.18, MCU: 1.42, CU: 1.75, ECU: 2.3 };

  /* Footage moves. Each returns camera states at fractions of the shot:
     z zoom multiplier, x/y where the frame looks (fractions of frame, + = right/down), r roll in degrees.
     bg / fg override one side when the shot has a cutout. blur is px at 1080. `amount` 1 = the default size. */
  const S = 'cubic(0.37,0,0.63,1)', C = 'inOut';
  const mv = (about, feel, f, opt = {}) => ({ about, feel, f, ...opt });
  const two = (a, b, ease = S) => [{ at: 0, ...a }, { at: 1, ease, ...b }];
  const MOVES = {
    static:      mv('Locked off.', 'Certainty. Lets the words work.', () => two({ z: 1 }, { z: 1 })),
    push_in:     mv('Slow dolly toward the subject.', 'This matters.', (a) => two({ z: 1 }, { z: 1 + 0.09 * a })),
    pull_out:    mv('Dolly away.', 'Isolation, or the bigger picture.', (a) => two({ z: 1 + 0.09 * a }, { z: 1 })),
    creep:       mv('A push so slow it is felt, not seen.', 'Tension building.', (a) => two({ z: 1 }, { z: 1 + 0.04 * a }, 'linear')),
    pan_left:    mv('Camera turns left.', 'Discovery.', (a) => two({ z: 1, x: 0.045 * a }, { z: 1, x: -0.045 * a })),
    pan_right:   mv('Camera turns right.', 'Discovery, moving on.', (a) => two({ z: 1, x: -0.045 * a }, { z: 1, x: 0.045 * a })),
    tilt_up:     mv('Camera looks up.', 'Scale, admiration.', (a) => two({ z: 1, y: 0.045 * a }, { z: 1, y: -0.045 * a })),
    tilt_down:   mv('Camera looks down.', 'Arrival, defeat.', (a) => two({ z: 1, y: -0.045 * a }, { z: 1, y: 0.045 * a })),
    crane_up:    mv('Rises and widens.', 'Release. Endings.', (a) => two({ z: 1 + 0.1 * a, y: 0.03 * a }, { z: 1, y: -0.03 * a }), { bg: 0.6 }),
    crane_down:  mv('Descends into the scene.', 'Openings.', (a) => two({ z: 1, y: -0.03 * a }, { z: 1 + 0.1 * a, y: 0.02 * a }), { bg: 0.6 }),
    truck_left:  mv('Camera slides left; near things pass faster than far.', 'Travelling with someone.', (a) => two({ z: 1.02, x: 0.05 * a }, { z: 1.02, x: -0.05 * a }), { bgPan: 0.35 }),
    truck_right: mv('Camera slides right; near things pass faster than far.', 'Travelling with someone.', (a) => two({ z: 1.02, x: -0.05 * a }, { z: 1.02, x: 0.05 * a }), { bgPan: 0.35 }),
    arc_left:    mv('Part of an orbit.', 'The hero look.', (a) => two({ z: 1.02, x: 0.035 * a, r: 0.5 * a }, { z: 1.06, x: -0.035 * a, r: -0.5 * a }), { bgPan: -0.7, bg: 1.6 }),
    arc_right:   mv('Part of an orbit.', 'The hero look.', (a) => two({ z: 1.02, x: -0.035 * a, r: -0.5 * a }, { z: 1.06, x: 0.035 * a, r: 0.5 * a }), { bgPan: -0.7, bg: 1.6 }),
    parallax:    mv('Push where the subject comes forward faster than the room.', 'Depth.', (a) => two({ z: 1 }, { z: 1 + 0.11 * a }), { bg: 0.25, needs: 'cutout' }),
    dolly_zoom:  mv('Subject holds still while the room rushes in.', 'Realisation, dread. Once per film.', (a) => two({ z: 1 }, { z: 1 }), { bgZoom: (a) => [1, 1 + 0.42 * a], needs: 'cutout', big: true }),
    rack_to_subject: mv('Focus pulls from the room to the person.', 'Now look at them.', (a) => [{ at: 0, z: 1, fgBlur: 13 * a, bgBlur: 0 }, { at: 0.18, z: 1.008, fgBlur: 13 * a, bgBlur: 0 }, { at: 0.55, ease: C, z: 1.025, fgBlur: 0, bgBlur: 14 * a }, { at: 1, ease: 'linear', z: 1.04, fgBlur: 0, bgBlur: 14 * a }], { needs: 'cutout' }),
    rack_to_background: mv('Focus leaves the person for the room.', 'Something is behind them.', (a) => [{ at: 0, z: 1, fgBlur: 0, bgBlur: 14 * a }, { at: 0.35, z: 1.01, fgBlur: 0, bgBlur: 14 * a }, { at: 0.72, ease: C, z: 1.025, fgBlur: 13 * a, bgBlur: 0 }, { at: 1, ease: 'linear', z: 1.03, fgBlur: 13 * a, bgBlur: 0 }], { needs: 'cutout' }),
    handheld:    mv('Operator on foot.', 'Real, urgent.', () => two({ z: 1.03 }, { z: 1.03 }), { shake: 1 }),
    steadicam:   mv('Floating follow with a gentle push.', 'Following a thought.', (a) => two({ z: 1.02 }, { z: 1.02 + 0.06 * a }), { shake: 0.35 }),
    drift:       mv('Slow float with no destination.', 'Memory, calm.', (a) => two({ z: 1.03, x: -0.015 * a, y: 0.01 * a, r: -0.35 * a }, { z: 1.05, x: 0.015 * a, y: -0.01 * a, r: 0.35 * a })),
    dutch:       mv('Frame leans.', 'Something is wrong.', (a) => two({ z: 1.04, r: 0 }, { z: 1.08, r: 3.5 * a })),
    punch_in:    mv('Hard cut closer on a word.', 'Emphasis.', (a, o) => [{ at: 0, z: 1 }, { at: o.hit ?? 0.5, z: 1 + 0.22 * a, ease: 'hold' }, { at: 1, z: 1 + 0.24 * a, ease: 'linear' }], { big: true }),
    crash_zoom:  mv('Zoom slams in.', 'Shock, comedy.', (a, o) => { const h = o.hit ?? 0.45; return [{ at: 0, z: 1 }, { at: Math.max(0, h - (o.fast ?? 0.12)), z: 1.0, ease: 'linear' }, { at: h, z: 1 + 0.42 * a, ease: 'cubic(0.7,0,0.2,1)' }, { at: 1, z: 1 + 0.44 * a, ease: 'linear' }]; }, { big: true }),
    impact:      mv('Frame takes a hit and settles.', 'A blow, a drop, a stamp.', (a) => two({ z: 1.05 }, { z: 1.04 }), { shakeKeys: (a, o) => { const h = o.hit ?? 0.1; return [[0, 0], [Math.max(0, h - 0.001), 0], [h, 4 * a], [Math.min(1, h + 0.35), 0], [1, 0]]; } }),
  };
  const TRANSITIONS = {
    hard: 'Straight cut. The default for at least four joins in five.',
    dissolve: 'Time passes.', dip: 'Chapter change through black.', whip: 'Same energy, new place.', leak: 'Light spills over the lens. Memory, warmth.',
    focus: 'Defocus out, focus in. Thought, waking.', match: 'Shapes line up and the scale carries through.', flash: 'Impact, camera flash.',
  };
  const T_MAP = { dissolve: 'crossfade', dip: 'dip', whip: 'whip', leak: 'leak', focus: 'focus', match: 'zoom', flash: 'flash' };
  const T_DUR = { dissolve: 0.4, dip: 0.6, whip: 0.3, leak: 0.7, focus: 0.6, match: 0.4, flash: 0.2 };
  // Speed profiles: [fraction of the shot, playback speed], straight lines between.
  const RAMPS = {
    slow_hit: [[0, 1], [0.35, 1], [0.45, 0.35], [0.75, 0.35], [0.85, 1], [1, 1]],
    into_slow: [[0, 1.6], [0.4, 1.6], [0.55, 0.45], [1, 0.45]],
    out_of_slow: [[0, 0.45], [0.55, 0.45], [0.7, 1.7], [1, 1.7]],
  };
  const rampMean = (r) => { let s = 0; for (let i = 1; i < r.length; i++) s += (r[i][0] - r[i - 1][0]) * (r[i][1] + r[i - 1][1]) / 2; return s; };

  /* 3D camera moves. b = {position, target, focal}; returns camera keyframes between t0 and t1. */
  const v = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
  const rotY = (p, c, deg) => { const a = deg * Math.PI / 180, x = p[0] - c[0], z = p[2] - c[2]; return [c[0] + x * Math.cos(a) + z * Math.sin(a), p[1], c[2] - x * Math.sin(a) + z * Math.cos(a)]; };
  const RIGS = {
    dolly_in: (b, a) => ({ position: [b.position, v(b.position, b.target, 0.35 * a)] }),
    dolly_out: (b, a) => ({ position: [v(b.position, b.target, 0.35 * a), b.position] }),
    truck_left: (b, a) => ({ position: [[b.position[0] + a, b.position[1], b.position[2]], [b.position[0] - a, b.position[1], b.position[2]]], target: [[b.target[0] + a, b.target[1], b.target[2]], [b.target[0] - a, b.target[1], b.target[2]]] }),
    truck_right: (b, a) => RIGS.truck_left(b, -a),
    crane_up: (b, a) => ({ position: [[b.position[0], Math.max(0.3, b.position[1] - 0.8 * a), b.position[2] * 0.85], [b.position[0], b.position[1] + 2.6 * a, b.position[2] * 1.15]] }),
    crane_down: (b, a) => { const k = RIGS.crane_up(b, a); return { position: k.position.reverse() }; },
    orbit_left: (b, a) => ({ position: [0, 0.25, 0.5, 0.75, 1].map((k) => rotY(b.position, b.target, (k - 0.5) * -70 * a)), ease: 'linear' }),
    orbit_right: (b, a) => RIGS.orbit_left(b, -a),
    dolly_zoom: (b, a) => { const near = v(b.position, b.target, 0.55 * a), d0 = Math.hypot(...b.position.map((x, i) => x - b.target[i])), n = 5, pos = [], fl = []; for (let i = 0; i < n; i++) { const p = v(b.position, near, i / (n - 1)); pos.push(p); fl.push(b.focal * Math.hypot(...p.map((x, j) => x - b.target[j])) / d0); } return { position: pos, focalLength: fl, ease: 'linear' }; },
    top_down: (b) => ({ position: [b.position, [b.target[0], b.target[1] + Math.hypot(b.position[0] - b.target[0], b.position[2] - b.target[2]), b.target[2] + 0.01]] }),
    low_hero: (b, a) => ({ position: [[b.position[0] - 0.5 * a, 0.25, b.position[2]], [b.position[0] + 0.5 * a, 0.35, b.position[2] * 0.8]] }),
    whip_pan: (b, a) => ({ target: [[b.target[0] - 6 * a, b.target[1], b.target[2]], b.target], ease: 'cubic(0.8,0,0.1,1)' }),
    dutch: (b, a) => ({ roll: [0, 12 * a] }),
  };
  function cameraKeys(name, { position = [0, 1.2, 8], target = [0, 0.6, 0], focal = 50, start = 0, end = 4, amount = 1, ease = S } = {}) {
    if (!RIGS[name]) throw new Error(`Unknown 3D camera move "${name}". Use ${Object.keys(RIGS).join(', ')}.`);
    const k = RIGS[name]({ position, target, focal }, amount), e = k.ease || ease, out = {};
    for (const [p, arr] of Object.entries(k)) if (p !== 'ease') out[p] = arr.map((val, i) => ({ t: +(start + (end - start) * i / (arr.length - 1)).toFixed(4), v: val, ease: e }));
    return out;
  }
  // Light rigs for 3D scenes: [kind, color, intensity, position, extra]
  const L = (id, name, props) => ({ type: 'light', id, name, props });
  const LIGHT_RIGS = {
    'three-point': [L('key', 'Key', { kind: 'spot', color: '#fff1e0', intensity: 150, position: [4, 5, 4], angle: 40 }), L('fill', 'Fill', { kind: 'directional', color: '#cfe0ff', intensity: 0.7, position: [-5, 3, 4], castShadow: false }), L('rim', 'Rim', { kind: 'spot', color: '#ffffff', intensity: 130, position: [-2, 5, -5], angle: 45, castShadow: false })],
    noir: [L('key', 'Hard key', { kind: 'spot', color: '#ffffff', intensity: 220, position: [5, 6, 1], angle: 24 }), L('rim', 'Thin rim', { kind: 'spot', color: '#c8d4ff', intensity: 60, position: [-4, 4, -5], angle: 30, castShadow: false })],
    'golden-hour': [L('sun', 'Low sun', { kind: 'directional', color: '#ffb36b', intensity: 3.6, position: [-7, 2, 3] }), L('sky', 'Sky', { kind: 'hemisphere', color: '#9db7e8', groundColor: '#c98a5a', intensity: 0.7, castShadow: false })],
    moonlight: [L('moon', 'Moon', { kind: 'directional', color: '#9cb8ff', intensity: 1.6, position: [4, 8, -3] }), L('bounce', 'Bounce', { kind: 'hemisphere', color: '#32436e', groundColor: '#0c1020', intensity: 0.8, castShadow: false })],
    neon: [L('left', 'Magenta', { kind: 'point', color: '#ff2f92', intensity: 60, position: [-3.5, 2.2, 2.5], castShadow: false }), L('right', 'Cyan', { kind: 'point', color: '#25d3ff', intensity: 60, position: [3.5, 2.2, 2.5] }), L('back', 'Violet back', { kind: 'spot', color: '#8a5cff', intensity: 90, position: [0, 5, -5], castShadow: false })],
    butterfly: [L('key', 'Beauty key', { kind: 'spot', color: '#fff6ee', intensity: 170, position: [0, 5.5, 5], angle: 42 }), L('fill', 'Low fill', { kind: 'directional', color: '#ffffff', intensity: 0.5, position: [0, -1, 6], castShadow: false })],
    silhouette: [L('back', 'Backlight', { kind: 'spot', color: '#ffe2bd', intensity: 320, position: [0, 4, -7], angle: 60, castShadow: false })],
  };
  return { GRADE_EXTRA, LOOKS, LENSES, LIGHTS, SETS, LETTERING, EFFECTS, FRAMING, MOVES, TRANSITIONS, T_MAP, T_DUR, RAMPS, rampMean, RIGS, cameraKeys, LIGHT_RIGS };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CINEMA;
