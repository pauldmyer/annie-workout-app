#!/usr/bin/env bash
# Merge a pull request only when every check on its newest commit has passed (the ship-a-change skill, step 9).
#
#   bash tools/merge-when-green.sh <pull request number>
#
# Waits (up to 25 minutes) while checks run. Merges only if `check` and every `e2e` job say success and
# nothing failed, and only the commit that was checked (if anyone pushes meanwhile, GitHub refuses the merge).
# Doesn't depend on GitHub's "checks must pass" rule or auto-merge, which a private repository on GitHub's
# free plan doesn't have. A normal merge, never a force-push; Vercel deploys it.
set -euo pipefail

# The checks' state, one "name=conclusion-or-status" per line (names can have spaces: "e2e 1/4"):
# prints merge, wait, or fail:<which failed>.
verdict() {
  local runs="$1" failed
  failed=$(grep -v '^$' <<<"$runs" | grep -Ev '=(success|neutral|skipped|queued|in_progress|pending|waiting|requested)$' || true)
  if [ -n "$failed" ]; then echo "fail:$(paste -sd ',' - <<<"$failed")"; return; fi
  if grep -Eq '=(queued|in_progress|pending|waiting|requested)$' <<<"$runs"; then echo wait; return; fi
  if grep -qx 'check=success' <<<"$runs" && grep -qx 'e2e=success' <<<"$runs"; then echo merge; else echo wait; fi
}
if [ "${1:-}" = "--verdict" ]; then verdict "$2"; exit 0; fi

n="${1:?Usage: bash tools/merge-when-green.sh <pull request number>}"
repo="pauldmyer/annie-workout-app"

pr=$(gh api "repos/$repo/pulls/$n" --jq '[.state, (.merged|tostring), .head.sha, .base.ref] | join(" ")')
read -r state merged sha base <<<"$pr"
if [ "$merged" = "true" ]; then echo "Pull request #$n is already merged."; exit 0; fi
if [ "$state" != "open" ] || [ "$base" != "main" ]; then echo "Pull request #$n isn't open against main ($state, $base): not merging."; exit 1; fi

for i in $(seq 1 100); do
  runs=$(gh api "repos/$repo/commits/$sha/check-runs?per_page=100" --jq '.check_runs[] | "\(.name)=\(.conclusion // .status)"')
  v=$(verdict "$runs")
  if [ "${v%%:*}" = fail ]; then echo "Not merging #$n: a check failed: ${v#fail:}"; exit 1; fi
  if [ "$v" = merge ]; then
    gh api -X PUT "repos/$repo/pulls/$n/merge" -f merge_method=merge -f sha="$sha" --jq '"Merged #'"$n"' as \(.sha[0:7])."'
    exit 0
  fi
  [ "$i" = 1 ] && echo "Waiting for the checks on #$n (${sha:0:7})…"
  sleep 15
done
echo "The checks on #$n are still running after 25 minutes: not merging. Look at them on GitHub, or try again."
exit 1
