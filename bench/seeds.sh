#!/bin/sh
# Runs the random tests with many seeds, spread over the cores, because `blood test --seeds` uses only one:
#   bench/seeds.sh [SEEDS] [JOBS]
set -eu
cd "$(dirname "$0")/.."
seeds=${1:-400}
jobs=${2:-$(getconf _NPROCESSORS_ONLN)}
# Each run of `blood test` takes up to 1 GB.
if [ $# -lt 2 ] && [ -r /proc/meminfo ]; then
  room=$(awk '/^MemAvailable/ { print int($2 / 1048576) }' /proc/meminfo)
  [ "$jobs" -le "$room" ] || jobs=$room
fi
[ "$jobs" -ge 1 ] || jobs=1
[ "$jobs" -le "$seeds" ] || jobs=$seeds

cache=${XDG_CACHE_HOME:-$HOME/.cache}
mkdir -p "$cache"
out=$(mktemp -d "$cache/seeds.XXXXXX")
trap 'rm -rf "$out"' EXIT
trap 'kill $(jobs -p) 2>/dev/null; exit 130' INT TERM
first=0
share=0
while [ "$share" -lt "$jobs" ]; do
  # The first shares take the seeds that don't divide evenly.
  count=$((seeds / jobs + (share < seeds % jobs)))
  # Runs that share a store wait for each other, so each has its own.
  (blood --db "$out/$share.db" test src/random_tests.blood --seeds "$first:$count" > "$out/$share.txt" 2>&1 || echo "seeds $first:$count" >> "$out/failed") &
  first=$((first + count))
  share=$((share + 1))
done
wait

if [ -e "$out/failed" ]; then
  grep -hvE '^  pass|^skipped|\(depth' "$out"/*.txt
  echo "FAILED: $(sort "$out/failed" | tr '\n' ' ')"
  exit 1
fi
echo "ok: $seeds seeds in $jobs runs"
