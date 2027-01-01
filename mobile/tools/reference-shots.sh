#!/usr/bin/env bash
# Pictures of the extension's widgets to compare the phone faces with.
# Output: mobile/build/reference/<type>/ (not committed).
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"
out="$root/mobile/build/reference"
export CHROMIUM_PATH="${CHROMIUM_PATH:-/opt/pw-browsers/chromium}"

bun install --frozen-lockfile

port="$(node -e 'const s=require("net").createServer().listen(0,()=>{console.log(s.address().port);s.close()})')"
url="http://localhost:$port"
log="$(mktemp)"
# Vite is started by its own file, so the pid below is the server and nothing else.
node node_modules/vite/bin/vite.js --port "$port" --strictPort >"$log" 2>&1 &
vite=$!
trap 'kill "$vite" 2>/dev/null || true; rm -f "$log"' EXIT

for _ in $(seq 60); do
  curl -fs -o /dev/null "$url" && break
  kill -0 "$vite" 2>/dev/null || { cat "$log" >&2; exit 1; }
  sleep 1
done

failed=()
for seed in scripts/widget-seeds/*.json; do
  type="$(basename "$seed" .json)"
  node scripts/widget-shots.mjs "$type" --state all --theme both --out "$out" --url "$url" || failed+=("$type")
done
if [ "${#failed[@]}" -gt 0 ]; then
  echo "reference-shots: no pictures for: ${failed[*]}" >&2
  exit 1
fi
