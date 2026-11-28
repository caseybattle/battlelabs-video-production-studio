"""Motion Foundry -> Unreal Engine shot renderer.

Rebuilds a 3D shot exported from Motion Foundry (shot.json + shot.glb in this folder) as an Unreal level and Level
Sequence, then renders it with Movie Render Queue to ./render/mf.0000.png, mf.0001.png, ... Import that folder back
into Motion Foundry with "Import Unreal render" (scene panel) and it lands where the 3D layers were.

Needs: Unreal Engine 5.3 or newer, with these plugins enabled: Python Editor Script Plugin, Movie Render Queue,
glTF Importer (Interchange). Open any project (a Blank project is fine), then either:
  * Tools > Execute Python Script... and pick this file, or
  * in the Output Log Python console:  MF_SHOT_DIR = r"<this folder>"; exec(open(MF_SHOT_DIR + r"\\mf_unreal_render.py").read())
  * or have Claude run it through the unreal-mcp connection.
  * headless (Linux cloud GPU, verified on UE 5.9): UnrealEditor <project>.uproject -RenderOffscreen -unattended
    -nosplash -NoSound -DDC-ForceMemoryCache "-ini:Engine:[Zen]:AutoLaunch=false" "-ExecCmds=py <folder>/run.py"
    with MF_QUIT_WHEN_DONE=1 in the environment; run.py sets MF_SHOT_DIR and execs this file.
    (-ExecutePythonScript quits before the render runs. Without the Zen AutoLaunch=false override a fresh container
    hangs at startup waiting for the local Zen cache server, which never becomes healthy there.)
Rendering runs in the background; frames appear in ./render as they finish, then ./render/_done.txt.

Coordinates arrive already converted to Unreal space (Z up, centimeters). If imported meshes face the wrong way,
change "meshFix" (pitch, yaw, roll applied in each mesh's local space) in shot.json and run again.
Light intensities are approximate conversions; adjust the spawned lights to taste before rendering.

Atmosphere (shot.json "atmosphere", from the scene's 3D world settings): exponential height fog with the scene's fog
color, distance and height; optional volumetric fog so lights cast visible beams; light shafts on directional lights;
an optional sky atmosphere. "output" is "alpha" (transparent background, 3D composites under Motion Foundry's 2D) or
"plate" (opaque full frame; fog and sky fill the background, Motion Foundry places it under everything). The mode is
written into render/_done.txt so the import knows where to put the frames.
"""
import json
import math
import os

import unreal

HERE = globals().get("MF_SHOT_DIR") or (os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.getcwd())
SHOT = json.load(open(os.path.join(HERE, "shot.json"), "r", encoding="utf-8"))
SAFE = "".join(c if c.isalnum() else "_" for c in SHOT.get("name", "Shot"))[:40] or "Shot"
DEST = "/Game/MotionFoundry/" + SAFE
FPS = int(SHOT["fps"])
N = int(SHOT["frames"])
OUT_DIR = os.path.join(HERE, "render")

asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
log = unreal.log
MF_PRE_ISSUES = []  # problems found before the atmosphere section; merged into MF_ISSUES


def step(msg):
    log("[Motion Foundry] " + msg)


# ---------------------------------------------------------------- 1. import geometry
# Re-runs start clean: drop what an earlier run of this shot created.
if unreal.EditorAssetLibrary.does_directory_exist(DEST):
    unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).new_level("/Temp/MF_Scratch")
    unreal.EditorAssetLibrary.delete_directory(DEST)
    step("Removed previous run's assets in " + DEST)
step("Importing shot.glb into " + DEST)
task = unreal.AssetImportTask()
task.filename = os.path.join(HERE, "shot.glb")
task.destination_path = DEST + "/Meshes"
task.automated = True
task.replace_existing = True
task.save = True
asset_tools.import_asset_tasks([task])

meshes = {}  # layer id -> [StaticMesh]
unnamed = []
for path in unreal.EditorAssetLibrary.list_assets(DEST + "/Meshes", recursive=True, include_folder=False):
    asset = unreal.EditorAssetLibrary.load_asset(path)
    if not isinstance(asset, unreal.StaticMesh):
        continue
    name = asset.get_name()
    if "__" not in name:
        unnamed.append(asset)
        continue
    layer_id = name.split("__")[0]
    if layer_id.startswith("SM_"):
        layer_id = layer_id[3:]
    meshes.setdefault(layer_id, []).append(asset)
# Textures never stream. Screen states and prints first appear mid-shot (stacked typing states switch on by
# visibility), and a streamed texture that was never on screen arrives as its lowest mip: a blank white laptop
# screen for a frame or several (full render 2026-11-27, s05 frames ~16-32). never_stream keeps every mip resident
# from the start; mips are kept (not NoMipmaps) so small prints on the wall do not alias. The render settings below
# also turn streaming off and flush it.
_tex_fixed = 0
for path in unreal.EditorAssetLibrary.list_assets(DEST, recursive=True, include_folder=False):
    asset = unreal.EditorAssetLibrary.load_asset(path)
    if not isinstance(asset, unreal.Texture2D):
        continue
    try:
        asset.set_editor_property("never_stream", True)
        unreal.EditorAssetLibrary.save_loaded_asset(asset)
        _tex_fixed += 1
    except Exception as e:
        MF_PRE_ISSUES.append("texture %s never_stream failed: %s" % (asset.get_name(), e))
