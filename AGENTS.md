# Working in this repo (Claude, Codex and any other agent)

Motion Foundry makes motion graphics and cuts real footage. Pick the right door:

| The job | Use |
| --- | --- |
| Edit real footage (someone talking, b-roll, phone clips) | `film.json` and `node desktop/film.mjs` (this page) |
| Motion graphics, 3D, titles, product shots | a scene JSON and `npx electron . --render` (`--schema` prints the format) |
| Effects, designed titles, virtual worlds | layers `fx`, `lettering`, `set`, by name in `film.json` or added in the app |
| A ready-made animated style | `docs/style-atlas-ours/KIT.md` |
| Sound effects | `desktop/sound/README.md` |

Setup once: `npm install && npm run build`. Word timings need `pip install faster-whisper`; cutouts need
`pip install onnxruntime opencv-python-headless numpy`. Everything runs on this computer and costs nothing.

## How to cut a film

Do the steps in order. Each one is cheap and catches what would be expensive later.

1. `film init clip.mp4` writes `film.json`: words transcribed, dead air dropped, one shot per phrase.
2. `film cut film.json` opens the rough cut page. The person taps words out, reorders, saves. If nobody is there, edit
   `in`/`out` yourself from the words.
3. Write the shot list: one look for the film, then framing, move and `why` for each shot. `film vocabulary` lists
   every choice.
4. `film check film.json`. Fix every FAIL. Read every warning; keep one only on purpose.
5. `film rough film.json` for pacing. Seconds to make. Show it before spending time on the picture.
6. `film cutout film.json` if any shot needs depth. Look at the `check.jpg` it names: hair, fingers, shoulders.
7. `film storyboard film.json` and look at it. Start, middle and end of every shot on one picture. Fix here.
8. `film render film.json`. After that a change renders only the shots it touched.
9. Watch the file, listen to it, then hand it over with its length and how long it took (`.film/times.jsonl`).

`film` above means `node desktop/film.mjs`. In the packaged app: `"Motion Foundry.exe" --film <command> ...`, or set
`MF_APP` to the exe. `film open film.json` writes the whole film as `scene.json` to adjust by hand in the window.

To save time and tokens: never render everything to check one shot (`--only s04`, or the storyboard); use `--draft`
for motion at half size; use `film sound` when only sound changed; read the storyboard, not frame after frame.

## film.json

```json
{
  "name": "Launch", "size": [1080, 1920], "fps": 30,
  "look": "blockbuster", "lens": "35mm", "light": "low_key",
  "trim": { "exposure": -0.1 }, "fadeIn": 0.25, "fadeOut": 0.5,
  "captions": { "style": "plain", "wordsPerLine": 3, "y": 0.735 },
  "music": { "file": "bed.wav", "level_db": -14 },
  "sources": { "main": { "src": "clip.mp4", "words": "words.json", "subject": [0.5, 0.42] } },
  "shots": [
    { "id": "s01", "src": "main", "in": 12.4, "out": 15.9, "framing": "WS", "move": "static",
      "why": "plain statement" },
    { "id": "s02", "src": "main", "in": 16.2, "out": 19.0, "framing": "MCU", "lens": "85mm",
      "move": { "name": "push_in", "amount": 0.8 }, "why": "the claim lands",
      "text": [{ "t": 0.4, "dur": 1.6, "words": "One take", "style": "title" }],
      "sfx": [{ "sound": "hit-deep", "at": 0.4, "level_db": -10 }] },
    { "id": "s03", "dur": 2, "card": "#07080a", "cut": { "type": "dip", "dur": 0.6 }, "why": "sign off",
      "text": [{ "t": 0.3, "words": "Motion Foundry", "style": "title", "y": 0.46 }] }
  ]
}
```

- `in`/`out` are seconds in the source. `subject` is where the face is in the source picture, 0 to 1; read it off a
  still. Cutouts fill it in. A shot can set its own when the person has moved.
- `move`: a name, or `{name, amount, hit}`. `amount` 1 is the default size. `hit` is the second inside the shot where
  a crash zoom, punch-in or impact lands: put it on a word.
- `cut` is the way into this shot. Leave it out for a straight cut. Both shots keep running through a transition, so
  leave half its length of spare footage on each side.
- `lens` depth, `light` marked [needs cutout], and the moves marked [needs cutout] separate the person from the room.
  `depth` sets background blur in px, `room` how bright the background stays (0 to 1).
- `audio`: `{ "lead": 0.2 }` lets this shot's sound start before its picture (J cut), `{ "tail": 0.3 }` lets it run on
  over the next one (L cut), `false` mutes it. `speed` and `ramp` change playback speed; a ramp has no voice.
- `trim`: `exposure` in stops, `temp`, `sat`, `punch`, or any grade field. Trims match shots. They do not restyle them.
- `layers`: any Motion Foundry layers, timed from the start of the shot, front to back.
- Still pictures work as `src` with `in: 0` and `out:` the length.

## Effects and lettering: the wow

```json
{ "id": "s03", "src": "main", "in": 30.2, "out": 31.6, "why": "he cannot afford it",
  "fx": { "name": "banknote", "text": ["BANK OF NOPE", "99", "CANNOT AFFORD IT"] } },
{ "id": "s04", "src": "main", "in": 28.1, "out": 29.0, "why": "get me out", "set": { "name": "inferno", "hits": [0.1] },
  "text": [{ "t": 0.02, "words": "Out!", "style": "lava", "size": 420, "y": 0.2, "behind": true }] }
```

- `fx` takes over the whole shot: 50 effects from the reels Casey loved, drawn with the same code (sticker, newspaper,
  arcade, cartoon, moon, freeze, portal, banknote, timeline...). `film vocabulary` lists each with its best length and what `text`
  fills. Some need drawings, hand positions or an empty room: `film cutout` makes those too. Always set the words; the built-in ones belong to the first reel.
