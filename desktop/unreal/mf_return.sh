#!/usr/bin/env bash
# Motion Foundry: Unreal return path (runs on the render box, e.g. the Higgsfield GPU rental).
#
# Packs a finished Movie Render Queue output folder (mf.0000.png ...) into one uncompressed tar (PNGs are already
# compressed) and PUTs it to an upload URL. The agent gets that URL from Higgsfield's media_upload (a "general
# file" upload of <name>.tar), then confirms it; the PC side (fetch_render.mjs) downloads and unpacks it.
#
#   mf_return.sh <render-dir> <name> [upload-url]
#
# Checks before packing: _done.txt exists (render finished), frames start at 0000 with no gaps, every PNG is
# non-empty. Without an upload URL it only packs and prints the tar path and size, so the size can be checked
# against the upload limit first. Big shots: set MF_SPLIT_MB (e.g. 900) to write numbered parts instead.
set -euo pipefail
DIR="${1:?render dir}"; NAME="${2:?shot name}"; URL="${3:-}"
DIR="$(cd "$DIR" && pwd)"; OUT="$(dirname "$DIR")/return"; mkdir -p "$OUT"
[ -f "$DIR/_done.txt" ] || { echo "ERROR: $DIR/_done.txt missing: render not finished"; exit 2; }
[ "$(head -n1 "$DIR/_done.txt")" = ok ] || { echo "ERROR: render reported failure: $(head -n1 "$DIR/_done.txt")"; exit 2; }
grep '^issue=' "$DIR/_done.txt" || true   # settings Unreal rejected or clamped; review before using the shot
mapfile -t FR < <(cd "$DIR" && ls | grep -E '^mf\.[0-9]+\.png$' | sort)
N=${#FR[@]}; [ "$N" -gt 0 ] || { echo "ERROR: no mf.NNNN.png frames in $DIR"; exit 2; }
for i in "${!FR[@]}"; do
  want=$(printf 'mf.%04d.png' "$i")
  [ "${FR[$i]}" = "$want" ] || { echo "ERROR: expected $want, found ${FR[$i]} (gap in frames)"; exit 2; }
  [ -s "$DIR/${FR[$i]}" ] || { echo "ERROR: ${FR[$i]} is empty"; exit 2; }
done
TAR="$OUT/$NAME.tar"
( cd "$DIR" && tar -cf "$TAR" "${FR[@]}" _done.txt )
BYTES=$(stat -c %s "$TAR"); SHA=$(sha256sum "$TAR" | cut -d' ' -f1)
echo "{\"tar\":\"$TAR\",\"frames\":$N,\"bytes\":$BYTES,\"sha256\":\"$SHA\"}"
if [ -n "${MF_SPLIT_MB:-}" ]; then
  split -b "${MF_SPLIT_MB}M" -d -a 2 "$TAR" "$TAR.part"; ls -1 "$TAR".part*
fi
if [ -n "$URL" ]; then
  # Higgsfield's presigned URL signs Content-Type; S3 rejects the PUT without the same header.
  code=$(curl -sS -o /dev/null -w '%{http_code}' -X PUT -H 'Content-Type: application/octet-stream' -T "$TAR" "$URL")
  echo "upload http $code"; [ "$code" = 200 ] || exit 1
fi