step("Textures set to never stream: %d" % _tex_fixed)
# A glTF holding a single mesh is imported under the file's name ("shot"), not the mesh's: pair the leftovers.
missing = [o["id"] for o in SHOT["objects"] if o["id"] not in meshes]
if len(missing) == 1 and len(unnamed) == 1:
    meshes[missing[0]] = unnamed
    step("Single-mesh import: mapped %s to layer %s" % (unnamed[0].get_name(), missing[0]))
step("Found meshes for layers: " + ", ".join(sorted(meshes)))

# ---------------------------------------------------------------- 2. level, lights, post
level_path = DEST + "/MF_Level"
les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
if not les.new_level(level_path):
    les.load_level(level_path)


def rot_from_dir(d):
    x, y, z = d
    return unreal.Rotator(roll=0.0, pitch=math.degrees(math.atan2(z, math.hypot(x, y))), yaw=math.degrees(math.atan2(y, x)))


def try_set(obj, names, value):
    """set_editor_property under the first name this engine knows; a miss is recorded in MF_PRE_ISSUES (and so in
    render/_done.txt) instead of failing the render."""
    for name in (names if isinstance(names, (list, tuple)) else [names]):
        try:
            obj.set_editor_property(name, value)
            return True
        except Exception:
            continue
    MF_PRE_ISSUES.append("missing %s on %s" % (names, obj.get_class().get_name()))
    return False


def srgb_to_linear(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


# Soft light (shot.json "lighting"; exports made before it keep the old sun and sky values, plus Lumen).
#   shadowSoftness 0..1 -> sun source angle / local light source radius (edges widen with distance from the caster).
#     The gobo edges were already about as wide as the preview's; what read as "razor sharp" was the black core,
#     which the fill below fixes, so the angle stays modest.
#   envFill: the preview's environment-map fill in Motion Foundry light units, which the bridge used to drop. It is
#     added to the sky light, which before carried only the hemisphere light's raw 0.1-0.2: shadows sat at ~1-2% of
#     the sun, i.e. near black.
#   SKY_PER_FILL: Unreal sky-light intensity per Motion Foundry unit of fill. The sun is 3x its MF intensity, so the
#     preview's key:fill needs sky irradiance 3 x fill. The real-time-captured plate sky is the fog colour at an
#     assumed average radiance of 0.5, giving pi * 0.5 * I, so I = 3 / (pi * 0.5) ~ 1.9 per unit. Calibrate on the
#     first GPU frame; "skyScale" in shot.json "lighting" overrides it without re-exporting.
LIGHTING = SHOT.get("lighting") or {}
SOFT = float(LIGHTING.get("shadowSoftness", 0.0))
ENV_FILL = float(LIGHTING.get("envFill", 0.0))
SKY_PER_FILL = float(LIGHTING.get("skyScale", 1.9)) if LIGHTING else 1.0
SKY_RADIANCE = 0.5  # assumed average radiance of the captured sky; also scales the lower hemisphere colour
GROUND = LIGHTING.get("groundColor") if LIGHTING else None


def setup_sky(comp, ground):
    comp.set_editor_property("real_time_capture", True)
    if ground is not None:  # the preview's hemisphere light lights from below with its ground colour; Unreal's lower
        # hemisphere is black by default, which removes all warm bounce from under the horizon.
        try_set(comp, ["lower_hemisphere_is_black", "lower_hemisphere_is_solid_color"], True)  # C++ bLowerHemisphereIsBlack
        try_set(comp, "lower_hemisphere_color", unreal.LinearColor(*[srgb_to_linear(c) * SKY_RADIANCE for c in ground], 1.0))


env_left = ENV_FILL  # the environment fill rides on the first sky light (Unreal renders only one)
LIGHT_COMPS = []  # (kind, component) for atmosphere settings below
LIGHT_ANIM = []  # (light record, actor, component, intensity multiplier, offset) for lights carrying "frames"
for L in SHOT.get("lights", []):
    loc = unreal.Vector(*L["location"])
    color = unreal.LinearColor(*[c / 255.0 for c in L["color"]], 1.0)
    kind = L["kind"]
    if kind == "directional":
        a = actors.spawn_actor_from_class(unreal.DirectionalLight, loc, rot_from_dir(L["direction"]))
        comp = a.get_component_by_class(unreal.DirectionalLightComponent)
        comp.set_intensity(L["intensity"] * 3.0)
        mult = 3.0
        if LIGHTING:  # sun disc size. Penumbra ~ caster-to-surface distance x angle: calib s15's 20 cm window bars sit
            # ~620 cm from the wall along the sun, and the preview's edges are ~6 cm, so softness 0.22 -> 0.56 deg.
            # Much more and the bar's dark core vanishes (1.8 deg would blur it away). "sunAngle" overrides.
            try_set(comp, "light_source_angle", float(LIGHTING.get("sunAngle", min(3.0, 0.3 + 1.2 * SOFT))))
    elif kind == "spot":
        a = actors.spawn_actor_from_class(unreal.SpotLight, loc, rot_from_dir(L["direction"]))
        comp = a.get_component_by_class(unreal.SpotLightComponent)
        comp.set_intensity(L["intensity"] * 80.0)
        comp.set_outer_cone_angle(L.get("angle", 30))
        mult = 80.0
    elif kind == "point":
        a = actors.spawn_actor_from_class(unreal.PointLight, loc, unreal.Rotator())
        comp = a.get_component_by_class(unreal.PointLightComponent)
        comp.set_intensity(L["intensity"] * 80.0)
        mult = 80.0
    else:  # ambient / hemisphere
        a = actors.spawn_actor_from_class(unreal.SkyLight, unreal.Vector(0, 0, 500), unreal.Rotator())
        comp = a.get_component_by_class(unreal.SkyLightComponent)
        setup_sky(comp, GROUND if kind == "hemisphere" else None)
        mult = SKY_PER_FILL
    off = 0.0
    if kind in ("spot", "point") and LIGHTING:
        try_set(comp, "source_radius", 30.0 * SOFT)  # cm: softness 0.22 -> a 6.6 cm bulb
    if kind not in ("directional", "spot", "point"):
        off, env_left = env_left, 0.0
        comp.set_intensity((L["intensity"] + off) * mult)
    comp.set_light_color(color)
    a.set_actor_label("MF_" + L["id"])
    LIGHT_COMPS.append((kind, comp))
    if L.get("frames"):  # animated light: keyed in the Level Sequence below; it has to be movable to change at runtime
        try:
            comp.set_mobility(unreal.ComponentMobility.MOVABLE)
        except Exception as e:
            MF_PRE_ISSUES.append("light %s mobility: %s" % (L["id"], e))
        LIGHT_ANIM.append((L, a, comp, mult, off))

if env_left > 0:  # no hemisphere/ambient layer: the environment fill still needs a sky light
    a = actors.spawn_actor_from_class(unreal.SkyLight, unreal.Vector(0, 0, 500), unreal.Rotator())
    comp = a.get_component_by_class(unreal.SkyLightComponent)
    setup_sky(comp, GROUND)
    comp.set_intensity(env_left * SKY_PER_FILL)
    a.set_actor_label("MF_EnvFill")
    LIGHT_COMPS.append(("ambient", comp))

# Global illumination: Lumen GI + Lumen reflections, forced here and in the render cvars below, so a project that
# defaults to screen-space or no GI still bounces the sunlit cream wall and floor back into the shadows (the preview's
# environment light plays that role). Indirect lighting stays at the physical 1.0.
MF_GI = actors.spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(), unreal.Rotator())
MF_GI.set_editor_property("unbound", True)
MF_GI.set_actor_label("MF_Lighting")
_gi = MF_GI.settings
for _k, _v in (("override_dynamic_global_illumination_method", True),
               ("dynamic_global_illumination_method", unreal.DynamicGlobalIlluminationMethod.LUMEN),
               ("override_reflection_method", True), ("reflection_method", unreal.ReflectionMethod.LUMEN),
               ("override_indirect_lighting_intensity", True), ("indirect_lighting_intensity", 1.0),
               ("override_lumen_final_gather_quality", True), ("lumen_final_gather_quality", 2.0)):
    try_set(_gi, _k, _v)
