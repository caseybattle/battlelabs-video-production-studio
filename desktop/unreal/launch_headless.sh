#!/bin/bash
# Motion Foundry: headless Unreal render launcher for the Higgsfield GPU box (verified 2026-11-26 on UE 5.9).
#   launch_headless.sh <run.py>
# run.py sets MF_SHOT_DIR and execs mf_unreal_render.py; the script quits the editor when its render finishes.
#
# Fresh-box setup (the container is new on every rental; only /project persists):
#   id ue4 || useradd -u 10002 -m -s /bin/bash ue4     # engine files are owned by uid 10002
#   mkdir -p /tmp/ue4-run && chown ue4 /tmp/ue4-run && chmod 700 /tmp/ue4-run
# Flags: -DDC-ForceMemoryCache and Zen AutoLaunch=false avoid the local Zen cache server, which never becomes
# healthy in these containers (no IPv6 loopback) and otherwise hangs startup indefinitely.
# bMonitorContentDirectories=False turns off the editor's auto-reimport watcher, which otherwise registers a
# recursive inotify watch over every mounted content folder (engine plugins included) on the slow network volume
# before anything renders. Nothing here edits source art while rendering, so auto-reimport is not needed.
# Also run trim_uproject.py once per project (it persists in /project) to stop mounting MetaHuman/VP plugins.
UE=${UE_ROOT:-/project/ue/UnrealEngine}
PROJECT=${MF_UPROJECT:-/project/ue/MFRender/MFRender.uproject}
cd "$UE"
exec runuser -u ue4 -- env -u DISPLAY HOME=/home/ue4 XDG_RUNTIME_DIR=/tmp/ue4-run MF_QUIT_WHEN_DONE=1 \
  ./Engine/Binaries/Linux/UnrealEditor "$PROJECT" -RenderOffscreen -unattended -nosplash -NoSound -stdout \
  -FullStdOutLogOutput -DDC-ForceMemoryCache "-ini:Engine:[Zen]:AutoLaunch=false"   "-ini:EditorPerProjectUserSettings:[/Script/UnrealEd.EditorLoadingSavingSettings]:bMonitorContentDirectories=False" ${1:+"-ExecCmds=py $1"}
