# blender/ - procedural Blender asset recipes

Headless Blender 5.3 (`-b --factory-startup`, no MCP) renders a named recipe with the look's palette, ffmpeg encodes it, and
`assets.mjs add` registers it (source `Blender 5.3 recipe <name> + params {...}`, licence `own work`). Same seed + params = same output.

```
node blender/make.mjs <recipe> --id <asset-id> [--look word-pop-candy|noir-gold|clean-explainer] [--ratio 9:16|16:9|1:1]
     [--seconds 4] [--fps 30] [--quality draft|final] [--seed 1] [--move <camera move>] [--orbit-deg 60] [--depth]
     [--rig three-point|noir-rim|candy-high-key] [--no-register] [--<recipe option> <value> ...]
node blender/make.mjs --list                     # recipes and their options
node blender/peek.mjs <clip|image> <out.png>     # start / middle / end frames, alpha over grey
node blender/peek.mjs --contact <out.jpg> <files...>
bash blender/samples/make-samples.sh [filter]    # rebuild the sample set; times go to samples/times.tsv
```

- Output: `assets/blender/<id>.png|.mp4|.webm` (+ `<id>-depth.png|.mp4` with `--depth`). Work files: `blender/.work/<id>/` (job.json, frames).
- Draft = 540 px short side (textures 1024^2), EEVEE 16 samples / Cycles 24. Final = 1080 px (textures 2048^2), EEVEE 128 / Cycles 256-512.
- Engines: this machine has an Intel Iris Xe iGPU; Cycles finds no GPU device (CUDA/OptiX/HIP/oneAPI list CPU only), so Cycles runs on CPU and is used only for texture stills. Everything animated is EEVEE (runs on the iGPU headless).
- Neutral render: AgX view, look None (textures: Standard, so the albedo reads true). Grade, grain, vignette come later from build.mjs.
- Brand-colour product shots (`scenes/wp_tiles.py`, Word Pop tiles) use the Khronos PBR Neutral view instead: AgX turned the indigo ink `#2A1760` grey-lilac and the yellow `#FFC93C` buff, PBR Neutral keeps albedos true below its shoulder. Keep lit faces under the shoulder (pass 2 exposure -3.3, world fill 1.5) or highlights flatten to white. Downstream the look's LUT (`wp-candy-01`) is a display-referred creative grade, not a second tone-map, but it warms highlights (neutral 246,243,240 -> 255,249,230).
- Loops: plates move on closed paths (frame N+1 = frame 1). Overlays and hero clips are not loops (light-leak sweeps once).
- Camera moves (hero recipes): `static`, `dolly-in-slow`, `push-in-emotional`, `crane-reveal`, `rack-focus` (adds 3 foreground spheres, real DOF focus pull), `orbit` (`--orbit-deg 360` loops).
- `--seconds 0` on a plate renders one still; add `--depth` for a disparity map (16-bit, near = white) for `parallax-3layer`.

| Recipe | Family | Options | Output | Draft time |
|---|---|---|---|---|
| paper | texture | tone, light_el | tileable PNG | 57 s |
| brushed-gold | texture | light_el | tileable PNG | 42 s |
| dark-marble | texture | light_el | tileable PNG | 39 s |
| fabric | texture | tone, threads | tileable PNG | 44 s |
| candy-plastic | texture | tone, pattern=domes/swirl/plain, domes | tileable PNG | 52 s |
| studio-sweep | plate | tone | MP4 loop / still | 132-152 s (3 s) |
| light-shafts | plate | haze, light | MP4 loop / still | 144 s (3 s), still 13 s |
| depth-field | plate | rig, count, focus, fstop, lens | MP4 loop / still | 99-128 s (3 s) |
| dust-motes | overlay | count, fstop, beam, shaft | MP4 on black (screen) | 73 s |
| bokeh | overlay | count, intensity | MP4 on black (screen) | 55 s |
| light-leak | overlay | intensity | MP4 on black (screen) | 52 s |
| steam | overlay | kind=steam/smoke, density, speed | MP4 on black (screen) | 116 s |
| text-3d | hero | text, font, material=candy/gold/satin/chrome/marble, rig, fstop | VP9 alpha WebM + shadow | 247-322 s |
| letter-tile | hero | letter, rig | VP9 alpha WebM + shadow | 287 s |
| product-pedestal | hero | rig | VP9 alpha WebM + shadow | 280-414 s |

Lighting rigs (`lib.py rig()`, chosen per look or with `--rig`): `three-point` (key 45 deg, cool fill, strip rim), `noir-rim` (small hard top key, two strong strip rims, 6:1), `candy-high-key` (overhead softbox, wrap fill, soft back light, 2:1). Each also builds a matching procedural studio environment for reflections.

Shadow catcher: EEVEE ignores `is_shadow_catcher` (Cycles only), so the hero rig lights are light-linked to the hero, a soft sun is linked to the ground only, and the ground shader turns lit / unshadowed level (calibrated by a tiny render) into alpha. The ground material must be BLENDED; DITHERED renders opaque.

Fonts: the looks' web fonts are not local files, so text uses Windows stand-ins (Arial Black / Bodoni Bold / Segoe UI Black); pass `--font <ttf>` for the real one.

Later (not used now, procedural only):
- HDRI: replace `studio_env()` in `world()` with an Environment Texture node; keep the camera-ray mix so the background stays clean.
- PBR texture set: an Image Texture per map (base colour, roughness, normal via Normal Map node) in place of the `mat_*` node trees; `coords` mode stays UV.
- Imported model: `bpy.ops.wm.gltf_import` / `import_scene.fbx` in a hero recipe, scale to its bounding box, then `hero_finish()` as for the jar.