MF_GI.set_editor_property("settings", _gi)

if "exposureBias" in SHOT:  # optional: fully manual exposure (advanced; EV in Unreal's manual units)
    pp = actors.spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(), unreal.Rotator())
    pp.set_editor_property("unbound", True)
    s = pp.settings
    s.set_editor_property("override_auto_exposure_method", True)
    s.set_editor_property("auto_exposure_method", unreal.AutoExposureMethod.AEM_MANUAL)
    s.set_editor_property("override_auto_exposure_bias", True)
    s.set_editor_property("auto_exposure_bias", float(SHOT["exposureBias"]))
    pp.set_editor_property("settings", s)
elif "exposureComp" in SHOT:
    # Auto exposure stays on but is brightened by exposureComp stops and adapts instantly, so it neither drifts across
    # the shot nor pulls a bright fog background down to grey (calibration 2026-11-26: plate fog came out ~1.5 EV dark).
    pp = actors.spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(), unreal.Rotator())
    pp.set_editor_property("unbound", True)
    pp.set_actor_label("MF_Exposure")
    s = pp.settings
    for k, v in (("override_auto_exposure_bias", True), ("auto_exposure_bias", float(SHOT["exposureComp"])),
                 ("override_auto_exposure_speed_up", True), ("auto_exposure_speed_up", 100.0),
                 ("override_auto_exposure_speed_down", True), ("auto_exposure_speed_down", 100.0)):
        try:
            s.set_editor_property(k, v)
        except Exception:
            MF_PRE_ISSUES.append("missing post setting " + k)
    pp.set_editor_property("settings", s)