- `text` styles `chrome gold glass balloon ice lava neon holo slime brush candy comic` are lettering with a real
  surface, and every letter moves. `anim`, `exit: "burst"`, `shine`, `color`, `font`, `depth` and `outline` are yours.
  `title`, `word`, `line`, `lower` and `credit` are plain type: use them for information, never for the big moment.
- Pick the material that means the word: lava for danger, ice for a stop, gold for a legend.

**Reel recipe, when the job is wow:** a new effect, world or title every 1 to 2 seconds; the first one inside two
seconds; every effect answers the words being said; no effect and no material twice in a row; break it once with a
second of raw footage or silence; end on a designed card. Fourteen shots in 22 seconds is about right. The slower craft
rules below are for interviews, story and trailers.

**It must not look generated.** No plain white capitals as titles. No default words left in. Words never cover a face or
run off the frame. One accent colour through the film (`accent`). Look at the storyboard at full size and ask what a
designer would fix, then fix it, before rendering.

## The design kit: one film, one brand

`"kit": "battlelabs"` in `film.json` loads `desktop/film/kits/battlelabs.json`: colours (accent, ink, paper, support),
typefaces (display, body, optional lettering), the lettering materials allowed, and a logo. Always set it for Casey's
videos. Effects that are designs (newspaper, poster, dial, magazine...) are repainted in the kit; places and weather keep
real colours. `"logo": true` on a card shows the logo. A path to another kit works too. To add a brand, copy the file.

## Watch it being made

`film live film.json` opens the Motion Foundry window and keeps it in step with `film.json`: each time you save, the
window shows the new cut. When a person is at the computer, start this first so they can see the work.

## Virtual sets: put the person somewhere else

```json
{ "id": "s04", "src": "main", "in": 24.7, "out": 26.8, "framing": "WS", "move": "push_in", "why": "...",
  "set": { "name": "storm", "hits": [0.2, 1.2], "dolly": [0, 0.6] },
  "text": [{ "t": 0.1, "words": "NO CREW", "style": "title", "size": 255, "y": 0.235, "behind": true }] }
```

- Places: `storm`, `orbit`, `inferno`, `desert`, `city`. Weather in front comes with them (rain, embers, dust); change
  it with `front: [["rain", 1.2]]`. The person is lit in the colours of the place, with an edge light.
- `hits` are lightning strikes or explosions, in seconds from the start of the shot. Light, camera shake and sound
  follow. Put them on a word.
- `film cutout` also follows the phone's movement, and the virtual camera copies it, so the place stays put while the
  person walks. `follow: 0` turns that off.
- `behind: true` puts a title between the place and the person. `vanish: [1.7, 3.7]` blows the person away as sand.
- `raw: true` shows a shot straight from the camera. A second of raw footage makes the next shot feel huge.

**When someone asks for Hollywood, effects or "wow", mix `fx`, sets, hits and material lettering, and make it obvious in
the first two seconds.** Grading and slow pushes alone are a finish. Casey looked at a film made only of those and saw a slightly
blurred video of himself. Save restraint for interviews and drama, or when it is asked for.
Check skin: compare a still with the raw frame. The light may change colour; the person should not look lighter or
darker than they are. If they do, change `subject: { "gain": 1.1 }`.

## What makes it look like cinema

The checks hold the numbers (`RULES` in `desktop/film/compile.mjs`). The judgement is yours.

1. **One idea per shot.** If you cannot fill in `why`, cut the shot.
2. **Most joins are straight cuts.** A transition says something: a leak is a new chapter, a dissolve is time passing.
   Two kinds in a film at most.
3. **A move needs a reason and room.** Push in when it matters, pull out when it ends, hold still while someone says
   something that works by itself. About a third of shots should not move. Never move a shot under 1.5 s.
4. **Change the size when you cut on the same person**, by a clear step (WS to MCU), or it reads as a glitch.
5. **One look.** Pick it for the story, before shot one. Dark rooms with lit people read as film; flat bright rooms
   read as phone. `low_key` with a cutout is the biggest single change you can make to phone footage.
6. **The big moves work once**: dolly_zoom, crash_zoom, impact. Save them for the turn.
7. **Cut on the word or the breath, not after it.** Let sound lead picture by a few frames when the next line answers
   the last one.
8. **Sound is half of it.** A quiet bed, a cue on every transition, silence before the important line.
9. **Text is short, big and off the face.** Long enough to read twice.
10. **Do not enlarge past the pixels.** For close-ups, ask for 4K.

Never publish or post for the person. Do not change how someone looks or put words in their mouth. Say plainly if a
shot was reconstructed (background repainted, reframed) when it matters to the viewer.

## 3D scenes

In the app or any script on the page: `MF.look('noir')`, `MF.lightRig('three-point')`,
`MF.cameraMove('dolly_zoom', { start: 0, end: 4, focal: 50 })`. Moves are written as ordinary keyframes on the
camera, so they can be edited after. Several camera layers with different start and end times cut between cameras.
`npx electron . --schema` lists all of it under `cinema`.

## Changing the code

- `desktop/film/cinema.js` holds the vocabulary. The app and the command line both read it, so add a look or a move
  there once and run `npm run build`.
- `src/js/02d-effects.js` holds the reel effects, `02c-lettering.js` the materials, `02b-sets.js` the worlds. A new effect made
  anywhere else (a skill, a one-off reel) belongs here too, plus one line in `cinema.js`. This app is the home of the
  best version; nothing better should live outside it.
- New finishing must be off by default. Old scenes have to render the same pixels; compare stills before and after.
- Test by rendering, not by reading.
