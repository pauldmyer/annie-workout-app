#!/usr/bin/env bash
# Merge a pull request only when every check on its newest commit has passed (the ship-a-change skill, step 9).
#
#   bash tools/merge-when-green.sh <pull request number>
#
# Waits for the checks with tools/wait-for-checks.sh (at most 9 minutes per run, so it fits in one of
# Claude's commands; if they're still running it says so: run it again). Merges only if `check` and `e2e`
# say success and nothing failed, and only the commit that was checked (if anyone pushes meanwhile,
# GitHub refuses the merge). Doesn't depend on GitHub's "checks must pass" rule or auto-merge, which a
# private repository on GitHub's free plan doesn't have. A normal merge, never a force-push; Vercel deploys it.
#   exit 0 merged (or already merged) · exit 1 not merged (a check failed, or the pull request isn't open)
#   exit 2 the checks are still running: run this same command again
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
# The verdict lives in wait-for-checks.sh; kept here too for anything that called it this way.
if [ "${1:-}" = "--verdict" ]; then exec bash "$here/wait-for-checks.sh" --verdict "$2"; fi

n="${1:?Usage: bash tools/merge-when-green.sh <pull request number>}"
repo="pauldmyer/annie-workout-app"

pr=$(gh api "repos/$repo/pulls/$n" --jq '[.state, (.merged|tostring), .head.sha, .base.ref] | join(" ")')
read -r state merged sha base <<<"$pr"
if [ "$merged" = "true" ]; then echo "Pull request #$n is already merged."; exit 0; fi
if [ "$state" != "open" ] || [ "$base" != "main" ]; then echo "Pull request #$n isn't open against main ($state, $base): not merging."; exit 1; fi

set +e
bash "$here/wait-for-checks.sh" "$n"
status=$?
set -e
if [ "$status" = 2 ]; then echo "Not merged yet: run this same command again."; exit 2; fi
if [ "$status" != 0 ]; then echo "Not merging #$n."; exit 1; fi

gh api -X PUT "repos/$repo/pulls/$n/merge" -f merge_method=merge -f sha="$sha" --jq '"Merged #'"$n"' as \(.sha[0:7])."'