# Floor: Motion Foundry's floor (y = 0) as a large matte plane at Z = 0, so objects get contact shadows and, in plate
# output, the ground melts into the fog like a photo cyclorama. Alpha output skips it (no shadow catcher in raster).
FLOOR = SHOT.get("floor")
if FLOOR and (SHOT.get("atmosphere") or {}).get("output", "alpha") == "plate":
    try:
        lin = [((c / 255.0) / 12.92) if c / 255.0 <= 0.04045 else (((c / 255.0) + 0.055) / 1.055) ** 2.4 for c in FLOOR["color"]]
        fmat = asset_tools.create_asset("M_MF_Floor", DEST, unreal.Material, unreal.MaterialFactoryNew())
        mel = unreal.MaterialEditingLibrary
        col = mel.create_material_expression(fmat, unreal.MaterialExpressionConstant3Vector, -400, 0)
        col.set_editor_property("constant", unreal.LinearColor(lin[0], lin[1], lin[2], 1.0))
        mel.connect_material_property(col, "", unreal.MaterialProperty.MP_BASE_COLOR)
        rough = mel.create_material_expression(fmat, unreal.MaterialExpressionConstant, -400, 200)
        rough.set_editor_property("r", float(FLOOR.get("roughness", 0.65)))
        mel.connect_material_property(rough, "", unreal.MaterialProperty.MP_ROUGHNESS)
        mel.recompile_material(fmat)
        plane = unreal.load_asset("/Engine/BasicShapes/Plane")
        fa = actors.spawn_actor_from_object(plane, unreal.Vector(0, 0, 0), unreal.Rotator())
        fa.set_actor_label("MF_Floor")
        fa.set_actor_scale3d(unreal.Vector(400.0, 400.0, 1.0))  # the plane is 100 cm: 400 m square
        fa.static_mesh_component.set_material(0, fmat)
        step("Floor: color %s" % (FLOOR["color"],))
    except Exception as e:  # never lose the render over the floor
        MF_PRE_ISSUES.append("floor failed: %s" % e)

# ---------------------------------------------------------------- 2b. atmosphere
ATMO = SHOT.get("atmosphere") or {}
OUTPUT = ATMO.get("output", "alpha")


MF_ISSUES = MF_PRE_ISSUES  # settings this engine version rejected or clamped; written to render/_done.txt


def setp(obj, names, value):
    """Set the first property name this engine version knows. A miss or a clamped number is recorded in MF_ISSUES
    (and so in _done.txt) instead of failing the render, so a missing feature is visible after a headless run."""
    names = names if isinstance(names, (list, tuple)) else [names]
    for n in names:
        try:
            obj.set_editor_property(n, value)
        except Exception:
            continue
        if isinstance(value, float):
            try:
                got = float(obj.get_editor_property(n))
                if abs(got - value) > 1e-3 * max(1.0, abs(value)):
                    MF_ISSUES.append("clamped %s: asked %.4f, got %.4f" % (n, value, got))
            except Exception:
                pass
        return True
    MF_ISSUES.append("missing %s on %s" % ("/".join(names), obj.get_class().get_name()))
    unreal.log_warning("MF: " + MF_ISSUES[-1])
    return False


FOG = ATMO.get("fog")
if FOG:
    fog_actor = actors.spawn_actor_from_class(unreal.ExponentialHeightFog, unreal.Vector(0, 0, 0), unreal.Rotator())
    fog_actor.set_actor_label("MF_Fog")
    fc = fog_actor.get_component_by_class(unreal.ExponentialHeightFogComponent)
    r, g, b = FOG["color"]
    setp(fc, "fog_density", float(FOG["density"]))
    setp(fc, "fog_height_falloff", float(FOG["heightFalloff"]))
    setp(fc, "start_distance", float(FOG["startCm"]))
    setp(fc, "fog_max_opacity", 1.0)
    setp(fc, ["fog_inscattering_luminance", "fog_inscattering_color"], unreal.LinearColor(r, g, b, 1.0))
    if FOG.get("cutoffCm"):  # alpha output: no fog on empty background, so those pixels stay transparent
        setp(fc, "fog_cutoff_distance", float(FOG["cutoffCm"]))
    if FOG.get("volumetric"):
        setp(fc, ["volumetric_fog", "enable_volumetric_fog", "b_enable_volumetric_fog"], True)
        if FOG.get("cutoffCm"):
            setp(fc, "volumetric_fog_distance", float(FOG["cutoffCm"]))
        setp(fc, "volumetric_fog_albedo", unreal.Color(r=int(r * 255), g=int(g * 255), b=int(b * 255), a=255))  # named: FColor stores BGRA
        setp(fc, "volumetric_fog_scattering_distribution", 0.35)  # forward scattering: beams read toward the camera
        setp(fc, "volumetric_fog_extinction_scale", 1.0)
        glow = float(FOG.get("glow", 0.5))
        for _kind, comp in LIGHT_COMPS:
            setp(comp, "volumetric_scattering_intensity", 0.5 + glow * 4.0)
    step("Fog: density %.3f, falloff %.3f, start %.0f cm, volumetric %s" % (FOG["density"], FOG["heightFalloff"], FOG["startCm"], bool(FOG.get("volumetric"))))

if ATMO.get("lightShafts"):
    for kind, comp in LIGHT_COMPS:
        if kind == "directional":
            setp(comp, "enable_light_shaft_bloom", True)
            setp(comp, "enable_light_shaft_occlusion", True)
            setp(comp, "bloom_scale", 0.4)
            setp(comp, "bloom_threshold", 0.1)
            setp(comp, "occlusion_mask_darkness", 0.4)

