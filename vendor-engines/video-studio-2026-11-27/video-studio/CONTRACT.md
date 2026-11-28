# Contract for `moves/` and `blocks/`

The next agents add library items against this page only. `build.mjs` is the only consumer.

## Files and ids
- One item = one file: `blocks/<id>.mjs` or `moves/<id>.mjs`, `export default { id, ... }`. `id` equals the file name (lowercase, digits, dashes). The spec names it by id; dropping the file in is the whole install (the schema enum is built from the folder at run time).
- No file paths, no network, no `Date.now()`, no unseeded `Math.random()` (use `ctx.rng`), no `repeat: -1` in anything a block or move emits.

## The `ctx` every item receives
| Field | Meaning |
|---|---|
| `p` | id/class prefix, unique per shot and slot (`s02-c` content, `s02-t` text, `s02-cam` camera, `s02-xo` / `s02-xi` transition out / in). **Every id and class you emit starts with `p`** (scene CSS is not scoped). |
| `vars` | (blocks) the spec's vars merged over your declared defaults, already type-checked |
| `look` | the look JSON: `palette.{bg,surface,ink,mid,accent}`, `fonts.{display,body}.{family,weight}`, `type_scale.{display,h1,h2,body,caption}` (px at a 1080 short side) |
| `m` | the look's motion resolved from `motion-tokens.json`: `enter`, `exit`, `camera`, `pop` (GSAP ease strings), `enter_s`, `exit_s`, `ui_s` (seconds), `stagger` (seconds) |
| `tokens` | raw `motion-tokens.json` (use `tokens.curves[name].gsap` for a named curve the look doesn't map) |
| `W`, `H`, `u` | blocks: the safe box's px (see below); moves: the canvas px. `u = min(canvas W,H)/1080` either way, multiply every px size by it |
| `dur`, `fps`, `shot` | shot length (s), frame rate, the spec shot (read-only) |
| `rng`, `esc` | seeded PRNG (per shot, deterministic); HTML-escape for any var text you print |
| `cam` | selector of the shot's camera wrapper, e.g. `#s02-cam` |

## Block: `{ id, vars, render(ctx) -> { html, css, js } }`
- `vars`: `{ name: { type: 'string'|'number'|'boolean'|'enum'|'asset', required?, default?, maxLength?, options? } }`. An `asset` var takes an `assets.json` id in the spec; the compiler copies the file into the project and your `ctx.vars.name` is a ready URL string (`assets/<id>.<ext>`); an unknown id fails the build. Declare every value the block shows or varies; never hard-code copy, colours, fonts or sizes. Colours and fonts come from `look`, sizes from `type_scale * u`, timing and eases from `m`.
- `html` goes inside the camera wrapper. Put `data-depth="0..1"` (0 far, 1 near) on your outer wrapper so camera moves can parallax it; animate children, never the depth wrapper. No CSS `transform` on anything you tween; centre with flex.
- `js` runs inside the scene with `tl` (the shot's paused GSAP timeline) in scope; times are seconds from shot start. Use `tl.fromTo` (never `from`). Blocks animate their entrance and hold; exits belong to transitions.
- A block used as a shot's `text.style` must accept a `say` string var.
- A block can also be named in a shot's `extras: [{ block, vars }]` (max 4): same vars check, same safe box, prefix `<shot>-e<k>`. Size it so it can share the box (corner or edge placement vars), since the content block is there too.
- Looks may carry font roles beyond `display`/`body` (`accent`, `mono`, `hand`) and per-font `style`, `tracking`, `fallback`; read them through `blocks/_lib/reel.mjs` `voice(look, role)`, which falls back when a look lacks the role.
- `camSafe: true` on a block: build.mjs passes a box (W/H) shrunk by the margins the shot's camera move needs (its `scale_to`/`scale_from` about the frame centre, `rise_pct`, `drift_pct`) and wraps the block's html in a div inset by them, so the block stays inside the safe box through the move. Blocks without it get the whole box (unchanged).
- `ctx.sb` is the safe box in frame px ({ x, y, w, h }), for moves that need the frame centre in safe-box coordinates.
- A transition move may set `lead_s`: the shot it enters runs its blocks' tweens on a sub-timeline that starts `lead_s` in, as the first shot always does, so the incoming blocks are there on the cut. Zero-duration `tl.set` at t=0 in a block can be skipped by that lead: put static styling in CSS instead.
- `compilerOnly: true` marks a block the compiler feeds itself (`captions`: whole-film, `ctx.captions` from the VO's word timestamps); a spec cannot name it.

## Move: camera `{ id, kind: 'camera', params, camera(ctx) -> js }`
- Tweens `ctx.cam` and/or `` `${cam} [data-depth]` `` over the whole shot (`duration: dur`, start 0) with `m.camera`. One readable move per shot. Fixed numbers live in `params`.

## Move: transition `{ id, kind: 'transition', params: { window_s, ... }, out(ctx), in(ctx) -> { html, css, js } }`
- A shot's `exit: <id>` calls `out` on that shot and `in` on the next one. Their html sits above the camera (not moved by it). `out` must land its end state on the last rendered frame, `dur - 1/fps`; `in` starts at 0.

## Easing rule
- Every tween names an ease from `m` or `tokens`; entrances decelerate (`.out`), exits accelerate (`.in`), camera moves are `.inOut`. `ease: "none"` / `"linear"` fails the build.

## Where the compiler puts things
- `index.html`: root at the spec's size and length, one host per shot (`data-start = t[0]`, `data-duration = t[1]-t[0]`). `compositions/<shot>.html`: backdrop (look gradient + 3 blobs at depths 0.1-0.75), plate (asset id from `assets.json`, depth 0.2), content block, text block, all inside `#<shot>-cam`; transitions above it.
- Safe placement is the compiler's job: a shot's content and text blocks sit in `#<shot>-safe`, a box (no `data-depth`) inset by `output.platform` and ratio from `SAFE_INSETS` in `build.mjs` (the zones `hyperframes check --safe-zone` uses; generic 9:16 clears TikTok, Reels and Shorts at once; non-9:16 gets 10% title-safe), ending above the caption band in shots where a caption is on screen (shots with no caption keep the full clear band). Blocks fill `inset:0` of it and size against `ctx.W`/`ctx.H`; never add platform margins of your own. Backdrop, plates, camera moves, transitions and captions stay full-frame.
- Look grade, texture, vignette and grain are not the block's job: `build.mjs` applies them to rendered pixels in an ffmpeg post pass.

## Registry first
- Before writing a block, run `npx hyperframes catalog --query "<what it does>" --json`. If an item fits, take its technique into the block and credit it in the header comment (as `letter-burst`, `kinetic-rise`, `end-card` and `match-cut-shape` do).

## Shot length floors (qa readcheck)
- Every text must stay on screen chars/15 + 1.5 s. A block that swaps one text for another in the same shot needs both reads: `strike-tag` with 8-10 character tags needs a shot of about 4.5 s (README, strike-tag row).
