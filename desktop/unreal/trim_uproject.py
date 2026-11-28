#!/usr/bin/env python3
"""Turns off heavy engine plugins the Motion Foundry render never uses (MetaHuman, Virtual Production, ...) in the
render project, so a fresh GPU box does not mount their content and the editor's directory watcher does not walk it
on the slow network volume at startup. Safe by construction:

  * backs up the .uproject first (MFRender.uproject.bak-<UTC time>), writes nothing with --dry-run;
  * only disables plugins that really exist under Engine/Plugins (names read from their .uplugin files);
  * never disables a plugin that a plugin we keep depends on (the render needs Python, Movie Render Queue,
    Sequencer scripting, Editor scripting and Interchange/glTF import), or that any other enabled-by-default plugin
    still depends on; such candidates are skipped and listed;
  * leaves every other plugin setting as it was. Undo: copy the .bak file back.

On the box (as root, before launching the editor):
  python3 /project/mf/trim_uproject.py /project/ue/MFRender/MFRender.uproject /project/ue/UnrealEngine --dry-run
  python3 /project/mf/trim_uproject.py /project/ue/MFRender/MFRender.uproject /project/ue/UnrealEngine
"""
import datetime, fnmatch, json, os, re, shutil, sys

# Disabled when present and nothing we keep needs them. Patterns match .uplugin names.
CANDIDATES = ["MetaHuman*", "VirtualProduction*", "VirtualCamera*", "VCam*", "LiveLink*", "Takes", "TakeRecorder*",
              "nDisplay*", "DMX*", "ICVFX*", "MultiUserClient", "ConcertSyncClient", "Composure", "OpenXR*", "AndroidMedia",
              "AndroidPermission", "AndroidFileServer", "AndroidDeviceProfileSelector", "GooglePAD", "IOSDeviceProfileSelector",
              "LinuxDeviceProfileSelector", "MLAdapter", "NNE*", "LearningAgents*", "Water", "Landmass", "HairStrands",
              "Groom*", "RigLogic", "DNACalib", "MeshModelingToolsetExp*", "Fracture", "ChaosVehicles*", "Dataflow*"]
# Never disabled, whatever the patterns say.
KEEP = {"PythonScriptPlugin", "MovieRenderPipeline", "MoviePipelineMaskRenderPass", "MovieRenderPipelineRenderPasses",
        "SequencerScripting", "EditorScriptingUtilities", "LevelSequenceEditor", "Interchange", "InterchangeEditor",
        "InterchangeAssets", "GLTFImporter", "GLTFExporter", "TemplateSequence", "ActorSequence", "ControlRig"}


def read_json(p):
    txt = open(p, encoding="utf-8-sig").read()
    txt = re.sub(r",(\s*[}\]])", r"\1", txt)  # Unreal tolerates trailing commas; json does not
    return json.loads(txt)


def scan(engine):
    plugins = {}
    for root, dirs, files in os.walk(os.path.join(engine, "Engine", "Plugins")):
        dirs[:] = [d for d in dirs if d not in ("Content", "Source", "Intermediate", "Binaries", "Resources", "Config",
                                                "Shaders", "Docs", "Extras", "ThirdParty", "Tests")]
        for f in files:
            if f.endswith(".uplugin"):
                try:
                    d = read_json(os.path.join(root, f))
                except Exception:
                    continue
                plugins[f[:-8]] = {"default": bool(d.get("EnabledByDefault", False)),
                                   "deps": [p["Name"] for p in d.get("Plugins", []) if p.get("Enabled", True)]}
    return plugins


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    up, engine, dry = sys.argv[1], sys.argv[2], "--dry-run" in sys.argv
    proj = read_json(up)
    plugins = scan(engine)
    explicit = {p["Name"]: bool(p.get("Enabled")) for p in proj.get("Plugins", [])}
    enabled = {n for n, p in plugins.items() if explicit.get(n, p["default"])}
    want_off = {n for n in enabled if n not in KEEP and any(fnmatch.fnmatch(n, pat) for pat in CANDIDATES)}
    # Drop candidates that something staying enabled depends on (repeat until stable).
    while True:
        staying = enabled - want_off
        needed = {d for n in staying for d in plugins.get(n, {}).get("deps", [])}
        blocked = want_off & needed
        if not blocked:
            break
        want_off -= blocked
        print("kept (needed by an enabled plugin):", ", ".join(sorted(blocked)))
    missing = sorted(k for k in KEEP if k in plugins and k not in enabled)
    if missing:
        print("note: render plugins not enabled in this project:", ", ".join(missing))
    print("plugins found: %d, enabled: %d, disabling: %d" % (len(plugins), len(enabled), len(want_off)))
    for n in sorted(want_off):
        print("  off:", n)
    if dry or not want_off:
        return
    bak = up + ".bak-" + datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    shutil.copy2(up, bak)
    entries = [p for p in proj.get("Plugins", []) if p["Name"] not in want_off]
    entries += [{"Name": n, "Enabled": False} for n in sorted(want_off)]
    proj["Plugins"] = entries
    tmp = up + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(proj, f, indent="\t")
    os.replace(tmp, up)
    print("backup:", bak)
    print("wrote:", up)


if __name__ == "__main__":
    main()