if ATMO.get("sky") and OUTPUT == "plate":
    actors.spawn_actor_from_class(unreal.SkyAtmosphere, unreal.Vector(0, 0, 0), unreal.Rotator()).set_actor_label("MF_Sky")
    for kind, comp in LIGHT_COMPS:
        if kind == "directional":
            setp(comp, ["atmosphere_sun_light", "b_atmosphere_sun_light"], True)
            break

# ---------------------------------------------------------------- 3. actors
fix = SHOT.get("meshFix", [0, 90, 0])
FIX = unreal.Rotator(pitch=fix[0], yaw=fix[1], roll=fix[2])


def to_rot(q):
    return unreal.Quat(q[0], q[1], q[2], q[3]).rotator()


def unwind(prev, cur):
    """Keep rotation channels continuous (no 360-degree flips between frames)."""
    out = []
    for p, c in zip(prev, cur):
        while c - p > 180:
            c -= 360
        while c - p < -180:
            c += 360
        out.append(c)
    return out


spawned = {}  # layer id -> [actors]
for obj in SHOT["objects"]:
    for mesh in meshes.get(obj["id"], []):
        a = actors.spawn_actor_from_object(mesh, unreal.Vector(), unreal.Rotator())
        a.set_actor_label("MF_" + obj["id"])
        a.get_component_by_class(unreal.StaticMeshComponent).set_mobility(unreal.ComponentMobility.MOVABLE)
        spawned.setdefault(obj["id"], []).append(a)

cam = actors.spawn_actor_from_class(unreal.CineCameraActor, unreal.Vector(), unreal.Rotator())
cam.set_actor_label("MF_Camera")
cc = cam.get_cine_camera_component()
fb = cc.get_editor_property("filmback")
fb.set_editor_property("sensor_width", SHOT["camera"]["sensor"][0])
fb.set_editor_property("sensor_height", SHOT["camera"]["sensor"][1])
cc.set_editor_property("filmback", fb)
focus = cc.get_editor_property("focus_settings")
dof = SHOT["camera"].get("dof")
if dof:
    focus.set_editor_property("focus_method", unreal.CameraFocusMethod.MANUAL)
    focus.set_editor_property("manual_focus_distance", dof["focusCm"])
    cc.set_editor_property("current_aperture", dof["fstop"])
else:
    focus.set_editor_property("focus_method", unreal.CameraFocusMethod.DISABLE)
cc.set_editor_property("focus_settings", focus)
# Motion blur comes only from the preview's own setting: none (amount 0) unless the shot has temporal samples, where
# Movie Render Queue takes its shutter from this amount (preview shutter 0.9 -> 0.9). Unreal's default 0.5 smeared
# fast camera moves (shot starts, whips) that are sharp in the preview, and the v4 attempt to set a shutter angle on
# MoviePipelineCameraSetting does not exist in UE 5.9.
try:
    _pp = cc.get_editor_property("post_process_settings")
    _pp.set_editor_property("override_motion_blur_amount", True)
    _pp.set_editor_property("motion_blur_amount", float(SHOT.get("shutter", 0.5)) if int(SHOT.get("temporalSamples", 1)) > 1 else 0.0)
    cc.set_editor_property("post_process_settings", _pp)
except Exception as e:
    MF_PRE_ISSUES.append("camera motion blur setting failed: %s" % e)

# ---------------------------------------------------------------- 4. level sequence
seq = asset_tools.create_asset("MF_Shot", DEST, unreal.LevelSequence, unreal.LevelSequenceFactoryNew())
seq.set_display_rate(unreal.FrameRate(FPS, 1))
# Tick resolution must be finer than the frame rate. With it equal to the frame rate (as before 2026-11-27), Movie
# Render Queue's motion-blur sub-samples snapped to whole frames, so motion-blurred shots (s17: 10 samples) showed
# each typing state and pose about a frame late. All keys below are placed in display-rate frames, so they land on
# the same frames at any tick resolution.
TICKS = 24000 if 24000 % FPS == 0 else FPS * 1000
try:
    seq.set_tick_resolution(unreal.FrameRate(TICKS, 1))
except Exception:
    MF_ISSUES.append("could not set tick resolution %d" % TICKS)
seq.set_playback_start(0)
seq.set_playback_end(N)
DISPLAY = unreal.MovieSceneTimeUnit.DISPLAY_RATE
LINEAR = unreal.MovieSceneKeyInterpolation.LINEAR
CONSTANT = unreal.MovieSceneKeyInterpolation.CONSTANT
HIDDEN_SCALE = 1e-4  # "off" objects stay in the scene at this scale (sub-pixel), see key_transforms


