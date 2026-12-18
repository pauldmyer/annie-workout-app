#!/usr/bin/env bash
# Wait for a pull request's checks, with one command (the ship-a-change skill, steps 6 and 9).
#
#   bash tools/wait-for-checks.sh <pull request number> [--minutes N]
#
# Waits at most N minutes (default 9, so it fits in one of Claude's commands), then says how it stands:
#   exit 0  every check passed on the newest commit ("All checks passed …")
#   exit 1  a check failed (it says which; read its log, fix, push again)
#   exit 2  still running: run this same command again
# Along the way (Dec 18 2026):
# - If GitHub hasn't started the tests 2 minutes after the newest commit, it starts them (it happened once).
# - If a test machine failed only because one test ran out of time (a hang, not a wrong result), it reruns
#   that machine once, and says so. A second failure is real: it stops.
set -euo pipefail

repo="pauldmyer/annie-workout-app"

# The checks' state, one "name=conclusion-or-status" per line (names can have spaces: "e2e 1/6"):
# prints pass, wait, or fail:<which failed>.
verdict() {
  local runs="$1" failed
  failed=$(grep -v '^$' <<<"$runs" | grep -Ev '=(success|neutral|skipped|queued|in_progress|pending|waiting|requested)$' || true)
  if [ -n "$failed" ]; then echo "fail:$(paste -sd ',' - <<<"$failed")"; return; fi
  if grep -Eq '=(queued|in_progress|pending|waiting|requested)$' <<<"$runs"; then echo wait; return; fi
  if grep -qx 'check=success' <<<"$runs" && grep -qx 'e2e=success' <<<"$runs"; then echo pass; else echo wait; fi
}
if [ "${1:-}" = "--verdict" ]; then verdict "$2"; exit 0; fi

n="${1:?Usage: bash tools/wait-for-checks.sh <pull request number> [--minutes N]}"
minutes=9
if [ "${2:-}" = "--minutes" ]; then minutes="${3:?--minutes needs a number}"; fi

read -r sha ref <<<"$(gh api "repos/$repo/pulls/$n" --jq '[.head.sha, .head.ref] | join(" ")')"
pushed=$(gh api "repos/$repo/commits/$sha" --jq '.commit.committer.date | fromdate')
deadline=$(( $(date +%s) + minutes * 60 ))
dispatched=no
rerun=no
echo "Waiting for the checks on #$n (${sha:0:7}), up to $minutes minutes…"

while :; do
  runs=$(gh api "repos/$repo/commits/$sha/check-runs?per_page=100" --jq '.check_runs[] | select(.app.slug == "github-actions") | "\(.name)=\(.conclusion // .status)"')

  # No tests yet, 2 minutes after the commit: GitHub didn't start them. Start them once.
  if [ -z "$runs" ] && [ "$dispatched" = no ] && [ $(( $(date +%s) - pushed )) -gt 120 ]; then
    gh api -X POST "repos/$repo/actions/workflows/ci.yml/dispatches" -f ref="$ref" >/dev/null
    dispatched=yes
    echo "GitHub hadn't started the tests, so I started them."
  fi

  v=$(verdict "$runs")
  if [ "$v" = pass ]; then echo "All checks passed on #$n (${sha:0:7})."; exit 0; fi

  if [ "${v%%:*}" = fail ]; then
    # Only test machines failed, each because a single test ran out of time, on their first try: rerun once.
    failed=$(grep -Ev '=(success|neutral|skipped|queued|in_progress|pending|waiting|requested)$' <<<"$runs" | sed 's/=.*//' | grep -v '^e2e$' || true)
    hang_only=no
    if [ "$rerun" = no ] && [ -n "$failed" ] && ! grep -qv '^e2e [0-9]' <<<"$failed"; then
      hang_only=yes
      run_id=""
      while read -r name; do
        [ -z "$name" ] && continue
        job=$(gh api "repos/$repo/commits/$sha/check-runs?per_page=100" --jq ".check_runs[] | select(.name == \"$name\") | .id" | head -1)
        info=$(gh api "repos/$repo/actions/jobs/$job" --jq '"\(.run_id) \(.run_attempt)"')
        read -r run_id attempt <<<"$info"
        log=$(gh api "repos/$repo/actions/jobs/$job/logs" 2>/dev/null | tr -d '\r' || true)
        if [ "$attempt" != 1 ] || ! grep -q 'Test timeout of' <<<"$log" || ! grep -Eq '(^|[[:space:]])1 failed[[:space:]]*$' <<<"$log"; then hang_only=no; fi
      done <<<"$failed"
    fi
    if [ "$hang_only" = yes ] && [ -n "$run_id" ]; then
      # The run must have finished before GitHub lets its failed machines run again.
      until [ "$(gh api "repos/$repo/actions/runs/$run_id" --jq .status)" = completed ]; do sleep 10; done
      gh api -X POST "repos/$repo/actions/runs/$run_id/rerun-failed-jobs" >/dev/null
      rerun=yes
      echo "One test ran out of time on $(paste -sd ',' - <<<"$failed") (a hang, not a wrong result): running that machine again, once."
      sleep 20
      continue
    fi
    echo "A check failed on #$n (${sha:0:7}): ${v#fail:}"
    exit 1
  fi

  if [ "$(date +%s)" -ge "$deadline" ]; then
    echo "Still running after $minutes minutes: run this same command again."
    exit 2
  fi
  sleep 15
done
