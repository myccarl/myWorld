#!/bin/sh
# Run from any directory. Pass extra check names as arguments.
set -u
cd "$(dirname "$0")/.." || exit 1
failed=0
run_check() {
  printf '\n-- %s --\n' "$*"
  if node "$@"; then printf 'PASS %s\n' "$1"; else printf 'FAIL %s\n' "$1"; failed=1; fi
}
run_check tools/check_story.mjs game
run_check tools/check_narration.mjs --all
for check in greylock_story roam_save audio_lifecycle touch_input resolution_budget "$@"; do
  run_check "tools/check_$check.mjs"
done
exit "$failed"