def key_transforms(binding, frames, rot_fix=None, cuts=None):
    """Per-frame transform keys. Objects that switch on/off (column 10) are shown and hidden through their scale,
    not a Visibility track: an actor that a Visibility track un-hides is only drawn from the NEXT frame (its render
    proxy is created at the end of the frame), so every typing state rendered blank on its first frame (s05 v3/v4:
    frames 9-11, 13-20, 22-25, 27, 29-30, 32, 34; s17 hid it inside its motion-blur samples). Hidden objects instead
    stay registered at HIDDEN_SCALE and their scale steps (constant keys) at the exact cut time, so the state at Unreal
    frame N is the preview's state at frame N, and motion-blur sub-samples switch where the preview's do."""
    track = binding.add_track(unreal.MovieScene3DTransformTrack)
    sec = track.add_section()
    sec.set_range(0, N)
    ch = sec.get_all_channels()
    vis = [fr[10] > 0.001 for fr in frames]
    switching = not all(vis)
    cut_at = {}  # frame f -> exact switch time in (f-1, f]
    for at, _v in (cuts or []):
        cut_at[int(math.ceil(at - 1e-9))] = float(at)
    prev = None
    for f, fr in enumerate(frames):
        r = to_rot(fr[3:7])
        if rot_fix is not None:
            r = unreal.MathLibrary.compose_rotators(rot_fix, r)
        rpy = [r.roll, r.pitch, r.yaw]
        if prev is not None:
            rpy = unwind(prev, rpy)
        prev = rpy
        k = 1.0 if vis[f] else HIDDEN_SCALE
        vals = [fr[0], fr[1], fr[2], rpy[0], rpy[1], rpy[2], fr[7] * k, fr[8] * k, fr[9] * k]
        # A scale key right before a switch holds its value (constant) so the size steps instead of growing.
        step_next = switching and f + 1 < len(frames) and vis[f + 1] != vis[f]
        for i, v in enumerate(vals):
            interp = CONSTANT if (step_next and i >= 6) else LINEAR
            ch[i].add_key(unreal.FrameNumber(f), float(v), 0.0, DISPLAY, interp)
        if switching and f > 0 and vis[f] != vis[f - 1]:
            at = cut_at.get(f, float(f))
            if at < f:  # the switch happens between frames: step the scale at that exact sub-frame time
                whole = int(math.floor(at))
                for i in (6, 7, 8):
                    ch[i].add_key(unreal.FrameNumber(whole), float(vals[i]), float(at - whole), DISPLAY, LINEAR)


def key_floats(binding, label, path, values):
    """Float property track on a binding, one linear key per frame."""
    track = binding.add_track(unreal.MovieSceneFloatTrack)
    track.set_property_name_and_path(label, path)
    sec = track.add_section()
    sec.set_range(0, N)
    ch = sec.get_all_channels()[0]
    for f, v in enumerate(values):
        ch.add_key(unreal.FrameNumber(f), float(v), 0.0, DISPLAY, LINEAR)


FADES = []  # layers with fractional opacity; Unreal renders them as hard cuts (opaque imported materials)


def key_visibility(binding, frames, label="", cuts=None):
    """Not used for mesh objects any more (they switch by scale, see key_transforms); kept for reference.
    Hard visibility per frame from column 10 (0 = outside the layer's in/out window or opacity 0). Stacked texture
    states (terminal typing), pops and swaps are hard cuts in Motion Foundry too, so a Visibility track reproduces
    them exactly. The track's bool channel stores VISIBLE (Sequencer shows the keys as Visible/Hidden and inverts it
    onto bHiddenInGame): keying the hidden flag, as this script did before 2026-11-27, showed every state everywhere
    except in its own window, stacking all of them. Fractional opacity is treated as visible and reported."""
    vis = [fr[10] > 0.001 for fr in frames]
    if any(0.001 < fr[10] < 0.999 for fr in frames) and label not in FADES:
        FADES.append(label)
    if all(vis):
        return
    track = binding.add_track(unreal.MovieSceneVisibilityTrack)
    track.set_property_name_and_path("bHiddenInGame", "bHiddenInGame")
    sec = track.add_section()
    sec.set_range(0, N)
    ch = sec.get_all_channels()[0]
    if cuts:  # exact in/out times (fractional frames) so motion-blur sub-samples switch where the preview's do
        ch.add_key(unreal.FrameNumber(0), vis[0], 0.0, DISPLAY)
        for at, v in cuts:
            whole = int(math.floor(at))
            ch.add_key(unreal.FrameNumber(whole), bool(v), float(at - whole), DISPLAY)
        return
    last = None
    for f, v in enumerate(vis):
        if v != last:
            ch.add_key(unreal.FrameNumber(f), v, 0.0, DISPLAY)
            last = v


for obj in SHOT["objects"]:
    for a in spawned.get(obj["id"], []):
        b = seq.add_possessable(a)
        key_transforms(b, obj["frames"], FIX, obj.get("cuts"))
        if any(0.001 < fr[10] < 0.999 for fr in obj["frames"]) and obj["id"] not in FADES:
            FADES.append(obj["id"])
if FADES:
    MF_ISSUES.append("opacity fades rendered as hard cuts (visible while opacity > 0): " + ", ".join(FADES))

cam_binding = seq.add_possessable(cam)
key_transforms(cam_binding, SHOT["camera"]["frames"])
comp_binding = seq.add_possessable(cc)
fl = comp_binding.add_track(unreal.MovieSceneFloatTrack)
fl.set_property_name_and_path("Current Focal Length", "CurrentFocalLength")
fsec = fl.add_section()
fsec.set_range(0, N)
fch = fsec.get_all_channels()[0]
for f, fr in enumerate(SHOT["camera"]["frames"]):
    fch.add_key(unreal.FrameNumber(f), float(fr[10]), 0.0, DISPLAY, LINEAR)

