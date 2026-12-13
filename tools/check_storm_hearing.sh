#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
count=0
for script in tools/check_*.mjs; do
  set --
  case "$script" in
    */check_story.mjs) set -- game ;;
    */check_narration.mjs) set -- --all ;;
    */check_map.mjs) set -- game/assets/town.glb ;;
  esac
  node "$script" "$@"
  echo "OK $script"
  count=$((count+1))
done
sh tools/check_cinema.sh
echo "Passed $count scripts and check_cinema.sh"