# Rack focus / iris pulls: camera.dof.frames = [[focusCm, fstop], ...] per frame (only present when they change).
DOF_FRAMES = (dof or {}).get("frames")
if DOF_FRAMES:
    for label, path, col in (("Manual Focus Distance (Focus Settings)", "FocusSettings.ManualFocusDistance", 0),
                             ("Current Aperture", "CurrentAperture", 1)):
        if all(fr[col] == DOF_FRAMES[0][col] for fr in DOF_FRAMES):
            continue  # constant: the static value set on the camera above already covers it
        try:
            key_floats(comp_binding, label, path, [fr[col] for fr in DOF_FRAMES])
        except Exception as e:
            MF_ISSUES.append("dof track %s failed: %s" % (path, e))
    step("Keyed rack focus: %.1f -> %.1f cm" % (DOF_FRAMES[0][0], DOF_FRAMES[-1][0]))

# Animated lights: light.frames = [[x, y, z, dx, dy, dz, intensity, r, g, b], ...] per frame, Unreal space. Same
# conversions as the static spawn above (rot_from_dir, intensity multiplier, color c/255), keyed linearly per frame.
for L, a, comp, mult, off in LIGHT_ANIM:
    LF = L["frames"]
    # Only channels that change get a track; constant ones stay on the calibrated static values set at spawn.
    moves, dims, tints = ([any(fr[i] != LF[0][i] for fr in LF for i in idx) for idx in ((0, 1, 2, 3, 4, 5), (6,), (7, 8, 9))])
    try:
        b = seq.add_possessable(a)
        if moves and L["kind"] in ("directional", "spot", "point"):
            track = b.add_track(unreal.MovieScene3DTransformTrack)
            sec = track.add_section()
            sec.set_range(0, N)
            ch = sec.get_all_channels()
            prev = None
            for f, fr in enumerate(LF):
                r = rot_from_dir(fr[3:6]) if L["kind"] != "point" else unreal.Rotator()
                rpy = [r.roll, r.pitch, r.yaw]
                if prev is not None:
                    rpy = unwind(prev, rpy)
                prev = rpy
                for i, v in enumerate([fr[0], fr[1], fr[2], rpy[0], rpy[1], rpy[2], 1.0, 1.0, 1.0]):
                    ch[i].add_key(unreal.FrameNumber(f), float(v), 0.0, DISPLAY, LINEAR)
        cb = seq.add_possessable(comp) if (dims or tints) else None
        if dims:
            key_floats(cb, "Intensity", "Intensity", [(fr[6] + off) * mult for fr in LF])
        if tints:
            ct = cb.add_track(unreal.MovieSceneColorTrack)
            ct.set_property_name_and_path("Light Color", "LightColor")
            csec = ct.add_section()
            csec.set_range(0, N)
            cch = csec.get_all_channels()  # R, G, B, A
            for f, fr in enumerate(LF):
                for i, v in enumerate([fr[7] / 255.0, fr[8] / 255.0, fr[9] / 255.0, 1.0]):
                    cch[i].add_key(unreal.FrameNumber(f), float(v), 0.0, DISPLAY, LINEAR)
        step("Keyed animated light %s over %d frames" % (L["id"], len(LF)))
    except Exception as e:  # never lose the render over a light track; the static light is still in place
        MF_ISSUES.append("light %s animation failed: %s" % (L["id"], e))

try:
    cut_track = seq.add_track(unreal.MovieSceneCameraCutTrack)
except Exception:
    cut_track = seq.add_master_track(unreal.MovieSceneCameraCutTrack)
cut = cut_track.add_section()
cut.set_range(0, N)
# The binding-id API moved between engine versions; try each known spelling.
bid = None
attempts = [
    ("seq.get_binding_id", lambda: seq.get_binding_id(cam_binding)),
    ("MovieSceneSequenceExtensions.get_binding_id", lambda: unreal.MovieSceneSequenceExtensions.get_binding_id(seq, cam_binding)),
    ("seq.get_portable_binding_id", lambda: seq.get_portable_binding_id(seq, cam_binding)),
    ("binding.get_binding_id", lambda: cam_binding.get_binding_id()),
    ("seq.make_binding_id", lambda: seq.make_binding_id(cam_binding, unreal.MovieSceneObjectBindingSpace.LOCAL)),
]
for label, fn in attempts:
    try:
        bid = fn()
        step("Camera binding id via " + label)
        break
    except Exception:
        continue
if bid is None:  # build it from the binding's guid
    bid = unreal.MovieSceneObjectBindingID()
    bid.set_editor_property("guid", cam_binding.get_id())
    step("Camera binding id built from guid")
cut.set_camera_binding_id(bid)

unreal.EditorAssetLibrary.save_asset(seq.get_path_name())
les.save_current_level()
step("Level and sequence saved under " + DEST)

# ---------------------------------------------------------------- 5. render with Movie Render Queue
os.makedirs(OUT_DIR, exist_ok=True)
mrq = unreal.get_editor_subsystem(unreal.MoviePipelineQueueSubsystem)
queue = mrq.get_queue()
for j in list(queue.get_jobs()):
    queue.delete_job(j)
job = queue.allocate_new_job(unreal.MoviePipelineExecutorJob)
job.set_editor_property("sequence", unreal.SoftObjectPath(seq.get_path_name()))
job.set_editor_property("map", unreal.SoftObjectPath(unreal.EditorLevelLibrary.get_editor_world().get_path_name()))
job.set_editor_property("job_name", "MotionFoundry_" + SAFE)
cfg = job.get_configuration()
out = cfg.find_or_add_setting_by_class(unreal.MoviePipelineOutputSetting)
out.set_editor_property("output_directory", unreal.DirectoryPath(OUT_DIR))
out.set_editor_property("file_name_format", "mf.{frame_number}")
out.set_editor_property("zero_pad_frame_numbers", 4)
out.set_editor_property("output_resolution", unreal.IntPoint(int(SHOT["width"]), int(SHOT["height"])))
out.set_editor_property("use_custom_frame_rate", True)
out.set_editor_property("output_frame_rate", unreal.FrameRate(FPS, 1))
out.set_editor_property("override_existing_output", True)
cfg.find_or_add_setting_by_class(unreal.MoviePipelineDeferredPassBase)
png = cfg.find_or_add_setting_by_class(unreal.MoviePipelineImageSequenceOutput_PNG)
try:
    png.set_editor_property("write_alpha", OUTPUT == "alpha")
except Exception:
    pass
aa = cfg.find_or_add_setting_by_class(unreal.MoviePipelineAntiAliasingSetting)
aa.set_editor_property("spatial_sample_count", 1)
aa.set_editor_property("temporal_sample_count", int(SHOT.get("temporalSamples", 8)))
# Warm-up before frame 0 so Lumen, auto exposure, virtual shadow maps and (if anything still streams) textures settle;
# volumetric fog accumulates over frames and needs longer.
_warm = 32 if (FOG and FOG.get("volumetric")) else 16
setp(aa, "engine_warm_up_count", _warm)
setp(aa, "render_warm_up_count", _warm)
setp(aa, "use_camera_cut_for_warm_up", False)
# Motion blur: the preview averages its samples over a shutter centred on each frame (shutter = fraction of a frame);
# match that explicitly instead of relying on the project's camera defaults.
if int(SHOT.get("temporalSamples", 1)) > 1:
    try:
        camset = cfg.find_or_add_setting_by_class(unreal.MoviePipelineCameraSetting)
        setp(camset, "shutter_timing", unreal.MoviePipelineShutterTiming.FRAME_CENTER)
    except Exception as e:
        MF_ISSUES.append("camera shutter setting failed: %s" % e)
# Game overrides: MRQ's own switch for texture streaming (disabled = every mip of every texture loaded) plus a
# streaming flush each frame; cinematic scalability and LOD 0 come with it.
try:
    gov = cfg.find_or_add_setting_by_class(unreal.MoviePipelineGameOverrideSetting)
    setp(gov, "texture_streaming", unreal.MoviePipelineTextureStreamingMethod.DISABLED)
    setp(gov, "flush_streaming_managers", True)
except Exception as e:
    MF_ISSUES.append("game override setting failed: %s" % e)
cvars = cfg.find_or_add_setting_by_class(unreal.MoviePipelineConsoleVariableSetting)
try:
    cvars.add_or_update_console_variable("r.PostProcessing.PropagateAlpha", 1 if OUTPUT == "alpha" else 0)
    # Lumen GI/reflections and virtual shadow maps (whose ray-traced penumbra honours the sun's source angle),
    # regardless of the host project's defaults; the MF_Lighting post volume asks for the same.
    for _cv, _val in (("r.DynamicGlobalIlluminationMethod", 1), ("r.ReflectionMethod", 1),
                      ("r.Shadow.Virtual.Enable", 1), ("r.SkyLight.RealTimeReflectionCapture", 1),
                      # no texture streaming: the full mip chain of every texture is resident (blank-screen fix)
                      ("r.TextureStreaming", 0), ("r.Streaming.PoolSize", 8000),
                      ("r.Streaming.FullyLoadUsedTextures", 1)):
        cvars.add_or_update_console_variable(_cv, _val)
except Exception:
    pass

step("Rendering %d frames at %dx%d to %s" % (N, SHOT["width"], SHOT["height"], OUT_DIR))
done_marker = os.path.join(OUT_DIR, "_done.txt")
if os.path.exists(done_marker):
    os.remove(done_marker)


def _on_render_finished(executor_obj, success):
    with open(done_marker, "w") as fh:
        fh.write(("ok" if success else "failed") + "\nmode=" + OUTPUT + "\n" + "".join("issue=%s\n" % i for i in MF_ISSUES))
    step("Render finished, success=%s" % success)
    if os.environ.get("MF_QUIT_WHEN_DONE"):  # set by headless launches so the box frees up when done
        unreal.SystemLibrary.quit_editor()


MF_EXECUTOR = mrq.render_queue_with_executor(unreal.MoviePipelinePIEExecutor)
if MF_EXECUTOR:
    MF_EXECUTOR.on_executor_finished_delegate.add_callable(_on_render_finished)
